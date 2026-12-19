// Pure rules for the 16-bit style side-scrolling shooter. Browser-safe, no rendering.
export type ShooterInput = { left: boolean; right: boolean; jump: boolean; fire: boolean };
export type EnemyKind = 'walker' | 'runner' | 'shooter' | 'tank' | 'flyer';
export type Enemy = { id: number; x: number; y: number; hp: number; cooldown: number; dir: number; dead: number; kind?: EnemyKind };
export type Bullet = { x: number; y: number; vx: number; vy?: number; enemy: boolean; pierce?: boolean };
export type Pickup = { x: number; kind: 'med' | 'ammo' | 'shield' | 'star'; taken: boolean };
export type Shooter = {
  x: number; y: number; vy: number; facing: 1 | -1; hp: number; score: number; kills: number; fireCd: number; hurt: number; time: number;
  enemies: Enemy[]; bullets: Bullet[]; pickups: Pickup[]; nextSpawn: number; nextId: number; level: number; status: 'ready' | 'running' | 'won' | 'over'; events: string[];
  rapid: number; shield: boolean; doubleScore: number;
};
export const LEVEL_LENGTH = 2400;
export const FLOOR = 0;
export const GRAVITY = 900;
export const KILL_POINTS = 100;
export const MAX_LEVEL = 10;
export const shooterLevelLength = (level: number) => LEVEL_LENGTH + (Math.max(1, level) - 1) * 300;
/** Every level: faster hero + robots, and a new robot / weapon / pickup unlock. */
export function shooterLevelConfig(level: number) {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return {
    level: l, length: shooterLevelLength(l),
    heroSpeed: 90 + (l - 1) * 6,
    enemySpeed: 35 + (l - 1) * 7,
    spawnGap: Math.max(70, 150 - (l - 1) * 10),
    fireCooldown: l >= 2 ? .15 : .22,
    bulletsPerShot: l >= 5 ? 3 : l >= 3 ? 2 : 1,
    piercing: l >= 4,
    unlock: l === 1 ? 'Walker robots' : l === 2 ? '🏃 Runner robots + rapid fire' : l === 3 ? '🎯 Shooter robots + double shot + shield pickup' : l === 4 ? '🛡️ Tank robots + piercing bullets' : l === 5 ? '🚁 Flyer robots + triple shot + ⭐ double-score pickup' : `⚡ Speed up — robots level ${l}`,
  };
}
const ENEMY_KINDS: EnemyKind[] = ['walker', 'runner', 'shooter', 'tank', 'flyer'];
export function createShooter(level = 1, score = 0): Shooter {
  const cfg = shooterLevelConfig(level), pickups: Pickup[] = [];
  const kinds: Pickup['kind'][] = level >= 5 ? ['med', 'ammo', 'shield', 'star'] : level >= 3 ? ['med', 'ammo', 'shield'] : ['med', 'ammo'];
  for (let x = 400; x < cfg.length; x += 420) pickups.push({ x, kind: kinds[pickups.length % kinds.length]!, taken: false });
  return { x: 20, y: 0, vy: 0, facing: 1, hp: 5, score, kills: 0, fireCd: 0, hurt: 0, time: 0, enemies: [], bullets: [], pickups, nextSpawn: 220, nextId: 1, level, status: 'ready', events: [], rapid: 0, shield: false, doubleScore: 0 };
}
export function stepShooter(s: Shooter, input: ShooterInput, dt: number) {
  if (s.status !== 'running') return;
  dt = Math.min(dt, 1 / 20); s.time += dt; s.fireCd -= dt; s.hurt -= dt;
  s.rapid = Math.max(0, s.rapid - dt); s.doubleScore = Math.max(0, s.doubleScore - dt);
  const cfg = shooterLevelConfig(s.level);
  const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (move) s.facing = move > 0 ? 1 : -1;
  s.x = Math.max(0, Math.min(cfg.length, s.x + move * cfg.heroSpeed * dt));
  if (input.jump && s.y <= FLOOR) { s.vy = 330; s.events.push('jump'); }
  s.vy -= GRAVITY * dt; s.y = Math.max(FLOOR, s.y + s.vy * dt); if (s.y <= FLOOR) s.vy = 0;
  if (input.fire && s.fireCd <= 0) {
    s.fireCd = s.rapid > 0 ? .09 : cfg.fireCooldown;
    const shots = cfg.bulletsPerShot === 3 ? [{ y: 8, vy: -45 }, { y: 14, vy: 0 }, { y: 20, vy: 45 }] : cfg.bulletsPerShot === 2 ? [{ y: 10, vy: 0 }, { y: 18, vy: 0 }] : [{ y: 14, vy: 0 }];
    for (const shot of shots) s.bullets.push({ x: s.x + s.facing * 12, y: s.y + shot.y, vx: s.facing * 340, vy: shot.vy, enemy: false, pierce: cfg.piercing });
    s.events.push('shoot');
  }
  while (s.x + 200 > s.nextSpawn && s.nextSpawn < cfg.length - 60) {
    const available = ENEMY_KINDS.slice(0, Math.min(5, s.level));
    const kind = available[(s.nextId - 1) % available.length]!;
    const baseHp = 2 + Math.floor((s.level - 1) / 2);
    s.enemies.push({ id: s.nextId++, x: s.nextSpawn, y: kind === 'flyer' ? 42 : 0, kind,
      hp: kind === 'tank' ? baseHp + 4 : kind === 'runner' ? Math.max(1, baseHp - 1) : baseHp,
      cooldown: (kind === 'shooter' ? .8 : 1.2 + (s.nextId % 3) * .4) / (1 + (s.level - 1) * .15), dir: -1, dead: 0 });
    s.nextSpawn += cfg.spawnGap + (s.nextId * 37) % 90;
  }
  for (const e of s.enemies) {
    if (e.dead > 0) { e.dead += dt; continue; }
    const kind = e.kind ?? 'walker', dx = s.x - e.x; e.dir = dx < 0 ? -1 : 1;
    if (kind === 'flyer') e.y = 42 + Math.sin(s.time * 3 + e.id) * 8;
    const speed = cfg.enemySpeed * (kind === 'runner' ? 1.8 : kind === 'tank' ? .55 : kind === 'flyer' ? 1.25 : 1);
    const keepDistance = kind === 'shooter' ? 130 : 70;
    if (Math.abs(dx) > keepDistance) e.x += e.dir * speed * dt;
    e.cooldown -= dt;
    if (e.cooldown <= 0 && Math.abs(dx) < 200) { e.cooldown = (kind === 'shooter' ? .95 : 1.6) / (1 + (s.level - 1) * .15); s.bullets.push({ x: e.x + e.dir * 10, y: e.y + 14, vx: e.dir * (170 + (s.level - 1) * 10), enemy: true }); }
    if (Math.abs(dx) < 10 && Math.abs(s.y - e.y) < 20) hurt(s);
  }
  for (const b of s.bullets) {
    b.x += b.vx * dt; b.y += (b.vy ?? 0) * dt;
    if (b.enemy) { if (Math.abs(b.x - s.x) < 7 && b.y > s.y && b.y < s.y + 26) { hurt(s); b.vx = 0; } }
    else for (const e of s.enemies) if (!e.dead && Math.abs(b.x - e.x) < 8 && Math.abs(b.y - (e.y + 12)) < 17) {
      if (!b.pierce) b.vx = 0;
      if (--e.hp <= 0) { e.dead = .001; s.kills++; s.score += KILL_POINTS * (s.doubleScore > 0 ? 2 : 1); s.events.push('boom'); } else s.events.push('hit');
      if (!b.pierce) break;
    }
  }
  s.bullets = s.bullets.filter(b => b.vx !== 0 && Math.abs(b.x - s.x) < 300 && b.y > -10 && b.y < 120);
  s.enemies = s.enemies.filter(e => e.dead < .6);
  for (const p of s.pickups) if (!p.taken && Math.abs(p.x - s.x) < 10) {
    p.taken = true;
    if (p.kind === 'med') s.hp = Math.min(5, s.hp + 2);
    else if (p.kind === 'ammo') s.rapid = 8;
    else if (p.kind === 'shield') s.shield = true;
    else if (p.kind === 'star') s.doubleScore = 10;
    s.score += 50; s.events.push('coin');
  }
  if (s.hp <= 0) { s.status = 'over'; s.events.push('over'); }
  else if (s.x >= cfg.length) { s.status = 'won'; s.score += s.hp * 100; s.events.push('rescue'); }
}
function hurt(s: Shooter) {
  if (s.hurt > 0) return;
  if (s.shield) { s.shield = false; s.hurt = 1; s.events.push('hit'); return; }
  s.hp -= 1; s.hurt = 1; s.events.push('hurt');
}
