import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chatStepCap,
  isIdeaOnlyRequest,
  nextStepControl,
} from "./chat-intent";

test("idea-only requests stay chat, not build", () => {
  for (const text of [
    "Mujhe ek app ka idea do",
    "Website ke liye kuch ideas batao",
    "Sirf idea chahiye, app mat banao",
    "Dukaan ke liye app banana hai, pehle mashwara do ke kya features hon",
    "Give me an idea for a portfolio website",
    "Make an app idea for riders",
    "App kaise banau, guide karo",
    "Kya banaun jo log download karein?",
    "مجھے ایپ کا آئیڈیا دو",
  ]) {
    assert.equal(isIdeaOnlyRequest(text), true, text);
  }
});

test("explicit build requests still build", () => {
  for (const text of [
    "Meri dukaan ki website banao",
    "Is idea par ek website banao",
    "Build a portfolio website for me",
    "Make an app for my shop",
    "Logo bana do",
    "Hello, kaise ho?",
  ]) {
    assert.equal(isIdeaOnlyRequest(text), false, text);
  }
});

test("step caps: idea short, build unchanged", () => {
  assert.equal(chatStepCap(false, true), 8);
  assert.equal(chatStepCap(true, false), 60);
  assert.equal(chatStepCap(false, false), 40);
});

test("repeated learning saves force a text finish on chat turns", () => {
  const control = nextStepControl({
    stepNumber: 3,
    cap: 8,
    building: false,
    calledToolNames: ["save_knowledge", "save_knowledge", "save_knowledge"],
    allToolNames: ["save_knowledge", "recall_knowledge"],
  });
  assert.deepEqual(control, { type: "text-finish" });
});

test("learning loop during a build only removes learning tools", () => {
  const control = nextStepControl({
    stepNumber: 5,
    cap: 60,
    building: true,
    calledToolNames: ["save_knowledge", "save_knowledge"],
    allToolNames: ["save_knowledge", "recall_knowledge", "build_website"],
  });
  assert.deepEqual(control, {
    type: "exclude-learning",
    activeTools: ["build_website"],
  });
});

test("last step always finishes with text instead of a silent cap stop", () => {
  for (const [cap, building] of [[8, false], [60, true], [40, false]] as const) {
    assert.deepEqual(
      nextStepControl({
        stepNumber: cap - 1,
        cap,
        building,
        calledToolNames: [],
        allToolNames: ["build_website"],
      }),
      { type: "text-finish" },
    );
  }
  assert.equal(
    nextStepControl({
      stepNumber: 1,
      cap: 60,
      building: true,
      calledToolNames: ["collect_project_images"],
      allToolNames: ["build_website"],
    }),
    null,
  );
});
