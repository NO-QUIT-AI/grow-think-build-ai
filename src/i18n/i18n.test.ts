import assert from "node:assert/strict";
import test from "node:test";

import { LANGUAGES, translations, type Lang } from "./translations";
import { qrMenuTexts } from "./qr-menu";
import { whatsappOrderTexts } from "./whatsapp-order";
import { invoiceTexts } from "./invoice";
import { businessCardTexts } from "./business-card";
import { backgroundRemoverTexts } from "./background-remover";
import { passportPhotoTexts } from "./passport-photo";
import { templateStudioTexts } from "./template-studio";
import { websiteMakerTexts } from "./website-maker";
import { toolsMenuTexts } from "./tools-menu";
import { homeAuthTexts } from "./home-auth";
import { blockReportTexts } from "./block-report";
import { logoMakerTexts } from "./logo-maker";
import { videoVoiceCleanerTexts } from "./video-voice-cleaner";
import { videoBackgroundChangerTexts } from "./video-background-changer";
import { voiceCommandTexts } from "./voice-command";
import { helpAssistantTexts, helpEntryTexts } from "./help-assistant";
import { HELP_ENTRIES } from "../lib/help-guide";

const LANGS = LANGUAGES.map((l) => l.code) as Lang[];

function flatten(value: unknown, prefix = ""): string[] {
  if (typeof value === "string") return [prefix];
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k));
  }
  return [prefix];
}

function assertParity(name: string, byLang: Record<Lang, unknown>) {
  const base = flatten(byLang.en).sort();
  for (const lang of LANGS) {
    assert.deepEqual(flatten(byLang[lang]).sort(), base, `${name}: ${lang} keys differ from en`);
    for (const key of base) {
      const value = key
        .split(".")
        .reduce<unknown>((acc, part) => (acc as Record<string, unknown>)?.[part], byLang[lang]);
      assert.equal(typeof value, "string", `${name}: ${lang}.${key} is not a string`);
      assert.ok((value as string).trim().length > 0, `${name}: ${lang}.${key} is empty`);
    }
  }
}

