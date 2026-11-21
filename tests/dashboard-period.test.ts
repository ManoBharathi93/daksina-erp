import { describe, expect, it } from "vitest";
import { presetRange, validRange } from "../src/services/dashboard-period";

describe("dashboard activity periods", () => {
  it("starts a Monday-based week and month in IST calendar dates", () => {
    expect(presetRange("week", "2026-11-21")).toEqual({
      from: "2026-11-16",
      to: "2026-11-21",
    });
    expect(presetRange("month", "2026-11-21")).toEqual({
      from: "2026-11-01",
      to: "2026-11-21",
    });
  });
  it("rejects reversed, impossible and overlong custom ranges", () => {
    expect(validRange("2026-11-20", "2026-11-19")).toBe(false);
    expect(validRange("2026-02-30", "2026-03-01")).toBe(false);
    expect(validRange("2024-01-01", "2026-01-01")).toBe(false);
  });
});
