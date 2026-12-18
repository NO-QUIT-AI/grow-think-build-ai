// @ts-nocheck -- Bun test runner.
import { expect, test } from "bun:test";
import { assertEditBase, capHistory, claudeFrames, editedCode, validateStudioCode } from "./studio-edit";
test("edits only code and removes a whole response fence", () => {
  expect(editedCode('```html\n<h1>NO QUIT AI</h1>\n```')).toBe('<h1>NO QUIT AI</h1>');
});
test("rejects applying a preview to a changed file", () => {
  expect(() => assertEditBase("new", "old")).toThrow("File changed");
  expect(() => assertEditBase("old", "old")).not.toThrow();
});
test("streams split frames after ping and empty thinking without stalling", () => {
  let result = claudeFrames('data: {"type":"ping"}\n\ndata: {"type":"content_block_delta","delta":{"type":"thinking_delta","text":""}}\n\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"<h');
  expect(result.events.length).toBe(2);
  result = claudeFrames(result.rest + '1>"}}\n\ndata: {"type":"message_stop"}\n\n');
  expect(result.events[0].delta.text).toBe("<h1>");
  expect(result.events[1].type).toBe("message_stop");
});
test("extracts fenced code even with explanation around it", () => {
  expect(editedCode('Here:\n```html\n<h1>x</h1>\n```\nDone')).toBe("<h1>x</h1>");
});
test("empty or oversized code cannot be saved", () => {
  expect(validateStudioCode("")).toContain("empty");
  expect(validateStudioCode("  <p>hi</p>  ")).toContain("empty");
  expect(validateStudioCode("<html>" + "x".repeat(300_000))).toContain("too large");
  expect(validateStudioCode("<html><body>hello world, this is a page</body></html>")).toBeNull();
});
test("history is capped by entries and total size", () => {
  expect(capHistory(Array.from({length: 15}, (_, i) => String(i)))).toHaveLength(10);
  const big = "x".repeat(600_000);
  expect(capHistory([big, big, big, big])).toHaveLength(2);
});
test("malformed stream frame does not crash parsing", () => {
  const r = claudeFrames('data: {broken\n\ndata: {"type":"message_stop"}\n\n');
  expect(r.events).toHaveLength(1);
});
