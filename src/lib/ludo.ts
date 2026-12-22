// Ludo Dost — 2-player quick Ludo (2 tokens each, ~10 minute match).
// Pure game logic, no UI/network, so rules are unit-testable.
// Progress per token: -1 = base, 0..50 = main loop, 51..55 = home column,
// 56 = finished. Player 0 (red) starts at loop index 0, player 1 (green)
// at loop index 26 (opposite side).

export type LudoPlayer = 0 | 1;

export interface LudoState {
  tokens: [number[], number[]];
  turn: LudoPlayer;
  dice: number | null;
  winner: LudoPlayer | null;
  lastEvent: "roll" | "move" | "capture" | "finish" | "win" | "pass" | null;
}

export const TOKENS_PER_PLAYER = 2;
export const FINISH = 56;
export const START_OFFSET: Record<LudoPlayer, number> = { 0: 0, 1: 26 };
/** Loop squares where a token cannot be captured (starts + stars). */
export const SAFE_LOOP = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

export function newLudoGame(): LudoState {
  return {
    tokens: [
      Array(TOKENS_PER_PLAYER).fill(-1),
      Array(TOKENS_PER_PLAYER).fill(-1),
    ],
    turn: 0,
    dice: null,
    winner: null,
    lastEvent: null,
  };
}

export function loopIndex(player: LudoPlayer, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_OFFSET[player] + progress) % 52;
}

/** Token indexes the current player may move with the rolled dice. */
export function legalMoves(state: LudoState): number[] {
  if (state.winner !== null || state.dice === null) return [];
  const dice = state.dice;
  return state.tokens[state.turn]
    .map((progress, i) => ({ progress, i }))
    .filter(({ progress }) => {
      if (progress === FINISH) return false;
      if (progress === -1) return dice === 6;
      return true; // overshoot finishes the token (quick-match friendly)
    })
    .map(({ i }) => i);
}

export function rollDice(state: LudoState, value: number): LudoState {
  if (state.winner !== null || state.dice !== null) return state;
  const dice = Math.min(6, Math.max(1, Math.floor(value)));
  const rolled: LudoState = { ...state, dice, lastEvent: "roll" };
  if (legalMoves(rolled).length === 0) {
    // No move possible: turn passes (a 6 always can move, so no extra turn).
    return { ...rolled, dice: null, turn: (1 - state.turn) as LudoPlayer, lastEvent: "pass" };
  }
  return rolled;
}

export function applyMove(state: LudoState, tokenIndex: number): LudoState {
  if (!legalMoves(state).includes(tokenIndex) || state.dice === null) return state;
  const player = state.turn;
  const opponent = (1 - player) as LudoPlayer;
  const tokens: [number[], number[]] = [
    [...state.tokens[0]],
    [...state.tokens[1]],
  ];
  const from = tokens[player][tokenIndex] ?? -1;
  const to = from === -1 ? 0 : Math.min(FINISH, from + state.dice);
  tokens[player][tokenIndex] = to;

  let captured = false;
  const landing = loopIndex(player, to);
  if (landing !== null && !SAFE_LOOP.has(landing)) {
    tokens[opponent] = tokens[opponent].map((progress) => {
      if (loopIndex(opponent, progress) === landing) {
        captured = true;
        return -1;
      }
      return progress;
    });
  }

  const finishedToken = to === FINISH;
  const winner = tokens[player].every((p) => p === FINISH) ? player : null;
  const extraTurn = state.dice === 6 || captured || finishedToken;
  return {
    tokens,
    turn: winner !== null || extraTurn ? player : opponent,
    dice: null,
    winner,
    lastEvent: winner !== null ? "win" : captured ? "capture" : finishedToken ? "finish" : "move",
  };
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
