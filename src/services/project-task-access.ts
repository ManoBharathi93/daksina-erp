import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { employees, projectTasks, projects } from '@/db/schema';
import { canWriteDailyReport } from './daily-report-access';
import type { UserSession } from './auth';

export async function taskWithProject(id: string) {
  const [row] = await db.select({ task: projectTasks, project: projects })
    .from(projectTasks).innerJoin(projects, eq(projectTasks.projectId, projects.id))
    .where(eq(projectTasks.id, id)).limit(1);
  return row ?? null;
}

export async function validAssignee(employeeId: string, projectId: string) {
  const [employee] = await db.select({ id: employees.id, assignedProjectId: employees.assignedProjectId, assignedSite: employees.assignedSite, employmentStatus: employees.employmentStatus })
    .from(employees).where(eq(employees.id, employeeId)).limit(1);
  const [project] = await db.select({ siteLocation: projects.siteLocation }).from(projects).where(eq(projects.id, projectId)).limit(1);
  return !!employee && !!project && employee.employmentStatus === 'active' && isAssignableEmployee(employee, { id: projectId, siteLocation: project.siteLocation });
}

export function isAssignableEmployee(employee: { assignedProjectId?: string | null; assignedSite: string }, project: { id: string; siteLocation: string }): boolean {
  // Planning a task assigns a worker to this job; their home site does not limit where they can work.
  return Boolean(employee && project.id);
}

export { canWriteDailyReport as canManageProjectTask };
export type TaskSession = UserSession;
