import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { employees, projects, projectStaffAssignments, users } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';

type Context = { params: Promise<{ id: string }> };

async function adminProject(context: Context) {
  const session = await AuthService.getSession();
  if (!session || session.role !== 'owner_admin') return null;
  const { id } = await context.params;
  const [project] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return project ? { session, project } : null;
}

export async function GET(_req: NextRequest, context: Context) {
  const scope = await adminProject(context);
  if (!scope) return NextResponse.json({ error: 'Project staff are available to administrators.' }, { status: 403 });
  const [assignments, supervisorUsers, activeEmployees] = await Promise.all([
    db.select().from(projectStaffAssignments).where(eq(projectStaffAssignments.projectId, scope.project.id)),
    db.select({ id: users.id, fullName: users.fullName, username: users.username }).from(users).where(and(eq(users.role, 'supervisor'), eq(users.isActive, true), isNull(users.archivedAt))),
    db.select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, designation: employees.designation, employeeCode: employees.employeeCode }).from(employees).where(eq(employees.employmentStatus, 'active')),
  ]);
  const supervisorNames = new Map(supervisorUsers.map(user => [user.id, user.fullName]));
  const employeeNames = new Map(activeEmployees.map(employee => [employee.id, `${employee.firstName} ${employee.lastName}`.trim()]));
  return NextResponse.json({
    assignments: assignments.map(row => ({ id: row.id, role: row.role, name: row.userId ? supervisorNames.get(row.userId) || 'Former account' : employeeNames.get(row.employeeId || '') || 'Former employee' })),
    supervisors: supervisorUsers,
    safetyOfficers: activeEmployees.map(employee => ({ id: employee.id, name: `${employee.firstName} ${employee.lastName}`.trim(), employeeCode: employee.employeeCode, designation: employee.designation })),
  });
}

export async function POST(req: NextRequest, context: Context) {
  const scope = await adminProject(context);
  if (!scope) return NextResponse.json({ error: 'Only administrators can assign project staff.' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const role = body?.role;
  const staffId = typeof body?.staffId === 'string' ? body.staffId : '';
  if (!['supervisor', 'safety_officer'].includes(role) || !/^[0-9a-f-]{36}$/i.test(staffId)) return NextResponse.json({ error: 'Choose a valid staff member.' }, { status: 400 });
  if (role === 'supervisor') {
    const [user] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, staffId), eq(users.role, 'supervisor'), eq(users.isActive, true), isNull(users.archivedAt))).limit(1);
    if (!user) return NextResponse.json({ error: 'Choose an active supervisor account.' }, { status: 400 });
  } else {
    const [employee] = await db.select({ id: employees.id }).from(employees).where(and(eq(employees.id, staffId), eq(employees.employmentStatus, 'active'))).limit(1);
    if (!employee) return NextResponse.json({ error: 'Choose an active employee.' }, { status: 400 });
  }
  const [saved] = await db.insert(projectStaffAssignments).values({ projectId: scope.project.id, role, userId: role === 'supervisor' ? staffId : null, employeeId: role === 'safety_officer' ? staffId : null }).onConflictDoNothing().returning();
  if (!saved) return NextResponse.json({ error: 'This person is already assigned to the project.' }, { status: 409 });
  await AuditService.log({ actorId: scope.session.userId, actorName: scope.session.fullName, action: 'PROJECT_STAFF_ASSIGNED', entityType: 'project_staff_assignments', entityId: saved.id, reason: `${role} assigned to ${scope.project.projectCode}` });
  return NextResponse.json({ assignment: saved }, { status: 201 });
}

export async function DELETE(req: NextRequest, context: Context) {
  const scope = await adminProject(context);
  if (!scope) return NextResponse.json({ error: 'Only administrators can remove project staff.' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const assignmentId = typeof body?.assignmentId === 'string' ? body.assignmentId : '';
  if (!/^[0-9a-f-]{36}$/i.test(assignmentId)) return NextResponse.json({ error: 'Choose an assignment.' }, { status: 400 });
  const [removed] = await db.delete(projectStaffAssignments).where(and(eq(projectStaffAssignments.id, assignmentId), eq(projectStaffAssignments.projectId, scope.project.id))).returning();
  if (!removed) return NextResponse.json({ error: 'Assignment not found.' }, { status: 404 });
  await AuditService.log({ actorId: scope.session.userId, actorName: scope.session.fullName, action: 'PROJECT_STAFF_REMOVED', entityType: 'project_staff_assignments', entityId: removed.id, reason: `${removed.role} removed from ${scope.project.projectCode}` });
  return NextResponse.json({ success: true });
}
