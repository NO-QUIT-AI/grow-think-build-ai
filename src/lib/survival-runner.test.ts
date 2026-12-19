import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRunner, continueLevel, RUNNER_LEVEL_DISTANCE, runnerAction, stepRunner, swipeAction, RUNNER_RESCUE_POINTS, RUNNER_COIN_POINTS } from './survival-runner';

const running = () => { const s = createRunner('war'); s.status = 'running'; s.items = []; s.nextRow = 999; return s; };
describe('endless rescue runner', () => {
  it('auto-runs and keeps its track bounded over ten minutes', () => {
    const s = running(); s.nextRow = 0;
    for (let n = 0; n < 600 * 60; n++) { s.health = 3; s.status = 'running'; stepRunner(s, 1 / 60); }
    assert.ok(s.distance > 6000); assert.ok(s.items.length < 90); assert.ok(s.speed > 15);
  });
  it('collects coins for 10 and rescues people for exactly 50 once', () => {
    const s = running(); s.items = [{ id: 1, at: .4, lane: 1, kind: 'person', done: false }, { id: 2, at: .4, lane: 1, kind: 'coin', done: false }];
    stepRunner(s, .05); stepRunner(s, .05);
    assert.equal(RUNNER_RESCUE_POINTS, 50); assert.equal(RUNNER_COIN_POINTS, 10); assert.equal(s.rescued, 1); assert.equal(s.coins, 1); assert.equal(s.score, 60);
  });
  it('jump clears a barrier but not solid rubble', () => {
    const s = running(); runnerAction(s, 'jump'); for (let i = 0; i < 24; i++) stepRunner(s, 1 / 60);
    s.items = [{ id: 1, at: s.distance + .2, lane: 1, kind: 'barrier', done: false }]; stepRunner(s, .05); assert.equal(s.health, 3);
    s.items = [{ id: 2, at: s.distance + .2, lane: 1, kind: 'rubble', done: false }]; stepRunner(s, .05); assert.equal(s.health, 2);
  });
  it('slide clears an overhead beam; running into it loses one heart', () => {
    for (const slide of [true, false]) { const s = running(); if (slide) runnerAction(s, 'slide'); s.items = [{ id: 1, at: .4, lane: 1, kind: 'beam', done: false }]; stepRunner(s, .05); assert.equal(s.health, slide ? 3 : 2); }
  });
  it('swipe and keyboard actions use the same directions with lane boundaries', () => {
    assert.equal(swipeAction(70, 2), 'right'); assert.equal(swipeAction(-70, 2), 'left'); assert.equal(swipeAction(2, -70), 'jump'); assert.equal(swipeAction(2, 70), 'slide'); assert.equal(swipeAction(8, 8), null);
    const s = running(); for (let i = 0; i < 5; i++) runnerAction(s, 'left'); assert.equal(s.lane, 0); for (let i = 0; i < 5; i++) runnerAction(s, 'right'); assert.equal(s.lane, 2);
  });
  it('ready, paused by caller, and finished runs do not advance', () => {
    const s = createRunner('fire'); stepRunner(s, .05); assert.equal(s.distance, 0); s.status = 'over'; stepRunner(s, .05); assert.equal(s.distance, 0);
  });
  it('every obstacle row preserves a clear lane in all four disasters', () => {
    for (const mode of ['war', 'fire', 'flood', 'earthquake'] as const) {
      const s = createRunner(mode); const obstacles = s.items.filter(i => ['barrier', 'beam', 'rubble'].includes(i.kind));
      for (const at of new Set(obstacles.map(i => i.at))) assert.ok(new Set(obstacles.filter(i => i.at === at).map(i => i.lane)).size <= 2);
    }
  });
  it('finishing a level pauses, then the next level starts with full health', () => {
    const s = running(); s.distance = RUNNER_LEVEL_DISTANCE - .01; s.health = 1; stepRunner(s, .05);
    assert.equal(s.status, 'levelup'); assert.equal(s.level, 2);
    stepRunner(s, .05); assert.equal(s.status, 'levelup');
    continueLevel(s); assert.equal(s.status, 'running'); assert.equal(s.health, 3);
  });
});
describe('runner fairness regressions', () => {
  it('does not resolve an obstacle before it reaches the player', () => {
    const s = running(); s.items = [{ id: 1, at: .44, lane: 1, kind: 'rubble', done: false }];
    stepRunner(s, 1 / 60); assert.equal(s.health, 3); assert.equal(s.items[0]?.done, false);
    runnerAction(s, 'left'); for (let i = 0; i < 30; i++) stepRunner(s, 1 / 60);
    assert.equal(s.health, 3);
  });
  it('a last-moment lane change into a coin still collects it', () => {
    const s = running(); s.lane = 0; s.visualLane = 0;
    s.items = [{ id: 1, at: .44, lane: 1, kind: 'coin', done: false }];
    stepRunner(s, 1 / 60); runnerAction(s, 'right');
    for (let i = 0; i < 30; i++) stepRunner(s, 1 / 60);
    assert.equal(s.coins, 1);
  });
  it('slide fast-falls out of a jump and jump cancels a slide', () => {
    const s = running(); runnerAction(s, 'jump');
    for (let i = 0; i < 10; i++) stepRunner(s, 1 / 60);
    runnerAction(s, 'slide'); assert.ok(s.jump <= .22); assert.ok(s.slide > 0);
    for (let i = 0; i < 20; i++) stepRunner(s, 1 / 60);
    assert.equal(s.jump, 0); assert.ok(s.slide > 0 && s.slide < .95);
    const b = running(); runnerAction(b, 'slide'); runnerAction(b, 'jump');
    assert.equal(b.slide, 0); assert.equal(b.jump, 1);
  });
});
import { runnerLevelConfig } from './survival-runner';
describe('runner levels add speed and new pickups', () => {
  it('speed, density and coin trails rise per level', () => {
    assert.ok(runnerLevelConfig(3).speedBonus > runnerLevelConfig(2).speedBonus);
    assert.ok(runnerLevelConfig(4).rowSpacing < runnerLevelConfig(1).rowSpacing);
    assert.ok(runnerLevelConfig(5).coinTrail > runnerLevelConfig(1).coinTrail);
    assert.match(runnerLevelConfig(2).unlock, /Shield/);
    assert.match(runnerLevelConfig(5).unlock, /Star/);
  });
  it('shield blocks one hit, heart heals, magnet and star activate', () => {
    const s = running();
    s.items = [
      { id: 1, at: .4, lane: 1, kind: 'shield', done: false },
      { id: 2, at: .4, lane: 1, kind: 'heart', done: false },
      { id: 3, at: .4, lane: 1, kind: 'magnet', done: false },
      { id: 4, at: .4, lane: 1, kind: 'star', done: false },
    ]; s.health = 3; stepRunner(s, .05);
    assert.equal(s.shield, true); assert.equal(s.health, 4); assert.ok(s.magnet > 7); assert.ok(s.star > 9);
    s.items = [{ id: 5, at: s.distance + .2, lane: 1, kind: 'rubble', done: false }]; stepRunner(s, .05);
    assert.equal(s.health, 4); assert.equal(s.shield, false);
  });
  it('higher level runs faster', () => {
    const a = running(); stepRunner(a, .05);
    const b = running(); b.level = 5; b.distance = 1200; stepRunner(b, .05);
    assert.ok(b.speed > a.speed + 3);
  });
});
