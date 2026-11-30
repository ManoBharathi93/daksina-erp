import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import {
  payrollPeriods,
  payslips,
  employees,
  salaryStructures,
  attendanceRecords,
  leaveRequests,
  leaveTypes,
  employeeAdvances,
  advanceRecoveries,
} from '@/db/schema';
import { eq, and, gte, lte, ne, asc, sql, isNull } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { PayrollCalculatorService } from '@/services/payroll-calculator';
import { Decimal } from 'decimal.js';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'calculate_payroll')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    const { id: periodId } = await params;

    const [period] = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.id, periodId))
      .limit(1);

    if (!period) {
      return NextResponse.json({ error: 'Payroll period not found.' }, { status: 404 });
    }

    // Critical constraint: Never silently recalculate approved or closed payroll periods!
    if (period.status === 'approved' || period.status === 'closed' || period.status === 'paid') {
      return NextResponse.json(
        {
          error: `Cannot recalculate a payroll period in "${period.status}" state. Historical payroll calculations are immutable.`,
        },
        { status: 400 }
      );
    }

    // Do not silently omit active employees from a company-wide payroll run.
    const missingPayEmployees = await db.select({ id: employees.id })
      .from(employees)
      .leftJoin(salaryStructures, eq(employees.salaryStructureId, salaryStructures.id))
      .where(and(eq(employees.employmentStatus, 'active'), isNull(salaryStructures.id)));
    if (missingPayEmployees.length > 0) {
      return NextResponse.json({
        error: `${missingPayEmployees.length} active employee${missingPayEmployees.length === 1 ? '' : 's'} need pay details. Open the employee links on this page, set each salary or daily wage, then calculate again.`,
        missingPayCount: missingPayEmployees.length,
      }, { status: 409 });
    }

    // Retrieve active employees
    const activeEmployees = await db
      .select({
        employee: employees,
        structure: salaryStructures,
      })
      .from(employees)
      .innerJoin(salaryStructures, eq(employees.salaryStructureId, salaryStructures.id))
      .where(eq(employees.employmentStatus, 'active'));

    if (activeEmployees.length === 0) {
      return NextResponse.json(
        { error: 'There are no active employees to calculate. Add or activate an employee before running payroll.' },
        { status: 400 }
      );
    }

    let periodGross = new Decimal(0);
    let periodDeductions = new Decimal(0);
    let periodNetPayable = new Decimal(0);

    for (const { employee: emp, structure } of activeEmployees) {
      // 1. Fetch approved attendance records for this employee within the period
      const attendanceEntries = await db
        .select()
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.employeeId, emp.id),
            gte(attendanceRecords.attendanceDate, period.startDate),
            lte(attendanceRecords.attendanceDate, period.endDate),
            eq(attendanceRecords.checkType, 'in')
          )
        );

      // Present days = entries approved or auto-approved
      const approvedAttendance = attendanceEntries.filter(
        (a) => a.reviewStatus === 'approved' || a.reviewStatus === 'auto_approved'
      );
      const daysPresent = approvedAttendance.length;

      // 2. Fetch approved leaves for this period
      const approvedLeaves = await db
        .select({
          request: leaveRequests,
          type: leaveTypes,
        })
        .from(leaveRequests)
        .innerJoin(leaveTypes, eq(leaveRequests.leaveTypeId, leaveTypes.id))
        .where(
          and(
            eq(leaveRequests.employeeId, emp.id),
            eq(leaveRequests.status, 'approved'),
            lte(leaveRequests.startDate, period.endDate),
            gte(leaveRequests.endDate, period.startDate)
          )
        );

      let paidLeaveDays = 0;
      let unpaidLeaveDays = 0;

      for (const l of approvedLeaves) {
        const requestStart = new Date(`${l.request.startDate}T00:00:00Z`);
        const requestEnd = new Date(`${l.request.endDate}T00:00:00Z`);
        const overlapStart = new Date(`${l.request.startDate < period.startDate ? period.startDate : l.request.startDate}T00:00:00Z`);
        const overlapEnd = new Date(`${l.request.endDate > period.endDate ? period.endDate : l.request.endDate}T00:00:00Z`);
        const requestCalendarDays = Math.max(1, Math.floor((requestEnd.getTime() - requestStart.getTime()) / 86_400_000) + 1);
        const overlapCalendarDays = Math.max(0, Math.floor((overlapEnd.getTime() - overlapStart.getTime()) / 86_400_000) + 1);
        const days = (parseFloat(l.request.totalDays) || 0) * overlapCalendarDays / requestCalendarDays;
        if (l.type.isPaid) {
          paidLeaveDays += days;
        } else {
          unpaidLeaveDays += days;
        }
      }

      const calculationInput = {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        structure: {
          id: structure.id,
          name: structure.name,
          basicPay: structure.basicPay,
          payBasis: structure.payBasis as 'monthly' | 'daily',
          dearnessAllowance: structure.dearnessAllowance,
          houseRentAllowance: structure.houseRentAllowance,
          conveyanceAllowance: structure.conveyanceAllowance,
          specialAllowance: structure.specialAllowance,
          overtimeRatePerHour: structure.overtimeRatePerHour,
          providentFundEmployeePercent: structure.providentFundEmployeePercent,
          providentFundEmployerPercent: structure.providentFundEmployerPercent,
          esiEmployeePercent: structure.esiEmployeePercent,
          esiEmployerPercent: structure.esiEmployerPercent,
          professionalTaxMonthly: structure.professionalTaxMonthly,
        },
        totalCalendarDays: period.totalCalendarDays,
        daysPresent,
        paidLeaveDays,
        paidHolidays: 0, // No invented holidays; add only through a configured holiday source.
        unpaidLeaveDays,
        overtimeHours: 0,
      };

      // Recalculation replaces this period's previous advance allocations.
      const [existingSlip] = await db
        .select()
        .from(payslips)
        .where(and(eq(payslips.payrollPeriodId, periodId), eq(payslips.employeeId, emp.id)))
        .limit(1);

      if (existingSlip) {
        const previousRecoveries = await db
          .select({ advanceId: advanceRecoveries.advanceId })
          .from(advanceRecoveries)
          .where(eq(advanceRecoveries.payslipId, existingSlip.id));
        await db.delete(advanceRecoveries).where(eq(advanceRecoveries.payslipId, existingSlip.id));
        for (const previous of previousRecoveries) {
          const [totals] = await db
            .select({ amount: sql<string>`coalesce(sum(${advanceRecoveries.amount}), 0)` })
            .from(advanceRecoveries)
            .where(eq(advanceRecoveries.advanceId, previous.advanceId));
          const recovered = new Decimal(totals?.amount || 0);
          const [advance] = await db.select().from(employeeAdvances).where(eq(employeeAdvances.id, previous.advanceId)).limit(1);
          if (advance) {
            await db.update(employeeAdvances).set({
              recoveredAmount: recovered.toFixed(2),
              status: recovered.isZero() ? 'outstanding' : recovered.greaterThanOrEqualTo(advance.amount) ? 'recovered' : 'partially_recovered',
              updatedAt: new Date(),
            }).where(eq(employeeAdvances.id, advance.id));
          }
        }
      }

      // Calculate statutory pay first, then recover outstanding advances without
      // ever reducing net salary below zero.
      const basePayslip = PayrollCalculatorService.calculatePayslip(calculationInput);
      let recoveryCapacity = Decimal.max(0, new Decimal(basePayslip.netPayable));
      const openAdvances = await db.select().from(employeeAdvances).where(and(
        eq(employeeAdvances.employeeId, emp.id),
        lte(employeeAdvances.advanceDate, period.endDate),
        ne(employeeAdvances.status, 'cancelled')
      )).orderBy(asc(employeeAdvances.advanceDate), asc(employeeAdvances.createdAt));
      const allocations: Array<{ advanceId: string; amount: Decimal; newRecovered: Decimal; advanceAmount: Decimal }> = [];
      for (const advance of openAdvances) {
        if (recoveryCapacity.isZero()) break;
        const advanceAmount = new Decimal(advance.amount);
        const recovered = new Decimal(advance.recoveredAmount);
        const outstanding = Decimal.max(0, advanceAmount.minus(recovered));
        const amount = Decimal.min(outstanding, recoveryCapacity);
        if (amount.greaterThan(0)) {
          allocations.push({ advanceId: advance.id, amount, newRecovered: recovered.plus(amount), advanceAmount });
          recoveryCapacity = recoveryCapacity.minus(amount);
        }
      }
      const advanceRecovery = allocations.reduce((total, item) => total.plus(item.amount), new Decimal(0));
      const payslipResult = PayrollCalculatorService.calculatePayslip({
        ...calculationInput,
        advanceRecovery: advanceRecovery.toFixed(2),
      });

      periodGross = periodGross.plus(new Decimal(payslipResult.grossEarnings));
      periodDeductions = periodDeductions.plus(new Decimal(payslipResult.totalDeductions));
      periodNetPayable = periodNetPayable.plus(new Decimal(payslipResult.netPayable));

      // Upsert payslip and persist traceable advance-to-payslip allocations.
      let payslipId: string;

      if (existingSlip) {
        await db
          .update(payslips)
          .set({
            ...payslipResult,
            updatedAt: new Date(),
          })
          .where(eq(payslips.id, existingSlip.id));
        payslipId = existingSlip.id;
      } else {
        const [createdSlip] = await db.insert(payslips).values({
          payrollPeriodId: periodId,
          ...payslipResult,
          amountPaid: '0.00',
          salaryOutstanding: payslipResult.netPayable,
          paymentStatus: 'unpaid',
          retentionUntil: period.retentionUntil,
        }).returning({ id: payslips.id });
        payslipId = createdSlip.id;
      }
      for (const allocation of allocations) {
        await db.insert(advanceRecoveries).values({
          advanceId: allocation.advanceId,
          payslipId,
          amount: allocation.amount.toFixed(2),
        });
        await db.update(employeeAdvances).set({
          recoveredAmount: allocation.newRecovered.toFixed(2),
          status: allocation.newRecovered.greaterThanOrEqualTo(allocation.advanceAmount) ? 'recovered' : 'partially_recovered',
          updatedAt: new Date(),
        }).where(eq(employeeAdvances.id, allocation.advanceId));
      }
    }

    const now = new Date();

    // 5. Update period totals and transition to 'calculated'
    await db
      .update(payrollPeriods)
      .set({
        grossTotal: periodGross.toFixed(2),
        deductionsTotal: periodDeductions.toFixed(2),
        netPayableTotal: periodNetPayable.toFixed(2),
        outstandingTotal: periodNetPayable.toFixed(2),
        status: 'calculated',
        calculatedBy: session.userId,
        calculatedAt: now,
        updatedAt: now,
      })
      .where(eq(payrollPeriods.id, periodId));

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'PAYROLL_CALCULATED',
      entityType: 'payroll_periods',
      entityId: periodId,
      reason: `Calculated monthly payroll for ${activeEmployees.length} employees. Total Net Payable: ₹${periodNetPayable.toFixed(2)}`,
    });

    return NextResponse.json({
      success: true,
      message: `Payroll calculated successfully for ${activeEmployees.length} employees.`,
      grossTotal: periodGross.toFixed(2),
      deductionsTotal: periodDeductions.toFixed(2),
      netPayableTotal: periodNetPayable.toFixed(2),
    });
  } catch (error: any) {
    console.error('[Payroll Calculation Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to calculate payroll.' }, { status: 500 });
  }
}
