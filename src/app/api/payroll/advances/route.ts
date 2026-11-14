import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import { db } from '@/db';
import { employeeAdvances, employees } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';

function canManage(role: string) {
  return role === 'owner_admin' || role === 'hr_manager' || role === 'payroll_manager' || role === 'accountant';
}

export async function GET() {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  if (!canManage(session.role)) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });

  const advances = await db
    .select({ advance: employeeAdvances, employee: { id: employees.id, employeeCode: employees.employeeCode, firstName: employees.firstName, lastName: employees.lastName } })
    .from(employeeAdvances)
    .innerJoin(employees, eq(employeeAdvances.employeeId, employees.id))
    .orderBy(desc(employeeAdvances.advanceDate), desc(employeeAdvances.createdAt));
  const eligibleEmployees = await db.select({
    id: employees.id,
    employeeCode: employees.employeeCode,
    firstName: employees.firstName,
    lastName: employees.lastName,
  }).from(employees).where(eq(employees.employmentStatus, 'active')).orderBy(employees.employeeCode);
  return NextResponse.json({ advances, employees: eligibleEmployees });
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  if (!canManage(session.role)) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });

  const { employeeId, advanceDate, frequency, amount, notes } = await req.json();
  if (!employeeId || !advanceDate || !['daily', 'weekly', 'one_time'].includes(frequency)) {
    return NextResponse.json({ error: 'Employee, date, and advance frequency are required.' }, { status: 400 });
  }
  const value = new Decimal(amount || 0);
  if (value.lessThanOrEqualTo(0)) return NextResponse.json({ error: 'Advance amount must be greater than zero.' }, { status: 400 });

  const [advance] = await db.insert(employeeAdvances).values({
    employeeId, advanceDate, frequency, amount: value.toFixed(2), notes: notes?.trim() || null,
    createdBy: session.userId, updatedBy: session.userId,
  }).returning();
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'EMPLOYEE_ADVANCE_CREATED', entityType: 'employee_advances', entityId: advance.id, reason: `Recorded ${frequency} advance of ₹${value.toFixed(2)}` });
  return NextResponse.json({ success: true, advance });
}

export async function PATCH(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  if (!canManage(session.role)) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });

  const { id, advanceDate, frequency, amount, notes, status } = await req.json();
  if (!id) return NextResponse.json({ error: 'Advance ID is required.' }, { status: 400 });
  const [existing] = await db.select().from(employeeAdvances).where(eq(employeeAdvances.id, id)).limit(1);
  if (!existing) return NextResponse.json({ error: 'Advance not found.' }, { status: 404 });
  if (existing.status === 'recovered') return NextResponse.json({ error: 'Recovered advances are immutable.' }, { status: 400 });

  const nextAmount = new Decimal(amount ?? existing.amount);
  if (nextAmount.lessThan(new Decimal(existing.recoveredAmount))) {
    return NextResponse.json({ error: 'Amount cannot be less than the amount already recovered.' }, { status: 400 });
  }
  const nextStatus = status === 'cancelled' ? 'cancelled' : existing.status;
  const [advance] = await db.update(employeeAdvances).set({
    advanceDate: advanceDate || existing.advanceDate,
    frequency: ['daily', 'weekly', 'one_time'].includes(frequency) ? frequency : existing.frequency,
    amount: nextAmount.toFixed(2),
    notes: notes === undefined ? existing.notes : notes?.trim() || null,
    status: nextStatus,
    updatedBy: session.userId, updatedAt: new Date(),
  }).where(and(eq(employeeAdvances.id, id), eq(employeeAdvances.employeeId, existing.employeeId))).returning();
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'EMPLOYEE_ADVANCE_UPDATED', entityType: 'employee_advances', entityId: id, reason: `Updated advance; status ${nextStatus}` });
  return NextResponse.json({ success: true, advance });
}
