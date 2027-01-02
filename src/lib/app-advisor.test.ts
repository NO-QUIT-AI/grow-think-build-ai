import { describe, expect, test } from "bun:test";
import { answerAdvisor, buildSuggestions, ADVISOR_RULE, suggestionBrief } from "./app-advisor";

const health = [
  { tool: "invoice-maker", message: "Save failed", status: "open", report_count: 7 },
  { tool: "logo-maker", message: "Blank preview", status: "open", report_count: 1 },
  { tool: "cv", message: "Old", status: "resolved", report_count: 99 },
];

describe("app advisor", () => {
  test("open health problems rank first, resolved ignored", () => {
    const s = buildSuggestions(health);
    expect(s[0].source).toBe("health");
    expect(s[0].title).toContain("invoice-maker");
    expect(s.some((x) => x.title.includes("cv ki"))).toBe(false);
  });
  test("no health: roadmap high priority first, all free-first", () => {
    const s = buildSuggestions([]);
    expect(s[0].priority).toBe("high");
    expect(s.every((x) => x.approval.length > 0)).toBe(true);
  });
  test("next/kami question answers with top 3 and never-self-modify rule", () => {
    const a = answerAdvisor("Bhai next andar kya update karen, kami kya hai?", health);
    expect(a.suggestions).toHaveLength(3);
    expect(a.text).toContain("code khud nahi badalti");
    expect(a.text).toContain("2 open problem");
  });
  test("earning question keeps earning-first, no spend suggestion", () => {
    const a = answerAdvisor("paisa kab aayega, earning ka mashwara do", []);
    expect(a.text).toContain("earning-first");
    expect(a.suggestions.map((s) => s.id)).not.toContain("data-table-csv");
  });
  test("tool question does not re-suggest existing tools", () => {
    const a = answerAdvisor("naya tool add karen?", []);
    expect(a.text).toContain("pehle se");
    expect(a.suggestions.every((s) => !/Logo Maker|CV Maker/.test(s.title))).toBe(true);
  });
  test("brief is approval-explicit copy text", () => {
    const b = suggestionBrief(buildSuggestions([])[0]);
    expect(b).toContain("Approval:");
    expect(b).toContain(ADVISOR_RULE);
  });
});
// fazool/needed distinct
import { answerAdvisor as aa } from "./app-advisor";
describe("fazool",()=>{test("honest",()=>{expect(aa("kaun se tools fazool hain jo nahi hone chahiye").text).toContain("core tools rakho")});test("needed",()=>{expect(aa("tumhein kya tools chahiye").text).toContain("chahiye")})});

describe("advisor sahi ginti (2026-12-30 wala ×27 bug)", () => {
  const now = Date.parse("2026-12-30T12:00:00+04:00");
  // Health page ka asal scene: 11 open, kul 27 occurrences.
  const scene = [
    { tool: "app", route: "/", message: "Unexpected token '{'", status: "open", report_count: 1, last_seen_at: "2026-12-30T04:42:00+04:00" },
    { tool: "app", route: "/auth", message: "Minified React error #418", status: "open", report_count: 5, last_seen_at: "2026-12-29T20:09:00+04:00" },
    { tool: "app", route: "/", message: "ResizeObserver loop completed with undelivered notifications.", status: "open", report_count: 13, last_seen_at: "2026-12-27T12:10:00+04:00" },
    ...["/bol-kar-kaam", "/about-project", "/invoice-maker", "/cv", "/whatsapp-order-maker"].map((route) => ({
      tool: "app", route, message: "Failed to fetch dynamically imported module", status: "open", report_count: 1, last_seen_at: "2026-12-27T10:12:00+04:00",
    })),
    { tool: "app", route: "/terms", message: "Minified React error #418", status: "open", report_count: 1, last_seen_at: "2026-12-23T10:00:00+04:00" },
    { tool: "app", route: "/", message: "Failed to fetch dynamically imported module (lovable preview)", status: "open", report_count: 1, last_seen_at: "2026-12-20T10:00:00+04:00" },
    { tool: "app", route: "/", message: "Importing a module script failed (lovable preview)", status: "open", report_count: 1, last_seen_at: "2026-12-20T11:00:00+04:00" },
  ];
  test("har ghalti ki apni ginti — koi ×27 nahi, taaza ghalti pehle", () => {
    const s = buildSuggestions(scene, now);
    expect(s.some((x) => x.title.includes("×27"))).toBe(false);
    const token = s.find((x) => x.why.includes("Unexpected token"));
    expect(token?.title).toContain("×1");
    expect(token?.why).toContain("aakhri dafa");
    // /auth #418 kal raat aayi thi, 12 ghantay se dobara nahi — top par nahi.
    expect(s[0]?.title).not.toContain("/auth");
  });
  test("×75 wala scene: taaza dohraayi top par, purani fix-shuda neeche", () => {
    const evening = Date.parse("2026-12-30T18:28:00+04:00");
    const s = buildSuggestions([
      { tool: "app", route: "/", message: "Unexpected token '{'", status: "open", report_count: 75, last_seen_at: "2026-12-30T18:20:00+04:00" },
      { tool: "app", route: "/auth", message: "Minified React error #418", status: "open", report_count: 5, last_seen_at: "2026-12-29T20:09:00+04:00" },
      { tool: "app", route: "/background-remover", message: "Script error.", status: "open", report_count: 1, last_seen_at: "2026-12-30T17:00:00+04:00" },
    ], evening);
    expect(s[0]?.title).toContain("×75");
    const stale = s.find((x) => x.id === "health-stale-reports");
    expect(stale?.title).toContain("×5");
    expect(stale?.why).toContain("shayad theek ho gayi");
    // Next advice purani ghalti nahi: top 3 mein /auth nahi.
    expect(s.slice(0, 3).some((x) => x.title.includes("/auth"))).toBe(false);
  });
  test("purani reports alag, nayi ghaltiyon mein nahi ginti", () => {
    const s = buildSuggestions(scene, now);
    const stale = s.find((x) => x.id === "health-stale-reports");
    expect(stale?.title).toContain("×26"); // ResizeObserver 13 + chunk 5 + preview 2 + /auth 5 + /terms 1 (12h se dobara nahi)
    expect(s.filter((x) => x.source === "health" && x.id !== "health-stale-reports")
      .some((x) => x.why.includes("ResizeObserver"))).toBe(false);
  });
  test("Data Table ban chuka — dobara suggestion nahi", () => {
    const s = buildSuggestions([], now);
    expect(s.some((x) => /data table/i.test(x.title))).toBe(false);
    expect(answerAdvisor("tumhein kya tools chahiye", []).text).toContain("ban chuke hain");
  });
});

describe("advisor greeting purani reports chhupata nahi (2027-01-02)", () => {
  test("taaza problem na ho to purani open reports gin kar bataata hai", () => {
    const old = new Date(Date.now() - 48 * 3600_000).toISOString();
    const a = answerAdvisor("Aaj sab se important ek advice kya hai aur kyun?", [
      { tool: "app", route: "/", message: "Unexpected token '{'", status: "open", report_count: 78, last_seen_at: old },
      { tool: "app", route: "/auth", message: "Minified React error #418", status: "open", report_count: 5, last_seen_at: old },
    ]);
    expect(a.text).toContain("koi taaza open problem nahi");
    expect(a.text).toContain("2 purani report ab bhi open");
    expect(a.suggestions[0]?.id).toBe("call-turn-test");
  });
});
