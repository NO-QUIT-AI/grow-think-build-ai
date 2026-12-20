// @ts-nocheck
import { expect, test } from "bun:test";
import { HELP_ENTRIES, matchHelpEntry } from "./help-guide";
import { helpAssistantTexts } from "../i18n/help-assistant";

test("common requests match the right feature", () => {
  expect(matchHelpEntry("website banana hai")?.id).toBe("builds");
  expect(matchHelpEntry("cv kaise banau")?.id).toBe("cv");
  expect(matchHelpEntry("points kaise kamau mining se")?.id).toBe("mining");
  expect(matchHelpEntry("jalsa offline chat")?.id).toBe("jalsa");
  expect(matchHelpEntry("image generate karo")?.id).toBe("ai-tools");
  expect(matchHelpEntry("domain check karna hai")?.id).toBe("domains");
});

test("unknown text returns null, every entry has 3 steps and a route", () => {
  expect(matchHelpEntry("xyzzy foobar")).toBeNull();
  for (const e of HELP_ENTRIES) {
    expect(e.steps.length).toBe(3);
    expect(e.route.startsWith("/")).toBe(true);
  }
});

test("every tool request routes straight to its own page", () => {
  const cases: [string, string][] = [
    ["invoice banana hai", "/invoice-maker"],
    ["Ahmed ka bill banao", "/invoice-maker"],
    ["whatsapp order link chahiye", "/whatsapp-order-maker"],
    ["dukaan ka logo banana hai", "/logo-maker"],
    ["visiting card banana hai", "/business-card-maker"],
    ["passport photo chahiye", "/passport-photo"],
    ["photo ka background hatao", "/background-remover"],
    ["dukaan ka qr catalog", "/qr-shop-maker"],
    ["bol kar kaam karo", "/bol-kar-kaam"],
    ["video ki awaz saaf karo captions lagana", "/video-voice-cleaner"],
    ["video ka background badlo", "/video-background-changer"],
    ["story video banana hai", "/auto-video"],
    ["ready design template chahiye", "/template-studio"],
    ["dukaan ki website banana hai", "/website-maker"],
    ["scam report karna hai hifazat", "/security-center"],
    ["game khelna hai", "/survival-game"],
    ["top builders ranking dekho", "/leaderboard"],
    ["login karna hai password bhool gaya", "/auth"],
    ["dost ko call karna hai", "/messages"],
    ["cv kaise banau", "/cv"],
    ["jalsa offline chat", "/jalsa-chat"],
    ["community mein post karna hai", "/community"],
    ["nqai test points kaise milte hain", "/earn"],
    ["tasveer banao sunset ki", "/"],
    ["انوائس بنانا ہے", "/invoice-maker"],
    ["لوگو بنانا ہے", "/logo-maker"],
  ];
  for (const [q, route] of cases) expect(matchHelpEntry(q)?.route).toBe(route);
});

test("generic words do not hijack specific tools", () => {
  expect(matchHelpEntry("whatsapp order")?.id).toBe("whatsapp-order");
  expect(matchHelpEntry("photo ka background hatao")?.id).toBe("background-remover");
  expect(matchHelpEntry("website ka naam domain check")?.id).toBe("domains");
  const ids = HELP_ENTRIES.map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("every localized suggestion chip routes to a page", () => {
  for (const lang of ["en", "ur", "hi", "ar"] as const) {
    for (const s of helpAssistantTexts(lang).suggestions) {
      expect(matchHelpEntry(s)).not.toBeNull();
    }
  }
});
