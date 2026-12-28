// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import {
  TINYASR_LANG,
  fixUrduLoanwords,
  tinyAsrEnabled,
  tinyAsrEventsToText,
} from "./tinyasr-urdu";

describe("TinyASR Urdu", () => {
  test("language forced to ur (Nastaliq), never hi/mr", () => {
    expect(TINYASR_LANG).toBe("ur");
  });
  test("flag off by default, ?tinyasr=1 enables test visit", () => {
    expect(tinyAsrEnabled("")).toBe(false);
    expect(tinyAsrEnabled("?tinyasr=1")).toBe(true);
    expect(tinyAsrEnabled("?x=1&tinyasr=1")).toBe(true);
    expect(tinyAsrEnabled("?tinyasr=10")).toBe(false);
  });
  test("loanword corrections from live test", () => {
    expect(fixUrduLoanwords("ایک ون وائز بناؤ")).toBe("ایک انوائس بناؤ");
    expect(fixUrduLoanwords("سیوی واٹس اپ پر بھیجو")).toBe("سی وی واٹس ایپ پر بھیجو");
    expect(fixUrduLoanwords("آج 15 آرڈر مکمل کیے")).toBe("آج 15 آرڈر مکمل کیے");
  });
  test("events to text (words + text shapes)", () => {
    expect(
      tinyAsrEventsToText([
        { type: "commit", words: [{ text: "میری" }, { text: "دکان" }] },
        { type: "commit", text: "500 درہم" },
      ]),
    ).toBe("میری دکان 500 درہم");
    expect(tinyAsrEventsToText(null)).toBe("");
    expect(tinyAsrEventsToText([])).toBe("");
  });
  test("no Devanagari in corrections", () => {
    expect(/[\u0900-\u097F]/.test(fixUrduLoanwords("ون وائز سیوی"))).toBe(false);
  });
});
