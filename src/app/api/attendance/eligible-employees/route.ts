import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { employees } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { canAccess } from '@/services/role-access';
import { projects } from '@/db/schema';
import { canAccessProject } from '@/services/daily-report-access';

export async function GET() {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role === 'employee' || !await canAccess(session, 'attendance', 'create'))
    return NextResponse.json({ error: 'Attendance create access required.' }, { status: 403 });
  const rows = await db.select({ id: employees.id, employeeCode: employees.employeeCode, firstName: employees.firstName, lastName: employees.lastName, designation: employees.designation, assignedSite: employees.assignedSite, assignedProjectId: employees.assignedProjectId })
    .from(employees).where(eq(employees.employmentStatus, 'active'));
  const visible = session.role === 'project_manager' ? (await db.select().from(projects)).filter(p => canAccessProject(session, p)) : [];
  const ids = new Set(visible.map(p => p.id));
  const sites = new Set(visible.map(p => p.siteLocation.trim().toLowerCase()));
  return NextResponse.json({ employees: session.role === 'project_manager' ? rows.filter(e => e.assignedProjectId ? ids.has(e.assignedProjectId) : sites.has(e.assignedSite.trim().toLowerCase())) : rows });
}
