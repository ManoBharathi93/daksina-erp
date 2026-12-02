import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { auditLogs, employees, salaryStructures } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { eq } from 'drizzle-orm';
import { canManageEmployeeFile } from '@/services/employee-file-access';

const money = (value: unknown) => {
  const raw = String(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const number = Number(raw);
  return Number.isFinite(number) && number <= 9999999999.99 ? number.toFixed(2) : null;
};
const percent = (value: unknown) => {
  const raw = String(value ?? '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const number = Number(raw);
  return Number.isFinite(number) && number >= 0 && number <= 100 ? number.toFixed(2) : null;
};

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await AuthService.getSession();
    if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
    if (!['owner_admin', 'hr_manager', 'project_manager'].includes(session.role)) {
      return NextResponse.json({ error: 'Only an administrator, HR manager or assigned project manager can change pay.' }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();
    const payBasis = body.payBasis;
    const basicPay = money(body.basicPay);
    const overtimeRatePerHour = money(body.overtimeRatePerHour ?? 0);
    const pfEmployeePercent = percent(body.pfEmployeePercent);
    const pfEmployerPercent = percent(body.pfEmployerPercent);
    const esiEmployeePercent = percent(body.esiEmployeePercent);
    const esiEmployerPercent = percent(body.esiEmployerPercent);
    if (!['monthly', 'daily'].includes(payBasis) || basicPay === null || Number(basicPay) <= 0 || overtimeRatePerHour === null) {
      return NextResponse.json({ error: 'Enter a positive pay rate, a valid pay basis and a valid overtime rate.' }, { status: 400 });
    }
    if ([pfEmployeePercent, pfEmployerPercent, esiEmployeePercent, esiEmployerPercent].some(value => value === null)) {
      return NextResponse.json({ error: 'PF and ESI contribution percentages must be between 0 and 100, with up to two decimal places.' }, { status: 400 });
    }

    const [employee] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
    if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    if (!(await canManageEmployeeFile(session, employee))) return NextResponse.json({ error: 'This employee is outside your assigned projects.' }, { status: 403 });
    const [previous] = employee.salaryStructureId
      ? await db.select().from(salaryStructures).where(eq(salaryStructures.id, employee.salaryStructureId)).limit(1)
      : [null];

    const today = new Date().toISOString().slice(0, 10);
    const result = await db.transaction(async (tx) => {
      const [structure] = await tx.insert(salaryStructures).values({
        name: `${employee.employeeCode} pay from ${today}`,
        effectiveFrom: today,
        basicPay,
        payBasis,
        overtimeRatePerHour,
        dearnessAllowance: '0.00',
        houseRentAllowance: '0.00',
        conveyanceAllowance: previous?.conveyanceAllowance ?? '0.00',
        specialAllowance: previous?.specialAllowance ?? '0.00',
        providentFundEmployeePercent: pfEmployeePercent!,
        providentFundEmployerPercent: pfEmployerPercent!,
        esiEmployeePercent: esiEmployeePercent!,
        esiEmployerPercent: esiEmployerPercent!,
        professionalTaxMonthly: previous?.professionalTaxMonthly ?? '0.00',
      }).returning();
      await tx.update(employees).set({ salaryStructureId: structure.id, updatedAt: new Date() }).where(eq(employees.id, id));
      await tx.insert(auditLogs).values({
        actorId: session.userId,
        actorName: session.fullName,
        action: 'EMPLOYEE_PAY_UPDATED',
        entityType: 'employees',
        entityId: id,
        oldValues: JSON.stringify(previous ? { salaryStructureId: previous.id, basicPay: previous.basicPay, payBasis: previous.payBasis, overtimeRatePerHour: previous.overtimeRatePerHour } : null),
        newValues: JSON.stringify({ salaryStructureId: structure.id, basicPay, payBasis, overtimeRatePerHour, pfEmployeePercent, pfEmployerPercent, esiEmployeePercent, esiEmployerPercent }),
        reason: 'Updated employee pay terms',
        retentionUntil: `${new Date().getUTCFullYear() + 10}${today.slice(4)}`,
      });
      return structure;
    });

    return NextResponse.json({ salaryStructure: result });
  } catch (error) {
    console.error('[Employee Pay Update]', error);
    return NextResponse.json({ error: 'Unable to save employee pay.' }, { status: 500 });
  }
}
