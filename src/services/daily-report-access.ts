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
  return session.role === "supervisor";
}
