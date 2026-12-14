import { db } from '@/db';
import { projects } from '@/db/schema';
import type { UserSession } from './auth';
import { canAccessProject } from './daily-report-access';

export async function canAccessEmployee(session: UserSession, employee: { assignedProjectId?: string | null; assignedSite: string }): Promise<boolean> {
  if (session.role === 'supervisor') {
    const assignedProjects = session.assignedProjectIds?.length ? (await db.select().from(projects)).filter(project => session.assignedProjectIds!.includes(project.id)) : [];
    return Boolean((employee.assignedProjectId && session.assignedProjectIds?.includes(employee.assignedProjectId)) || (session.assignedSite && employee.assignedSite.trim().toLowerCase() === session.assignedSite.trim().toLowerCase()) || assignedProjects.some(project => project.siteLocation.trim().toLowerCase() === employee.assignedSite.trim().toLowerCase()));
  }
  if (session.role === 'hr_manager' && session.assignedSite && session.assignedSite.trim().toLowerCase() !== 'overall')
    return employee.assignedSite.trim().toLowerCase() === session.assignedSite.trim().toLowerCase();
  if (session.role !== 'project_manager') return true;
  const visible = (await db.select().from(projects)).filter(p => canAccessProject(session, p));
  if (employee.assignedProjectId) return visible.some(p => p.id === employee.assignedProjectId);
  return visible.some(p => p.siteLocation.trim().toLowerCase() === employee.assignedSite.trim().toLowerCase());
}
