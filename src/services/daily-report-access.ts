import type { UserSession } from "./auth";

export type ReportProjectAccess = {
  id?: string;
  projectManagerId: string | null;
  siteLocation: string;
};

/** Project assignment is independent of the role permission matrix. */
export function canAccessProject(session: UserSession, project: ReportProjectAccess): boolean {
  if (session.role === 'project_manager') return project.projectManagerId === session.userId;
  if (session.role === 'supervisor') return Boolean((project.id && session.assignedProjectIds?.includes(project.id)) || (session.assignedSite && project.siteLocation.trim().toLowerCase() === session.assignedSite.trim().toLowerCase()));
  if (session.role === 'hr_manager' && session.assignedSite && session.assignedSite.trim().toLowerCase() !== 'overall')
    return project.siteLocation.trim().toLowerCase() === session.assignedSite.trim().toLowerCase();
  return true;
}

export function canReadDailyReports(session: UserSession): boolean {
  return ["owner_admin", "project_manager", "supervisor"].includes(
    session.role,
  );
}

export function canWriteDailyReport(
  session: UserSession,
  project: ReportProjectAccess,
): boolean {
  if (session.role === "owner_admin") return true;
  if (['project_manager', 'supervisor', 'hr_manager'].includes(session.role)) return canAccessProject(session, project);
  return session.role !== "employee" && session.role !== "customer_client";
}

export function canEditDailyReport(session: UserSession, project: ReportProjectAccess, authorId: string): boolean {
  if (session.role === 'owner_admin') return true;
  if (session.role === 'project_manager') return canAccessProject(session, project);
  if (session.role === 'supervisor') return canAccessProject(session, project) && authorId === session.userId;
  if (session.role === 'hr_manager') return canAccessProject(session, project);
  return session.role !== 'employee' && session.role !== 'customer_client';
}

export function canViewDailyReport(session: UserSession, project: ReportProjectAccess, authorId: string, status: string): boolean {
  if (session.role === 'owner_admin') return true;
  if (['project_manager', 'supervisor', 'hr_manager'].includes(session.role) && !canAccessProject(session, project)) return false;
  if (authorId === session.userId) return true;
  if (session.role === 'project_manager') return canAccessProject(session, project);
  if (status === 'draft') return false;
  if (session.role === 'supervisor') return false;
  return session.role !== 'employee' && session.role !== 'customer_client';
}
