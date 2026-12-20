// @ts-nocheck
import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { canAutoResume, isAutoResume, MAX_AUTO_RESUMES, resumeDelayMs, shouldWatchdogResume, taskParts, WATCHDOG_MS } from "./chat-resume";
import { liveBuildCode } from "./build-activity";
import { repairHistory, restoreChunks, currentTask } from "./chat-recovery";
import { createChunkAssembler } from "./build-chunks";

const user = (id: string, text: string, auto = false): UIMessage => ({ id, role: "user", parts: [{ type: "text", text }], ...(auto ? { metadata: { auto: true } } : {}) });
const build = (state: string, html: string, part: number, output?: unknown) => ({ type: "tool-build_website", toolCallId: `c${part}`, state, input: { name: "S", summary: "s", html, part, done: false }, ...(output ? { output } : {}) }) as unknown as UIMessage["parts"][number];

describe("chat auto-resume", () => {
  it("reconnects after a dropped connection, at most five times", () => {
    expect(canAutoResume("network error", 0)).toBe(true);
    expect(canAutoResume("Failed to fetch", 2)).toBe(true);
    expect(canAutoResume('The AI connection stopped. Send "continue" to resume your project.', 1)).toBe(true);
    expect(canAutoResume("network error", MAX_AUTO_RESUMES)).toBe(false);
  });
  it("does not retry what only the user can fix", () => {
    expect(canAutoResume("Unauthorized", 0)).toBe(false);
    expect(canAutoResume("AI credits abhi khatam hain (quota) — thori dair baad dobara try karein.", 0)).toBe(false);
    expect(canAutoResume("Save your Studio draft before editing through Chat.", 0)).toBe(false);
  });
  it("waits longer after each attempt", () => {
    expect([0, 1, 2, 3, 4, 9].map(resumeDelayMs)).toEqual([1500, 3000, 6000, 15000, 30000, 30000]);
  });
  it("keeps finished parts and drops the half-written one when it continues", () => {
    const messages: UIMessage[] = [
      user("u1", "showroom web site bna do"),
      { id: "a1", role: "assistant", parts: [build("output-available", "<html>AAA", 1, { received: 1 }), build("input-streaming", "BB", 2)] },
      user("u2", "continue", true),
    ];
    expect(isAutoResume(messages[2]!)).toBe(true);
    const task = currentTask(messages);
    expect(task[0]?.id).toBe("u1");
    const chunks = createChunkAssembler(1000);
    restoreChunks(task, chunks);
    expect(chunks.pending()).toEqual(["build"]);
    expect(chunks.add("build", "BBB</html>", 2, true)).toEqual({ complete: true, content: "<html>AAABBB</html>" });
    expect(repairHistory(task)[1]?.parts).toHaveLength(1);
  });
  it("shows the code written before and after a reconnect as one file", () => {
    const messages: UIMessage[] = [
      user("u1", "showroom web site bna do"),
      { id: "a1", role: "assistant", parts: [build("output-available", "<html>AAA", 1, { received: 1 })] },
      user("u2", "continue", true),
      { id: "a2", role: "assistant", parts: [build("input-streaming", "BBB", 2)] },
    ];
    expect(liveBuildCode(taskParts(messages))).toBe("<html>AAABBB");
  });
});

it("watchdog resumes only when busy, stuck, attempts left", () => { expect(shouldWatchdogResume(true, 0, WATCHDOG_MS, 0)).toBe(true); expect(shouldWatchdogResume(true, 0, WATCHDOG_MS - 1, 0)).toBe(false); expect(shouldWatchdogResume(false, 0, WATCHDOG_MS * 2, 0)).toBe(false); expect(shouldWatchdogResume(true, 0, WATCHDOG_MS * 2, MAX_AUTO_RESUMES)).toBe(false); });
