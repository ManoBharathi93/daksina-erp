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
  it("lets supervisors choose a project even when legacy site names differ", () => {
    expect(canWriteDailyReport(session("supervisor", "Site B"), project)).toBe(
      true,
    );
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
});
