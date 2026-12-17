// @ts-nocheck -- bun:test types are not in the app tsconfig (same as other lib tests)
import { describe, expect, test } from "bun:test";
import {
  REPORT_REASONS,
  canContact,
  isReportReason,
  validateReport,
} from "./blocks";

describe("block/report rules", () => {
  test("every report reason is accepted, unknown reasons rejected", () => {
    for (const reason of REPORT_REASONS) {
      expect(isReportReason(reason)).toBe(true);
      expect(validateReport(reason, "")).toBeNull();
    }
    expect(isReportReason("rude")).toBe(false);
    expect(validateReport("rude", "")).toBe("reason");
    expect(validateReport("", "")).toBe("reason");
  });

  test("details are optional but capped", () => {
    expect(validateReport("spam", "  ")).toBeNull();
    expect(validateReport("spam", "x".repeat(1000))).toBeNull();
    expect(validateReport("spam", "x".repeat(1001))).toBe("details");
  });

  test("blocked or self cannot be contacted", () => {
    expect(canContact(false, false)).toBe(true);
    expect(canContact(true, false)).toBe(false);
    expect(canContact(false, true)).toBe(false);
  });
});
