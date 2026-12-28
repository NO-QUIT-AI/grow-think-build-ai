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
    expect(a.suggestions.map((s) => s.id)).toContain("data-table-csv");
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
