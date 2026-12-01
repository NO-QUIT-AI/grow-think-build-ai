import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { damage, finalScore, LEVELS } from "./survival-action";
describe("survival action rules", () => {
  it("lying flat reduces bomb damage in war", () => { assert.ok(damage("war", "blast", true, false, false) < damage("war", "blast", false, false, false)); });
  it("only a table protects during earthquake", () => { assert.equal(damage("earthquake", "blast", true, true, false), 0); assert.ok(damage("earthquake", "blast", true, false, false) > 0); });
  it("helping people raises the score", () => { assert.ok(finalScore(50, 2, true) > finalScore(50, 0, true)); });
  it("every level has an exit, player and people to help", () => { for (const l of Object.values(LEVELS)) { const m = l.map.join(""); assert.ok(m.includes("E") && m.includes("P") && m.includes("H")); } });
});
