import { db } from '@/db';
import { projects } from '@/db/schema';
import type { UserSession } from './auth';
import { canAccessProject } from './daily-report-access';

export async function canAccessEmployee(session: UserSession, employee: { assignedProjectId?: string | null; assignedSite: string }): Promise<boolean> {
  if (session.role !== 'project_manager') return true;
  const visible = (await db.select().from(projects)).filter(p => canAccessProject(session, p));
  if (employee.assignedProjectId) return visible.some(p => p.id === employee.assignedProjectId);
  return visible.some(p => p.siteLocation.trim().toLowerCase() === employee.assignedSite.trim().toLowerCase());
}
