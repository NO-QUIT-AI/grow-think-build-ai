import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GAMES } from "./survival-game";
describe("survival game", () => {
  it("has 4 modes, each scene has 3 options and a valid answer", () => {
    assert.deepEqual(GAMES.map((g) => g.id), ["fire", "earthquake", "flood", "war"]);
    for (const g of GAMES) for (const s of g.scenes) { assert.equal(s.options.length, 3); assert.ok(s.options[s.correct]); }
  });
});
