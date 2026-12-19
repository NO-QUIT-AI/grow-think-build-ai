import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createShooter, stepShooter, KILL_POINTS, LEVEL_LENGTH } from './pixel-shooter';
const idle = { left: false, right: false, jump: false, fire: false };
describe('pixel shooter', () => {
  it('killing an enemy with two hits gives points', () => {
    const s = createShooter(); s.status = 'running';
    s.enemies.push({ id: 99, x: 60, y: 0, hp: 2, cooldown: 99, dir: -1, dead: 0 }); s.nextSpawn = 1e9;
    for (let i = 0; i < 120; i++) stepShooter(s, { ...idle, fire: true }, 1 / 60);
    assert.equal(s.kills, 1); assert.equal(s.score, KILL_POINTS);
  });
  it('enemy bullets cost one health with a short grace period', () => {
    const s = createShooter(); s.status = 'running'; s.nextSpawn = 1e9;
    s.bullets.push({ x: s.x + 2, y: 14, vx: -1, enemy: true }, { x: s.x + 2, y: 14, vx: -1, enemy: true });
    stepShooter(s, idle, 1 / 60); assert.equal(s.hp, 4);
  });
  it('reaching the end wins', () => {
    const s = createShooter(); s.status = 'running'; s.x = LEVEL_LENGTH - 1; s.enemies = []; s.nextSpawn = 1e9;
    stepShooter(s, { ...idle, right: true }, 1 / 30); assert.equal(s.status, 'won');
  });
  it('next level keeps the score and has tougher robots', () => {
    const s = createShooter(3, 700); s.status = 'running'; s.x = 300;
    stepShooter(s, idle, 1 / 60);
    assert.equal(s.level, 3); assert.equal(s.score, 700); assert.ok(s.enemies.length > 0 && s.enemies.every(e => e.hp >= 2)); assert.ok(s.enemies.some(e => e.kind !== 'walker'));
  });
});
import { shooterLevelConfig } from './pixel-shooter';
describe('shooter levels add speed, robots and weapons', () => {
  it('config rises per level with new unlocks', () => {
    assert.ok(shooterLevelConfig(5).heroSpeed > shooterLevelConfig(1).heroSpeed);
    assert.ok(shooterLevelConfig(5).length > shooterLevelConfig(1).length);
    assert.equal(shooterLevelConfig(3).bulletsPerShot, 2);
    assert.equal(shooterLevelConfig(5).bulletsPerShot, 3);
    assert.equal(shooterLevelConfig(4).piercing, true);
    assert.match(shooterLevelConfig(5).unlock, /Flyer/);
  });
  it('level 5 spawns new robot kinds and triple shot fires', () => {
    const s = createShooter(5); s.status = 'running'; s.x = 500;
    stepShooter(s, { ...idle, fire: true }, 1 / 60);
    assert.ok(s.enemies.some(e => e.kind && e.kind !== 'walker'));
    assert.equal(s.bullets.filter(b => !b.enemy).length, 3);
  });
  it('ammo gives rapid fire and shield blocks a hit', () => {
    const s = createShooter(3); s.status = 'running'; s.nextSpawn = 1e9;
    s.pickups = [{ x: s.x, kind: 'ammo', taken: false }, { x: s.x, kind: 'shield', taken: false }];
    stepShooter(s, idle, 1 / 60);
    assert.ok(s.rapid > 7); assert.equal(s.shield, true);
    s.bullets.push({ x: s.x + 2, y: 14, vx: -1, enemy: true });
    stepShooter(s, idle, 1 / 60);
    assert.equal(s.hp, 5); assert.equal(s.shield, false);
  });
});
