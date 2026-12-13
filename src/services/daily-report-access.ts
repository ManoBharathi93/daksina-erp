import type { UserSession } from "./auth";

export type ReportProjectAccess = {
  id?: string;
  projectManagerId: string | null;
  siteLocation: string;
};

/** Project assignment is independent of the role permission matrix. */
export function canAccessProject(session: UserSession, project: ReportProjectAccess): boolean {
  if (session.role !== 'project_manager') return true;
  return project.projectManagerId === session.userId;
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
  if (session.role === "project_manager") return canAccessProject(session, project);
  return session.role !== "employee" && session.role !== "customer_client";
}

export function canEditDailyReport(session: UserSession, project: ReportProjectAccess, authorId: string): boolean {
  if (session.role === 'owner_admin') return true;
  if (session.role === 'project_manager') return canAccessProject(session, project);
  if (session.role === 'supervisor') return authorId === session.userId;
  return session.role !== 'employee' && session.role !== 'customer_client';
}

export function canViewDailyReport(session: UserSession, project: ReportProjectAccess, authorId: string, status: string): boolean {
  if (session.role === 'owner_admin' || authorId === session.userId) return true;
  if (session.role === 'project_manager') return canAccessProject(session, project);
  if (status === 'draft') return false;
  if (session.role === 'supervisor') return false;
  return session.role !== 'employee' && session.role !== 'customer_client';
}
