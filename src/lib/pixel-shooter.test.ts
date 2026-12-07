import { describe, expect, it } from 'vitest';
import { createShooter, stepShooter, KILL_POINTS, LEVEL_LENGTH } from './pixel-shooter';
const idle = { left: false, right: false, jump: false, fire: false };
describe('pixel shooter', () => {
  it('killing an enemy with two hits gives points', () => {
    const s = createShooter(); s.status = 'running';
    s.enemies.push({ id: 99, x: 60, y: 0, hp: 2, cooldown: 99, dir: -1, dead: 0 }); s.nextSpawn = 1e9;
    for (let i = 0; i < 120; i++) stepShooter(s, { ...idle, fire: true }, 1 / 60);
    expect(s.kills).toBe(1); expect(s.score).toBe(KILL_POINTS);
  });
  it('enemy bullets cost one health with a short grace period', () => {
    const s = createShooter(); s.status = 'running'; s.nextSpawn = 1e9;
    s.bullets.push({ x: s.x + 2, y: 14, vx: -1, enemy: true }, { x: s.x + 2, y: 14, vx: -1, enemy: true });
    stepShooter(s, idle, 1 / 60); expect(s.hp).toBe(4);
  });
  it('reaching the end wins', () => {
    const s = createShooter(); s.status = 'running'; s.x = LEVEL_LENGTH - 1; s.enemies = []; s.nextSpawn = 1e9;
    stepShooter(s, { ...idle, right: true }, 1 / 30); expect(s.status).toBe('won');
  });
});
