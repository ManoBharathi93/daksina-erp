import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { employees } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { canAccess } from '@/services/role-access';

export async function GET() {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role === 'employee' || !await canAccess(session, 'attendance', 'create'))
    return NextResponse.json({ error: 'Attendance create access required.' }, { status: 403 });
  const rows = await db.select({ id: employees.id, employeeCode: employees.employeeCode, firstName: employees.firstName, lastName: employees.lastName, designation: employees.designation })
    .from(employees).where(eq(employees.employmentStatus, 'active'));
  return NextResponse.json({ employees: rows });
}
