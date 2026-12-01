import type { GameMode } from "./survival-game";

/** Map legend: # wall, . floor, E exit (safe zone), P player, H person to help, T table, I helpful item */
export type ActionLevel = {
  mode: GameMode; title: string; goal: string; coverLabel: string; itemName: string; itemTip: string;
  map: string[]; hazardEmoji: string; warnEmoji: string;
};

export const LEVELS: Record<GameMode, ActionLevel> = {
  fire: { mode: "fire", title: "Escape the burning building", goal: "Grab the wet cloth, help people and take the stairs out. Never the lift!",
    coverLabel: "Crawl low", itemName: "Wet cloth 🧣", itemTip: "Wet cloth on your mouth — smoke hurts you less.", hazardEmoji: "🔥", warnEmoji: "💨",
    map: ["##########", "#P..#...H#", "#.I.#.##.#", "#...F....#", "#.##.#.#.#", "#H...#...#", "#.#.....L#", "###E######"] },
  earthquake: { mode: "earthquake", title: "Survive the earthquake", goal: "When the ground shakes, hide under a table. Then help people reach the open park.",
    coverLabel: "Hide under table", itemName: "Torch 🔦", itemTip: "Torch found — you can see in the dark after the quake.", hazardEmoji: "🧱", warnEmoji: "⚠️",
    map: ["##########", "#P..T...H#", "#..#..#..#", "#T....T..#", "#.I#..#..#", "#H...T...#", "#........#", "######EE##"] },
  flood: { mode: "flood", title: "Escape the rising water", goal: "Switch off the power, save clean water, help people and go up to the roof.",
    coverLabel: "Climb up", itemName: "Power switch ⚡", itemTip: "Power OFF — water is less dangerous now.", hazardEmoji: "🌊", warnEmoji: "💧",
    map: ["###EE#####", "#.......H#", "#.##.##..#", "#H...I...#", "#..##..#.#", "#........#", "#.......P#", "##########"] },
  war: { mode: "war", title: "Reach the safe shelter", goal: "When you see ⚠️, lie flat! Grab the emergency bag, help people and reach the shelter.",
    coverLabel: "Lie flat", itemName: "Emergency bag 🎒", itemTip: "Emergency bag ready — water, medicine and torch!", hazardEmoji: "💥", warnEmoji: "⚠️",
    map: ["##########", "#P.......#", "#.##.##..#", "#..H..I..#", "#.##.##..#", "#H......H#", "#..##....#", "#######EE#"] },
};

export type Pos = { x: number; y: number };
export const key = (p: Pos) => `${p.x},${p.y}`;

/** Damage a player takes from a hazard this tick. Rules: cover halves blast/debris; crawling halves smoke; item reduces mode danger. */
export function damage(mode: GameMode, kind: "hazard" | "blast", covered: boolean, onTable: boolean, hasItem: boolean): number {
  if (kind === "blast") {
    if (mode === "earthquake") return covered && onTable ? 0 : 40;
    return covered ? 10 : 50;
  }
  let d = 25;
  if (mode === "fire" && covered) d -= 10;
  if (hasItem && (mode === "fire" || mode === "flood")) d -= 10;
  if (mode === "flood" && covered) d = Math.max(0, d - 10);
  return d;
}

export const finalScore = (health: number, rescued: number, survived: boolean) => (survived ? 50 + health + rescued * 30 : rescued * 10);
