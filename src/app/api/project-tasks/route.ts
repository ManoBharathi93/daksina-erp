import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { employees, projectTasks, projects } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { canAccess } from '@/services/role-access';
import { AuditService } from '@/services/audit';
import { canWriteDailyReport } from '@/services/daily-report-access';
import { roleAccess } from '@/services/role-access';
import { validAssignee } from '@/services/project-task-access';
import { createTaskInput, taskStatus } from '@/services/project-task-validation';
import { reportDateSchema } from '@/services/daily-report-validation';
import { z } from 'zod';

export async function GET(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!await canAccess(session, 'project_tasks', 'read')) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const date = req.nextUrl.searchParams.get('date');
  const projectId = req.nextUrl.searchParams.get('projectId');
  const status = req.nextUrl.searchParams.get('status');
  if ((date && !reportDateSchema.safeParse(date).success) || (projectId && !z.uuid().safeParse(projectId).success) || (status && !taskStatus.safeParse(status).success))
    return NextResponse.json({ error: 'Invalid filter.' }, { status: 400 });
  const allProjects = await db.select().from(projects);
  const availableProjects = allProjects.filter(project => canWriteDailyReport(session, project));
  const projectIds = new Set(availableProjects.map(project => project.id));
  if (projectId && !projectIds.has(projectId)) return NextResponse.json({ error: 'Project unavailable.' }, { status: 403 });
  const rows = availableProjects.length ? await db.select({ task: projectTasks, project: projects, employee: employees })
    .from(projectTasks).innerJoin(projects, eq(projectTasks.projectId, projects.id))
    .innerJoin(employees, eq(projectTasks.employeeId, employees.id))
    .where(and(inArray(projectTasks.projectId, [...projectIds]), ...[date ? eq(projectTasks.plannedDate, date) : undefined, projectId ? eq(projectTasks.projectId, projectId) : undefined, status ? eq(projectTasks.status, status) : undefined].filter((x): x is NonNullable<typeof x> => !!x)))
    .orderBy(desc(projectTasks.plannedDate), desc(projectTasks.createdAt)).limit(500) : [];
  const allEmployees = await db.select({ id: employees.id, employeeCode: employees.employeeCode, firstName: employees.firstName, lastName: employees.lastName, assignedSite: employees.assignedSite, assignedProjectId: employees.assignedProjectId })
    .from(employees).where(eq(employees.employmentStatus, 'active'));
  return NextResponse.json({
    role: session.role,
    access: await roleAccess(session.role, 'project_tasks'),
    projects: availableProjects.map(p => ({ id: p.id, code: p.projectCode, name: p.name, site: p.siteLocation })),
    employees: allEmployees.filter(e => e.assignedProjectId ? projectIds.has(e.assignedProjectId) : availableProjects.some(p => p.siteLocation.trim().toLowerCase() === e.assignedSite.trim().toLowerCase())).map(e => ({ ...e, name: `${e.firstName} ${e.lastName}`.trim() })),
    tasks: rows.filter(row => projectIds.has(row.project.id)).map(({ task, project, employee }) => ({
      id: task.id, projectId: task.projectId, employeeId: task.employeeId, title: task.title, description: task.description,
      plannedDate: task.plannedDate, status: task.status, completionNote: task.completionNote, completedAt: task.completedAt,
      hasPhoto: !!task.photoKey, projectName: project.name, projectCode: project.projectCode, site: project.siteLocation,
      employeeName: `${employee.firstName} ${employee.lastName}`.trim(), employeeCode: employee.employeeCode,
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!await canAccess(session, 'project_tasks', 'create')) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const parsed = createTaskInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Check the project, employee, date and task details.' }, { status: 400 });
  const input = parsed.data;
  const [project] = await db.select().from(projects).where(eq(projects.id, input.projectId)).limit(1);
  if (!project || !canWriteDailyReport(session, project)) return NextResponse.json({ error: 'Project unavailable.' }, { status: 403 });
  if (!await validAssignee(input.employeeId, project.id)) return NextResponse.json({ error: 'Choose an active employee assigned to this project or available company wide.' }, { status: 400 });
  const [task] = await db.insert(projectTasks).values({ ...input, createdBy: session.userId, updatedBy: session.userId }).returning();
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'PROJECT_TASK_CREATED', entityType: 'project_tasks', entityId: task.id, reason: input.title });
  return NextResponse.json({ id: task.id }, { status: 201 });
}
