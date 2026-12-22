// Ludo Dost — 4 colours x 4 tokens each (gold, ruby, emerald, sapphire).
// Pure game logic, no UI/network, so rules are unit-testable.
// Progress per token: -1 = base, 0..50 = main loop, 51..55 = home column,
// 56 = finished. Starts are a quarter board apart, clockwise:
// player 0 gold (top-left) loop 0, player 1 ruby (top-right) loop 13,
// player 2 emerald (bottom-right) loop 26, player 3 sapphire (bottom-left)
// loop 39. Levels exist ONLY in solo play (vs computer); friend invite
// rooms have no levels.

export type LudoPlayer = 0 | 1 | 2 | 3;
export const LUDO_PLAYERS: LudoPlayer[] = [0, 1, 2, 3];

export interface LudoState {
  tokens: number[][];
  turn: LudoPlayer;
  dice: number | null;
  winner: LudoPlayer | null;
  lastEvent: "roll" | "move" | "capture" | "finish" | "win" | "pass" | null;
}

export const TOKENS_PER_PLAYER = 4;
export const FINISH = 56;
export const START_OFFSET: Record<LudoPlayer, number> = { 0: 0, 1: 13, 2: 26, 3: 39 };
/** Loop squares where a token cannot be captured (starts + stars). */
export const SAFE_LOOP = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

export function newLudoGame(): LudoState {
  return {
    tokens: LUDO_PLAYERS.map(() => Array(TOKENS_PER_PLAYER).fill(-1)),
    turn: 0,
    dice: null,
    winner: null,
    lastEvent: null,
  };
}

/** Shape guard for states arriving over the room channel. */
export function isLudoState(value: unknown): value is LudoState {
  if (!value || typeof value !== "object") return false;
  const s = value as LudoState;
  return (
    Array.isArray(s.tokens) &&
    s.tokens.length === 4 &&
    s.tokens.every(
      (row) =>
        Array.isArray(row) &&
        row.length === TOKENS_PER_PLAYER &&
        row.every((n) => Number.isInteger(n) && n >= -1 && n <= FINISH),
    ) &&
    LUDO_PLAYERS.includes(s.turn) &&
    (s.dice === null || (Number.isInteger(s.dice) && s.dice >= 1 && s.dice <= 6)) &&
    (s.winner === null || LUDO_PLAYERS.includes(s.winner))
  );
}

export function loopIndex(player: LudoPlayer, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_OFFSET[player] + progress) % 52;
}

/** Token indexes the current player may move with the rolled dice. */
export function legalMoves(state: LudoState): number[] {
  if (state.winner !== null || state.dice === null) return [];
  const dice = state.dice;
  return (state.tokens[state.turn] ?? [])
    .map((progress, i) => ({ progress, i }))
    .filter(({ progress }) => {
      if (progress === FINISH) return false;
      if (progress === -1) return dice === 6;
      return true; // overshoot finishes the token (friendly match)
    })
    .map(({ i }) => i);
}

export function rollDice(state: LudoState, value: number): LudoState {
  if (state.winner !== null || state.dice !== null) return state;
  const dice = Math.min(6, Math.max(1, Math.floor(value)));
  const rolled: LudoState = { ...state, dice, lastEvent: "roll" };
  if (legalMoves(rolled).length === 0) {
    // No move possible: turn passes to the next colour clockwise.
    return {
      ...rolled,
      dice: null,
      turn: ((state.turn + 1) % 4) as LudoPlayer,
      lastEvent: "pass",
    };
  }
  return rolled;
}

export function applyMove(state: LudoState, tokenIndex: number): LudoState {
  if (!legalMoves(state).includes(tokenIndex) || state.dice === null) return state;
  const player = state.turn;
  const tokens = state.tokens.map((row) => [...row]);
  const from = tokens[player]?.[tokenIndex] ?? -1;
  const to = from === -1 ? 0 : Math.min(FINISH, from + state.dice);
  tokens[player]![tokenIndex] = to;

  let captured = false;
  const landing = loopIndex(player, to);
  if (landing !== null && !SAFE_LOOP.has(landing)) {
    for (const other of LUDO_PLAYERS) {
      if (other === player) continue;
      tokens[other] = (tokens[other] ?? []).map((progress) => {
        if (loopIndex(other, progress) === landing) {
          captured = true;
          return -1;
        }
        return progress;
      });
    }
  }

  const finishedToken = to === FINISH;
  const winner = (tokens[player] ?? []).every((p) => p === FINISH) ? player : null;
  const extraTurn = state.dice === 6 || captured || finishedToken;
  return {
    tokens,
    turn: winner !== null || extraTurn ? player : (((player + 1) % 4) as LudoPlayer),
    dice: null,
    winner,
    lastEvent: winner !== null ? "win" : captured ? "capture" : finishedToken ? "finish" : "move",
  };
}

