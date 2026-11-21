import { describe, expect, it } from "vitest";
import { reportInput } from "../src/services/daily-report-validation";

const base = {
  projectId: "00000000-0000-4000-8000-000000000001",
  reportDate: "2026-11-21",
  status: "draft",
  workItems: [],
  manpower: [],
  equipment: [],
  materials: [],
  dieselLitres: 0,
  delays: "",
  safetyNotes: "",
  nextWork: "",
};

describe("daily report validation", () => {
  it("allows an incomplete draft but requires completed work on submission", () => {
    expect(reportInput.safeParse(base).success).toBe(true);
    expect(
      reportInput.safeParse({ ...base, status: "submitted" }).success,
    ).toBe(false);
    expect(
      reportInput.safeParse({
        ...base,
        status: "submitted",
        workItems: [
          { name: "Erection", quantity: 2, unit: "MT", location: "Bay 1" },
        ],
      }).success,
    ).toBe(true);
  });
  it("rejects invalid dates and negative resource usage", () => {
    expect(
      reportInput.safeParse({ ...base, reportDate: "2026-02-30" }).success,
    ).toBe(false);
    expect(reportInput.safeParse({ ...base, dieselLitres: -1 }).success).toBe(
      false,
    );
  });
});
