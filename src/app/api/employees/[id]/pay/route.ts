import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { auditLogs, employees, salaryStructures } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { eq } from 'drizzle-orm';

const money = (value: unknown) => {
  const raw = String(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const number = Number(raw);
  return Number.isFinite(number) && number <= 9999999999.99 ? number.toFixed(2) : null;
};

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await AuthService.getSession();
    if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
    if (!AuthService.hasPermission(session.role, 'manage_employees')) {
      return NextResponse.json({ error: 'Only HR or an administrator can change pay.' }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();
    const payBasis = body.payBasis;
    const basicPay = money(body.basicPay);
    const overtimeRatePerHour = money(body.overtimeRatePerHour ?? 0);
    if (!['monthly', 'daily'].includes(payBasis) || basicPay === null || Number(basicPay) <= 0 || overtimeRatePerHour === null) {
      return NextResponse.json({ error: 'Enter a positive pay rate, a valid pay basis and a valid overtime rate.' }, { status: 400 });
    }

    const [employee] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
    if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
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
        dearnessAllowance: previous?.dearnessAllowance ?? '0.00',
        houseRentAllowance: previous?.houseRentAllowance ?? '0.00',
        conveyanceAllowance: previous?.conveyanceAllowance ?? '0.00',
        specialAllowance: previous?.specialAllowance ?? '0.00',
        providentFundEmployeePercent: previous?.providentFundEmployeePercent ?? '0.00',
        providentFundEmployerPercent: previous?.providentFundEmployerPercent ?? '0.00',
        esiEmployeePercent: previous?.esiEmployeePercent ?? '0.00',
        esiEmployerPercent: previous?.esiEmployerPercent ?? '0.00',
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
        newValues: JSON.stringify({ salaryStructureId: structure.id, basicPay, payBasis, overtimeRatePerHour }),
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