// ---- Solo levels (computer opponents only — never in friend rooms) ----

export const MAX_LEVEL = 10;

/** Computer skill 0..1 for a solo level: higher levels play smarter. */
export function levelSkill(level: number): number {
  const clamped = Math.min(MAX_LEVEL, Math.max(1, Math.floor(level) || 1));
  return 0.15 + ((clamped - 1) / (MAX_LEVEL - 1)) * 0.8;
}

/** Highest unlocked level after winning `wonLevel` (never goes backwards). */
export function unlockedAfterWin(unlocked: number, wonLevel: number): number {
  return Math.min(MAX_LEVEL, Math.max(unlocked, wonLevel + 1));
}

function moveScore(state: LudoState, tokenIndex: number): number {
  const player = state.turn;
  const from = state.tokens[player]?.[tokenIndex] ?? -1;
  const dice = state.dice ?? 0;
  const to = from === -1 ? 0 : Math.min(FINISH, from + dice);
  let score = to; // prefer advancing the furthest token
  if (from === -1) score += 30; // bring a token out
  if (to === FINISH) score += 60; // bring a token home
  const landing = loopIndex(player, to);
  if (landing !== null) {
    if (SAFE_LOOP.has(landing)) score += 18;
    for (const other of LUDO_PLAYERS) {
      if (other === player) continue;
      for (const progress of state.tokens[other] ?? []) {
        if (loopIndex(other, progress) === landing && !SAFE_LOOP.has(landing)) score += 80;
      }
    }
  }
  return score;
}

/**
 * Computer move choice for solo levels (and the two computer colours that
 * fill a friend room). Low levels often pick randomly; high levels almost
 * always pick the best-scoring move (capture / home / out / safe).
 */
export function chooseAiMove(
  state: LudoState,
  level: number,
  random: () => number = Math.random,
): number | null {
  const moves = legalMoves(state);
  if (moves.length === 0) return null;
  if (random() > levelSkill(level)) {
    return moves[Math.floor(random() * moves.length)] ?? moves[0]!;
  }
  return moves.reduce((best, move) =>
    moveScore(state, move) > moveScore(state, best) ? move : best,
  );
}

// ---- Diamonds (game test points only — no monetary value, no coin promise) ----

export const DIAMOND_WIN_REWARD = 10;
export const DIAMOND_DAILY_EARN_CAP = 30;
export const DIAMOND_DAILY_SEND_CAP = 20;

export interface DiamondLedger {
  balance: number;
  /** yyyy-mm-dd the counters below belong to */
  day: string;
  earnedToday: number;
  sentToday: number;
}

export function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function freshLedger(day = todayKey()): DiamondLedger {
  return { balance: 0, day, earnedToday: 0, sentToday: 0 };
}

function rolledDay(ledger: DiamondLedger, day: string): DiamondLedger {
  return ledger.day === day ? ledger : { ...ledger, day, earnedToday: 0, sentToday: 0 };
}

/** Award win diamonds, respecting the daily earn cap. Returns amount granted. */
export function awardWinDiamonds(
  ledger: DiamondLedger,
  day = todayKey(),
): { ledger: DiamondLedger; granted: number } {
  const base = rolledDay(ledger, day);
  const granted = Math.max(
    0,
    Math.min(DIAMOND_WIN_REWARD, DIAMOND_DAILY_EARN_CAP - base.earnedToday),
  );
  return {
    ledger: { ...base, balance: base.balance + granted, earnedToday: base.earnedToday + granted },
    granted,
  };
}

export function canSendDiamonds(
  ledger: DiamondLedger,
  amount: number,
  day = todayKey(),
): boolean {
  const base = rolledDay(ledger, day);
  return (
    Number.isInteger(amount) &&
    amount > 0 &&
    amount <= base.balance &&
    base.sentToday + amount <= DIAMOND_DAILY_SEND_CAP
  );
}

export function sendDiamonds(
  ledger: DiamondLedger,
  amount: number,
  day = todayKey(),
): DiamondLedger | null {
  if (!canSendDiamonds(ledger, amount, day)) return null;
  const base = rolledDay(ledger, day);
  return { ...base, balance: base.balance - amount, sentToday: base.sentToday + amount };
}

export function receiveDiamonds(ledger: DiamondLedger, amount: number): DiamondLedger {
  if (!Number.isInteger(amount) || amount <= 0 || amount > DIAMOND_DAILY_SEND_CAP) return ledger;
  return { ...ledger, balance: ledger.balance + amount };
}

export function makeRoomCode(random: () => number = Math.random): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(random() * chars.length)];
  return code;
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}
