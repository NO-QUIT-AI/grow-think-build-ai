import { describe, expect, test } from "bun:test";
import { parseLearnLesson, validLearnInput, containsPrivateData, lessonMemoryContent, LEARN_FROM_AI_SYSTEM } from "./learn-from-ai";
describe("learn-from-ai", () => {
  test("parses lesson JSON", () => {
    const l = parseLearnLesson('{"skill":"Prompt likhna","lesson":"Pehle kaam batao","template":"Meri [dukaan] ke liye website banao","contextSteps":["Kaam batao","Misaal do"],"practice":"Ek prompt likho","tags":["prompt"]}');
    expect(l?.skill).toBe("Prompt likhna"); expect(l?.contextSteps.length).toBe(2);
  });
  test("rejects junk and missing template", () => {
    expect(parseLearnLesson("hello")).toBeNull();
    expect(parseLearnLesson('{"skill":"x"}')).toBeNull();
  });
  test("validates input length", () => {
    expect(validLearnInput("ab")).toBeNull();
    expect(validLearnInput("  dukaan website seekhna hai ")).toBe("dukaan website seekhna hai");
  });
  test("private data blocked", () => {
    expect(containsPrivateData("mera email a@b.com hai")).toBe(true);
    expect(containsPrivateData("phone 0559654005")).toBe(true);
    expect(containsPrivateData("dukaan website banana seekhna hai")).toBe(false);
  });
  test("memory content + system privacy rule", () => {
    const l = parseLearnLesson('{"skill":"s","lesson":"l","template":"t [naam]","contextSteps":["c"],"practice":"p","tags":[]}')!;
    expect(lessonMemoryContent(l)).toContain("Template: t [naam]");
    expect(LEARN_FROM_AI_SYSTEM).toContain("PRIVATE data kabhi save na karo");
  });
});
