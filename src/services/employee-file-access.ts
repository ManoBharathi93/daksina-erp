import { db } from '@/db';
import { employees, projects } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { UserSession } from './auth';

type Employee = typeof employees.$inferSelect;

export async function canManageEmployeeFile(session: UserSession, employee: Employee): Promise<boolean> {
  if (session.role === 'owner_admin' || session.role === 'hr_manager') return true;
  if (session.role !== 'project_manager') return false;

  const managedProjects = await db.select({ id: projects.id, siteLocation: projects.siteLocation })
    .from(projects).where(eq(projects.projectManagerId, session.userId));
  const site = employee.assignedSite.trim().toLocaleLowerCase('en');
  const managerSite = session.assignedSite?.trim().toLocaleLowerCase('en');
  return (Boolean(managerSite) && managerSite === site) || managedProjects.some((project) => project.id === employee.assignedProjectId || project.siteLocation.trim().toLocaleLowerCase('en') === site);
}
