// Pure rules for the 16-bit style side-scrolling shooter. Browser-safe, no rendering.
export type ShooterInput = { left: boolean; right: boolean; jump: boolean; fire: boolean };
export type Enemy = { id: number; x: number; y: number; hp: number; cooldown: number; dir: number; dead: number };
export type Bullet = { x: number; y: number; vx: number; enemy: boolean };
export type Pickup = { x: number; kind: 'med' | 'ammo'; taken: boolean };
export type Shooter = {
  x: number; y: number; vy: number; facing: 1 | -1; hp: number; score: number; kills: number; fireCd: number; hurt: number; time: number;
  enemies: Enemy[]; bullets: Bullet[]; pickups: Pickup[]; nextSpawn: number; nextId: number; level: number; status: 'ready' | 'running' | 'won' | 'over'; events: string[];
};
export const LEVEL_LENGTH = 2400;
export const FLOOR = 0;
export const GRAVITY = 900;
export const KILL_POINTS = 100;
const SPEED = 90;
export const MAX_LEVEL = 5;

/** Level 1..MAX_LEVEL: later levels have tougher, faster, more frequent robots. Score carries over. */
export function createShooter(level = 1, score = 0): Shooter {
  const pickups: Pickup[] = [];
  for (let x = 400; x < LEVEL_LENGTH; x += 420) pickups.push({ x, kind: pickups.length % 2 ? 'ammo' : 'med', taken: false });
  return { x: 20, y: 0, vy: 0, facing: 1, hp: 5, score, kills: 0, fireCd: 0, hurt: 0, time: 0, enemies: [], bullets: [], pickups, nextSpawn: 220, nextId: 1, level, status: 'ready', events: [] };
}

export function stepShooter(s: Shooter, input: ShooterInput, dt: number) {
  if (s.status !== 'running') return;
  dt = Math.min(dt, 1 / 20); s.time += dt; s.fireCd -= dt; s.hurt -= dt;
  const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (move) s.facing = move > 0 ? 1 : -1;
  s.x = Math.max(0, Math.min(LEVEL_LENGTH, s.x + move * SPEED * dt));
  if (input.jump && s.y <= FLOOR) { s.vy = 330; s.events.push('jump'); }
  s.vy -= GRAVITY * dt; s.y = Math.max(FLOOR, s.y + s.vy * dt); if (s.y <= FLOOR) s.vy = 0;
  if (input.fire && s.fireCd <= 0) { s.fireCd = .22; s.bullets.push({ x: s.x + s.facing * 12, y: s.y + 14, vx: s.facing * 320, enemy: false }); s.events.push('shoot'); }
  while (s.x + 200 > s.nextSpawn && s.nextSpawn < LEVEL_LENGTH - 60) {
    s.enemies.push({ id: s.nextId++, x: s.nextSpawn, y: 0, hp: 2 + Math.floor((s.level - 1) / 2), cooldown: (1.2 + (s.nextId % 3) * .4) / (1 + (s.level - 1) * .15), dir: -1, dead: 0 });
    s.nextSpawn += Math.max(80, 150 - (s.level - 1) * 15) + (s.nextId * 37) % 90;
  }
  for (const e of s.enemies) {
    if (e.dead > 0) { e.dead += dt; continue; }
    const dx = s.x - e.x; e.dir = dx < 0 ? -1 : 1;
    if (Math.abs(dx) > 70) e.x += e.dir * (35 + (s.level - 1) * 8) * dt;
    e.cooldown -= dt;
    if (e.cooldown <= 0 && Math.abs(dx) < 190) { e.cooldown = 1.6 / (1 + (s.level - 1) * .15); s.bullets.push({ x: e.x + e.dir * 10, y: 14, vx: e.dir * 170, enemy: true }); }
    if (Math.abs(dx) < 10 && s.y < 20) hurt(s);
  }
  for (const b of s.bullets) {
    b.x += b.vx * dt;
    if (b.enemy) { if (Math.abs(b.x - s.x) < 7 && b.y > s.y && b.y < s.y + 26) { hurt(s); b.vx = 0; } }
    else for (const e of s.enemies) if (!e.dead && Math.abs(b.x - e.x) < 8) { b.vx = 0; if (--e.hp <= 0) { e.dead = .001; s.kills++; s.score += KILL_POINTS; s.events.push('boom'); } else s.events.push('hit'); break; }
  }
  s.bullets = s.bullets.filter(b => b.vx !== 0 && Math.abs(b.x - s.x) < 260);
  s.enemies = s.enemies.filter(e => e.dead < .6);
  for (const p of s.pickups) if (!p.taken && Math.abs(p.x - s.x) < 10) { p.taken = true; if (p.kind === 'med') s.hp = Math.min(5, s.hp + 2); s.score += 50; s.events.push('coin'); }
  if (s.hp <= 0) { s.status = 'over'; s.events.push('over'); }
  else if (s.x >= LEVEL_LENGTH) { s.status = 'won'; s.score += s.hp * 100; s.events.push('rescue'); }
}

function hurt(s: Shooter) { if (s.hurt > 0) return; s.hp -= 1; s.hurt = 1; s.events.push('hurt'); }
