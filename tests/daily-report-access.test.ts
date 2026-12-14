import { describe, expect, it } from "vitest";
import {
  canAccessProject,
  canReadDailyReports,
  canWriteDailyReport,
} from "../src/services/daily-report-access";
import type { UserSession } from "../src/services/auth";

const session = (
  role: UserSession["role"],
  assignedSite: string | null = null,
): UserSession => ({
  userId: "user-1",
  username: "example",
  fullName: "Example",
  role,
  assignedSite,
  mfaEnabled: false,
  mustChangePassword: false,
});
const project = { projectManagerId: "user-1", siteLocation: "Site A" };

describe("daily report access", () => {
  it("allows assigned managers and supervisors to file reports", () => {
    expect(canWriteDailyReport(session("project_manager"), project)).toBe(true);
    expect(canWriteDailyReport(session("supervisor", "Site A"), project)).toBe(
      true,
    );
    expect(canWriteDailyReport(session("owner_admin"), project)).toBe(true);
  });
  it("limits supervisors to their assigned site or explicitly assigned project", () => {
    expect(canWriteDailyReport(session("supervisor", "Site B"), project)).toBe(
      false,
    );
    expect(canWriteDailyReport({ ...session("supervisor", "Site B"), assignedProjectIds: ['project-1'] }, { ...project, id: 'project-1' })).toBe(true);
  });
  it("keeps unassigned managers and other roles out", () => {
    expect(
      canWriteDailyReport(session("project_manager"), {
        ...project,
        projectManagerId: "someone-else",
      }),
    ).toBe(false);
    expect(canReadDailyReports(session("customer_client"))).toBe(false);
  });
  it("does not use a matching site name to grant access to another manager's project", () => {
    expect(canAccessProject(session("project_manager", "Site A"), { ...project, projectManagerId: "someone-else" })).toBe(false);
    expect(canAccessProject(session("project_manager"), project)).toBe(true);
  });
  it("limits a site-assigned HR user to that site", () => {
    expect(canAccessProject(session('hr_manager', 'Site A'), project)).toBe(true);
    expect(canAccessProject(session('hr_manager', 'Site B'), project)).toBe(false);
  });
});
