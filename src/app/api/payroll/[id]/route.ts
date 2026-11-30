import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { payrollPeriods, payslips, employees, salaryStructures, salaryPayments } from '@/db/schema';
import { eq, desc, inArray, and, isNull } from 'drizzle-orm';
import { AuthService } from '@/services/auth';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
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

    let payslipQuery = db
      .select({
        payslip: payslips,
        employee: {
          id: employees.id,
          employeeCode: employees.employeeCode,
          firstName: employees.firstName,
          lastName: employees.lastName,
          department: employees.department,
          designation: employees.designation,
          assignedSite: employees.assignedSite,
          bankAccountNumber: employees.bankAccountNumber,
          bankIfsc: employees.bankIfsc,
          bankName: employees.bankName,
          panNumber: employees.panNumber,
          uanNumber: employees.uanNumber,
        },
        salaryStructure: {
          id: salaryStructures.id,
          name: salaryStructures.name,
        },
      })
      .from(payslips)
      .innerJoin(employees, eq(payslips.employeeId, employees.id))
      .innerJoin(salaryStructures, eq(payslips.salaryStructureId, salaryStructures.id))
      .where(eq(payslips.payrollPeriodId, periodId))
      .$dynamic();

    // If frontline employee: can ONLY view their own payslip!
    if (session.role === 'employee') {
      if (!session.employeeId) {
        return NextResponse.json({ period, payslips: [] });
      }
      payslipQuery = payslipQuery.where(eq(payslips.employeeId, session.employeeId));
    } else if (!AuthService.hasPermission(session.role, 'view_payroll')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    const periodPayslips = await payslipQuery.orderBy(employees.employeeCode);

    // Retrieve salary payment disbursements
    const visiblePayslipIds = periodPayslips.map((entry) => entry.payslip.id);
    const payments = visiblePayslipIds.length === 0 ? [] : await db
      .select({
        payment: salaryPayments,
        employee: {
          id: employees.id,
          employeeCode: employees.employeeCode,
          firstName: employees.firstName,
          lastName: employees.lastName,
        },
      })
      .from(salaryPayments)
      .innerJoin(payslips, eq(salaryPayments.payslipId, payslips.id))
      .innerJoin(employees, eq(payslips.employeeId, employees.id))
      .where(inArray(salaryPayments.payslipId, visiblePayslipIds))
      .orderBy(desc(salaryPayments.paymentDate), desc(salaryPayments.createdAt));

    const missingPayEmployees = AuthService.hasPermission(session.role, 'calculate_payroll')
      ? await db.select({
          id: employees.id,
          employeeCode: employees.employeeCode,
          firstName: employees.firstName,
          lastName: employees.lastName,
        }).from(employees)
          .leftJoin(salaryStructures, eq(employees.salaryStructureId, salaryStructures.id))
          .where(and(eq(employees.employmentStatus, 'active'), isNull(salaryStructures.id)))
          .orderBy(employees.employeeCode)
      : [];

    return NextResponse.json({
      period,
      payslips: periodPayslips,
      payments,
      missingPayEmployees,
    });
  } catch (error: any) {
    console.error('[Payroll Detail Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve payroll details.' }, { status: 500 });
  }
}
