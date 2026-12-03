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
  const [employee] = await db.select({ id: employees.id, assignedProjectId: employees.assignedProjectId, employmentStatus: employees.employmentStatus })
    .from(employees).where(eq(employees.id, employeeId)).limit(1);
  return !!employee && employee.employmentStatus === 'active' && (!employee.assignedProjectId || employee.assignedProjectId === projectId);
}

export { canWriteDailyReport as canManageProjectTask };
export type TaskSession = UserSession;
