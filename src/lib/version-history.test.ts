// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { parseVersions, pushVersion, planRestore, versionList, formatVersionDate, MAX_VERSIONS } from "./version-history";
import { versionHistoryTexts } from "../i18n/version-history";

const now = new Date("2026-12-27T10:00:00Z");
const html = (n: string) => `<html><body>${n.repeat(40)}</body></html>`;

describe("parseVersions", () => {
  test("legacy strings and new objects both parse, junk dropped", () => {
    const v = parseVersions({ studio_history: [html("a"), { id: "x1", code: html("b"), savedAt: now.toISOString() }, "", 42, null] });
    expect(v.length).toBe(2);
    expect(v[0].savedAt).toBeNull();
    expect(v[1].id).toBe("x1");
  });
  test("missing blueprint is empty", () => {
    expect(parseVersions(null)).toEqual([]);
    expect(parseVersions({})).toEqual([]);
  });
});

describe("pushVersion", () => {
  test("keeps last 10, newest last", () => {
    let v = [];
    for (let i = 0; i < 15; i++) v = pushVersion(v, html(String(i)), now, `id-${i}`);
    expect(v.length).toBe(MAX_VERSIONS);
    expect(v.at(-1).id).toBe("id-14");
    expect(v[0].id).toBe("id-5");
  });
  test("duplicate of newest and empty code are no-ops", () => {
    const v = pushVersion([], html("a"), now, "1");
    expect(pushVersion(v, html("a"), now, "2").length).toBe(1);
    expect(pushVersion(v, "  ", now, "3").length).toBe(1);
  });
});

describe("planRestore", () => {
  test("restore is reversible and history accumulates (not swap-style)", () => {
    let v = pushVersion([], html("old"), now, "v-old");
    const plan = planRestore(v, html("new"), "v-old", now, "v-cur");
    expect(plan.code).toBe(html("old"));
    // Restored entry stays; current is added — list grows toward last 10.
    expect(plan.versions.map((x) => x.id)).toEqual(["v-old", "v-cur"]);
    // And restoring back works, growing again.
    const back = planRestore(plan.versions, plan.code, "v-cur", now, "v-back");
    expect(back.code).toBe(html("new"));
    expect(back.versions.map((x) => x.id)).toEqual(["v-old", "v-cur", "v-back"]);
  });
  test("each save adds a version until the last-10 cap", () => {
    let v = [];
    let current = html("0");
    for (let i = 1; i <= 12; i++) {
      v = pushVersion(v, current, now, `save-${i}`);
      current = html(String(i));
    }
    expect(v.length).toBe(MAX_VERSIONS);
    expect(versionList(v)[0].id).toBe("save-12");
  });
  test("unknown version returns null, same code is a no-op", () => {
    const v = pushVersion([], html("a"), now, "1");
    expect(planRestore(v, html("b"), "nope", now, "2")).toBeNull();
    expect(planRestore(v, html("a"), "1", now, "2").code).toBe(html("a"));
  });
});

describe("versionList + dates + languages", () => {
  test("list is newest first, metadata only", () => {
    let v = pushVersion([], html("a"), now, "1");
    v = pushVersion(v, html("b"), now, "2");
    const list = versionList(v);
    expect(list.map((x) => x.id)).toEqual(["2", "1"]);
    expect(list[0].code).toBeUndefined();
  });
  test("date formats per selected language, legacy is null", () => {
    expect(formatVersionDate(null, "ur")).toBeNull();
    expect(formatVersionDate(now.toISOString(), "en")).toContain("2026");
    expect(formatVersionDate(now.toISOString(), "ar")).toBeTruthy();
  });
  test("all four languages have full strings", () => {
    for (const lang of ["en", "ur", "hi", "ar"]) {
      const tx = versionHistoryTexts(lang);
      for (const value of Object.values(tx)) expect(value.trim().length).toBeGreaterThan(0);
    }
    expect(versionHistoryTexts("ur").title).toContain("Purani Version");
  });
});