test("every language has the same translation keys, none empty", () => {
  assertParity("translations", translations);
  assertParity(
    "qr-menu",
    Object.fromEntries(LANGS.map((l) => [l, qrMenuTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "whatsapp-order",
    Object.fromEntries(LANGS.map((l) => [l, whatsappOrderTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "invoice",
    Object.fromEntries(LANGS.map((l) => [l, invoiceTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "business-card",
    Object.fromEntries(LANGS.map((l) => [l, businessCardTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "background-remover",
    Object.fromEntries(LANGS.map((l) => [l, backgroundRemoverTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "passport-photo",
    Object.fromEntries(LANGS.map((l) => [l, passportPhotoTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "template-studio",
    Object.fromEntries(LANGS.map((l) => [l, templateStudioTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "website-maker",
    Object.fromEntries(LANGS.map((l) => [l, websiteMakerTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "tools-menu",
    Object.fromEntries(LANGS.map((l) => [l, toolsMenuTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "block-report",
    Object.fromEntries(LANGS.map((l) => [l, blockReportTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "logo-maker",
    Object.fromEntries(LANGS.map((l) => [l, logoMakerTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "video-voice-cleaner",
    Object.fromEntries(LANGS.map((l) => [l, videoVoiceCleanerTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "video-background-changer",
    Object.fromEntries(LANGS.map((l) => [l, videoBackgroundChangerTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "voice-command",
    Object.fromEntries(LANGS.map((l) => [l, voiceCommandTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "help-assistant",
    Object.fromEntries(LANGS.map((l) => [l, helpAssistantTexts(l)])) as Record<Lang, unknown>,
  );
  assertParity(
    "home-auth",
    Object.fromEntries(LANGS.map((l) => [l, homeAuthTexts(l)])) as Record<Lang, unknown>,
  );
});

test("hindi and arabic tool texts are not the english fallback", () => {
  for (const texts of [qrMenuTexts, whatsappOrderTexts, invoiceTexts, businessCardTexts]) {
    assert.notEqual(texts("hi").subtitle, texts("en").subtitle);
    assert.notEqual(texts("ar").subtitle, texts("en").subtitle);
  }
});

test("hidden tools stay out of the menu and points use the test-points name", () => {
  for (const lang of LANGS) {
    const tools = toolsMenuTexts(lang).tools as Record<string, string>;
    assert.equal(tools["byok-video"], undefined);
    assert.equal(tools["space"], undefined);
    assert.equal(tools["player"], undefined);
    assert.equal(tools["qr-menu"], "QR Shop Maker");
    assert.equal(translations[lang].earn, "NQAI Test Points");
    assert.equal(translations[lang].earn_title, "NQAI Test Points");
  }
});

test("home and menu use the two sections with no third-party builder name", () => {
  for (const lang of LANGS) {
    const home = homeAuthTexts(lang);
    assert.ok(home.buildTitle.trim().length > 0);
    assert.ok(home.dailyTitle.trim().length > 0);
    const sections = toolsMenuTexts(lang).sections as Record<string, string>;
    assert.deepEqual(Object.keys(sections).sort(), ["builder", "daily"]);
    for (const value of [...Object.values(home), ...Object.values(sections)]) {
      assert.ok(!/lovable/i.test(value), `${lang}: third-party name in UI text`);
    }
  }
});

test("two-section labels follow the selected language", () => {
  assert.equal(homeAuthTexts("en").buildTitle, "Make an App");
  assert.equal(homeAuthTexts("en").dailyTitle, "Daily Work + Friends");
  assert.equal(toolsMenuTexts("en").sections.builder, "MAKE AN APP");
  assert.equal(toolsMenuTexts("en").sections.daily, "DAILY WORK + FRIENDS");
  assert.equal(toolsMenuTexts("en").tools["bol-kar-kaam"], "Speak to Work");
  assert.equal(voiceCommandTexts("en").title, "Speak to Work");
  assert.equal(homeAuthTexts("ur").buildTitle, "App Banao");
  assert.equal(homeAuthTexts("ur").dailyTitle, "Roz Ka Kaam + Dost");
  for (const lang of ["hi", "ar"] as Lang[]) {
    assert.notEqual(homeAuthTexts(lang).buildTitle, homeAuthTexts("en").buildTitle);
    assert.notEqual(homeAuthTexts(lang).dailyTitle, homeAuthTexts("en").dailyTitle);
    assert.notEqual(toolsMenuTexts(lang).tools["bol-kar-kaam"], "Bol Kar Kaam Karo");
  }
});

test("clean front prompt and bottom tabs follow the selected language", () => {
  assert.equal(homeAuthTexts("en").promptTitle, "What do you want to make?");
  assert.equal(homeAuthTexts("en").navHome, "Home");
  assert.equal(homeAuthTexts("en").navFriends, "Friends");
  assert.equal(homeAuthTexts("ur").promptTitle, "Kya banana hai?");
  assert.equal(homeAuthTexts("ur").navHome, "Ghar");
  assert.equal(homeAuthTexts("ur").navFriends, "Dost");
  for (const lang of LANGS) {
    const home = homeAuthTexts(lang);
    for (const key of ["promptTitle", "promptPlaceholder", "navHome", "navTools", "navFriends", "navProfile"] as const) {
      assert.ok(home[key].trim().length > 0, `${lang}.${key} empty`);
    }
  }
});

test("tools icon grid category chips follow the selected language", () => {
  assert.equal(toolsMenuTexts("en").allTools, "All");
  assert.equal(toolsMenuTexts("ur").allTools, "Sab");
  for (const lang of LANGS) {
    assert.ok(toolsMenuTexts(lang).allTools.trim().length > 0, `${lang}.allTools empty`);
    assert.ok(toolsMenuTexts(lang).searchPlaceholder.trim().length > 0);
  }
});

test("help assistant follows the selected language fully", () => {
  const en = helpAssistantTexts("en");
  assert.equal(en.placeholder, "What do you want to do?");
  for (const text of [en.greeting, en.fallback, ...en.suggestions]) {
    assert.ok(!/banana hai|chahiye|kaise banau|dost ko/i.test(text), `Roman Urdu in en: ${text}`);
  }
  const ur = helpAssistantTexts("ur");
  assert.ok(ur.suggestions.some((s) => s.includes("banana hai")));
  assert.notEqual(ur.greeting, en.greeting);
  for (const lang of ["hi", "ar"] as Lang[]) {
    const tx = helpAssistantTexts(lang);
    assert.notEqual(tx.greeting, en.greeting);
    assert.notEqual(tx.placeholder, en.placeholder);
    assert.ok(tx.suggestions.every((s) => !/banana hai/i.test(s)));
  }
  // Every guide entry has ur/hi/ar text with 3 steps.
  for (const entry of HELP_ENTRIES) {
    for (const lang of ["ur", "hi", "ar"] as const) {
      const text = helpEntryTexts[lang][entry.id];
      assert.ok(text, `${lang} missing guide text for ${entry.id}`);
      assert.equal(text.steps.length, 3);
      assert.ok(text.title.trim() && text.what.trim() && text.tip.trim());
    }
  }
});
