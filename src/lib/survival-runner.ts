import type { GameMode } from './survival-game';

export type RunnerAction = 'left' | 'right' | 'jump' | 'slide';
export type RunnerItem = { id: number; at: number; lane: number; kind: 'barrier' | 'beam' | 'rubble' | 'coin' | 'person'; done: boolean };
export type Runner = { mode: GameMode; distance: number; time: number; lane: number; visualLane: number; jump: number; slide: number; health: number; coins: number; rescued: number; score: number; speed: number; invincible: number; status: 'ready' | 'running' | 'levelup' | 'over'; level: number; items: RunnerItem[]; nextRow: number; best: number };
export const RUNNER_RESCUE_POINTS = 50;
export const RUNNER_COIN_POINTS = 10;
export const RUNNER_SPEED = 8;
/** Each level is this many metres; finishing one pauses for a level-complete screen. */
export const RUNNER_LEVEL_DISTANCE = 300;
export const RUNNER_LEVEL_BONUS = 100;
export function continueLevel(s: Runner) { if (s.status === 'levelup') { s.status = 'running'; s.health = 3; s.invincible = 1.5; } }
export const RUNNER_TIPS: Record<GameMode, readonly string[]> = {
  fire: ['Use stairs, never lifts.', 'Stay low beneath smoke. Get out and stay out.', 'Call emergency services once safely outside.'],
  flood: ['Move to higher ground.', 'Never walk or drive through floodwater.', 'Stay away from fallen power lines.'],
  earthquake: ['During shaking: drop, cover and hold on.', 'Stay away from windows and falling objects.', 'After shaking stops, follow official evacuation advice.'],
  war: ['Stay away from windows.', 'Follow official alerts, not rumours.', 'Keep water, medicines and documents in an emergency bag.'],
};
export function createRunner(mode: GameMode, best = 0): Runner {
  const state: Runner = { mode, distance: 0, time: 0, lane: 1, visualLane: 1, jump: 0, slide: 0, health: 3, coins: 0, rescued: 0, score: 0, speed: RUNNER_SPEED, invincible: 0, status: 'ready', level: 1, items: [], nextRow: 0, best };
  fillTrack(state);
  return state;
}
function fillTrack(s: Runner) {
  while (24 + s.nextRow * 18 < s.distance + 130) {
    const row = s.nextRow++, at = 24 + row * 18;
    const safeLane = (row * 7 + 1) % 3;
    // Rescue rows are clear. Every hazard row has at least one unobstructed lane.
    if (row % 4 === 2) s.items.push({ id: row * 10, at, lane: safeLane, kind: 'person', done: false });
    else for (let lane = 0; lane < 3; lane++) {
      if (lane !== safeLane) s.items.push({ id: row * 10 + lane, at, lane, kind: row % 3 === 0 ? 'barrier' : row % 3 === 1 ? 'beam' : 'rubble', done: false });
    }
    for (let c = 0; c < 3; c++) s.items.push({ id: row * 10 + 4 + c, at: at + 4 + c * 2, lane: safeLane, kind: 'coin', done: false });
  }
  s.items = s.items.filter(i => i.at > s.distance - 12);
}
export function runnerAction(s: Runner, action: RunnerAction) {
  if (s.status !== 'running') return;
  if (action === 'left') s.lane = Math.max(0, s.lane - 1);
  if (action === 'right') s.lane = Math.min(2, s.lane + 1);
  // Jump cancels a slide and slide fast-falls out of a jump, so a late
  // swipe is never swallowed by the previous move.
  if (action === 'jump' && s.jump === 0) { s.slide = 0; s.jump = 1; }
  if (action === 'slide' && s.slide === 0) { if (s.jump > 0) s.jump = Math.min(s.jump, .22); s.slide = .95; }
}
export function jumpHeight(s: Runner) { return s.jump > 0 ? Math.sin((1 - s.jump) * Math.PI) * 2.5 : 0; }
export function swipeAction(dx: number, dy: number): RunnerAction | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return null;
  return Math.abs(dx) > Math.abs(dy) ? dx < 0 ? 'left' : 'right' : dy < 0 ? 'jump' : 'slide';
}
export function stepRunner(s: Runner, delta: number) {
  if (s.status !== 'running') return;
  const dt = Math.min(Math.max(delta, 0), .05), previous = s.distance;
  s.time += dt;
  s.speed = Math.min(15, RUNNER_SPEED + s.distance / 500 + (s.level - 1) * .8);
  s.distance += s.speed * dt;
  s.visualLane += (s.lane - s.visualLane) * (1 - Math.exp(-18 * dt));
  s.jump = Math.max(0, s.jump - dt);
  // A slide queued in the air starts on landing, not mid-flight.
  if (s.jump === 0) s.slide = Math.max(0, s.slide - dt);
  s.invincible = Math.max(0, s.invincible - dt);
  for (const item of s.items) {
    // Resolve only when the item actually crosses the player plane.
    // The old ±0.45 m window marked items done before contact, so a
    // last-moment lane change could still be hit / miss a coin.
    if (item.done || item.at <= previous || item.at > s.distance) continue;
    item.done = true;
    if (Math.abs(s.visualLane - item.lane) > (item.kind === 'coin' ? .6 : item.kind === 'person' ? .5 : .4)) continue; // pickups are generous, hazards are exact
    if (item.kind === 'coin') s.coins++;
    else if (item.kind === 'person') s.rescued++;
    else {
      const avoided = item.kind === 'beam' ? s.slide > 0 : item.kind === 'barrier' ? jumpHeight(s) > .95 : false;
      if (!avoided && s.invincible === 0) { s.health--; s.invincible = 1.5; }
    }
  }
  s.score = Math.floor(s.distance) + s.coins * RUNNER_COIN_POINTS + s.rescued * RUNNER_RESCUE_POINTS + (s.level - 1) * RUNNER_LEVEL_BONUS;
  s.best = Math.max(s.best, s.score);
  if (s.health <= 0) s.status = 'over';
  else if (s.distance >= s.level * RUNNER_LEVEL_DISTANCE) { s.level++; s.status = 'levelup'; s.score += RUNNER_LEVEL_BONUS; s.best = Math.max(s.best, s.score); }
  fillTrack(s);
}