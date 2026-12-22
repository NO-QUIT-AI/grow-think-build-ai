import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  allGoalsDone, createDesertLevel, desertGoals, desertLevelConfig, desertScore,
  desertText, moveDesert, tileAt, DESERT_MAX_LEVEL, type DesertState,
} from "./desert-survival";

const walk = (s: DesertState, tx: number, ty: number) => {
  let guard = 0;
  while ((s.player.x !== tx || s.player.y !== ty) && s.status === "playing" && guard++ < 300) {
    if (s.player.x !== tx) s = moveDesert(s, Math.sign(tx - s.player.x), 0);
    else s = moveDesert(s, 0, Math.sign(ty - s.player.y));
    if (s.lastEvent === "needRaft") break;
  }
  return s;
};

describe("desert survival adventure", () => {
  it("levels grow: bigger world, more people and hazards", () => {
    for (let l = 2; l <= DESERT_MAX_LEVEL; l++) {
      const a = desertLevelConfig(l - 1), b = desertLevelConfig(l);
      assert.ok(b.width > a.width && b.height > a.height && b.people > a.people && b.hazards > a.hazards);
    }
  });

  it("world has sea, island camp, tree, peak, build sites and enough wood", () => {
    for (let l = 1; l <= DESERT_MAX_LEVEL; l++) {
      const s = createDesertLevel(l);
      assert.equal(tileAt(s, s.seaStart, 0), "sea");
      assert.ok(s.camp.x >= s.seaStart + s.seaWidth, "camp across the sea");
      assert.equal(tileAt(s, s.tree.x, s.tree.y), "tree");
      assert.equal(tileAt(s, s.peak.x, s.peak.y), "peak");
      assert.ok(s.pickups.filter((p) => p.kind === "wood").length >= 5);
      assert.ok(s.pickups.some((p) => p.kind === "water") && s.pickups.some((p) => p.kind === "food"));
      assert.equal(s.people.length, desertLevelConfig(l).people);
      assert.deepEqual(createDesertLevel(l), s); // deterministic
      const cells = [s.player, s.tree, s.peak, s.raftSite, s.shelterSite, s.camp,
        ...s.pickups, ...s.people, ...s.hazards].map((c) => `${c.x},${c.y}`);
      assert.equal(new Set(cells).size, cells.length, `level ${l} overlap`);
    }
  });

  it("sea is blocked until raft is built from 3 wood at the shore", () => {
    let s = createDesertLevel(1);
    s = { ...s, player: { x: s.seaStart - 1, y: 0 } };
    const blocked = moveDesert(s, 1, 0);
    assert.equal(blocked.player.x, s.seaStart - 1);
    assert.equal(blocked.lastEvent, "needRaft");
    // at raft site without wood
    s = { ...createDesertLevel(1), player: { x: 0, y: 0 }, wood: 2 };
    s = walk(s, s.raftSite.x, s.raftSite.y);
    assert.equal(s.raftBuilt, false);
    // with 3 wood it builds and consumes them, then sea is crossable
    s = { ...s, wood: 3, player: { x: s.raftSite.x - 1, y: s.raftSite.y } };
    s = moveDesert(s, 1, 0);
    assert.ok(s.raftBuilt && s.wood === 0 && s.lastEvent === "builtRaft");
    s = walk(s, s.seaStart + s.seaWidth, s.player.y);
    assert.ok(s.crossedSea);
  });

  it("climb tree + mountain, build shelter, rescue, then camp wins", () => {
    let s: DesertState = { ...createDesertLevel(1), health: 100 };
    s = walk(s, s.tree.x, s.tree.y);
    assert.ok(s.climbedTree);
    s = walk(s, s.peak.x, s.peak.y);
    assert.ok(s.climbedMountain);
    // shelter needs 2 wood
    s = { ...s, wood: 5, player: { x: s.shelterSite.x - 1, y: s.shelterSite.y } };
    s = moveDesert(s, 1, 0);
    assert.ok(s.shelterBuilt && s.wood === 3);
    s = walk({ ...s, health: 100 }, s.raftSite.x, s.raftSite.y);
    assert.ok(s.raftBuilt);
    // rescue everyone + water/food by visiting them (health topped up for the tour)
    for (const p of [...s.people]) { s = { ...s, health: 100 }; s = walk(s, p.x, p.y); }
    assert.ok(desertGoals(s).rescue);
    for (const kind of ["water", "food"] as const) {
      const p = s.pickups.find((i) => i.kind === kind && !i.taken)!;
      s = { ...s, health: 100 };
      s = walk(s, p.x, p.y);
    }
    s = { ...s, health: 100 };
    s = walk(s, s.camp.x, s.camp.y);
    assert.ok(allGoalsDone(s));
    assert.equal(s.status, "won");
    assert.ok(desertScore(s) > 0);
    assert.equal(moveDesert(s, -1, 0), s);
  });

  it("camp does not win before goals; scorpions hurt; health zero loses", () => {
    let s = { ...createDesertLevel(1), raftBuilt: true };
    s = walk(s, s.camp.x, s.camp.y);
    assert.equal(s.status, "playing");
    assert.equal(s.lastEvent, "needGoals");
    const hz = s.hazards[0]!;
    const hurt = moveDesert({ ...s, player: { x: hz.x - 1, y: hz.y }, health: 100 }, 1, 0);
    assert.ok(hurt.health <= 100 - 12);
    const dead = moveDesert({ ...createDesertLevel(1), health: 1, player: { x: 5, y: 5 } }, 1, 0);
    assert.equal(dead.status, "lost");
  });

  it("text: English base, every app language complete incl. events", () => {
    const en = desertText("en");
    assert.match(en.blurb, /climb a tree and a mountain/);
    for (const lang of ["ur", "hi", "ar"] as const) {
      const t = desertText(lang);
      for (const k of Object.keys(en) as (keyof typeof en)[]) {
        if (k === "events") continue;
        assert.ok(String(t[k]).length > 0, `${lang}.${k}`);
      }
      for (const k of Object.keys(en.events)) assert.ok(k in t.events, `${lang}.events.${k}`);
      assert.notEqual(t.blurb, en.blurb);
    }
  });
});
