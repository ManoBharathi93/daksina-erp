import type { UserSession } from "./auth";

export type ReportProjectAccess = {
  projectManagerId: string | null;
  siteLocation: string;
};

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
  if (session.role === "project_manager")
    return project.projectManagerId === session.userId;
  return session.role !== "employee" && session.role !== "customer_client";
}

export function canEditDailyReport(session: UserSession, project: ReportProjectAccess, authorId: string): boolean {
  if (session.role === 'owner_admin') return true;
  if (session.role === 'project_manager') return project.projectManagerId === session.userId;
  if (session.role === 'supervisor') return authorId === session.userId;
  return session.role !== 'employee' && session.role !== 'customer_client';
}

export function canViewDailyReport(session: UserSession, project: ReportProjectAccess, authorId: string, status: string): boolean {
  if (session.role === 'owner_admin' || authorId === session.userId) return true;
  if (session.role === 'project_manager') return project.projectManagerId === session.userId;
  if (status === 'draft') return false;
  if (session.role === 'supervisor') return false;
  return session.role !== 'employee' && session.role !== 'customer_client';
}
