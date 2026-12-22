// @ts-nocheck -- Bun test runner.
import { describe, expect, it } from "bun:test";
import {
  applyMove,
  awardWinDiamonds,
  chooseAiMove,
  canSendDiamonds,
  freshLedger,
  isLudoState,
  isValidRoomCode,
  legalMoves,
  levelSkill,
  loopIndex,
  makeRoomCode,
  newLudoGame,
  receiveDiamonds,
  rollDice,
  sendDiamonds,
  TOKENS_PER_PLAYER,
  unlockedAfterWin,
  type LudoState,
} from "./ludo";

const state = (partial: Partial<LudoState>): LudoState => ({ ...newLudoGame(), ...partial });

describe("ludo rules", () => {
  it("needs a 6 to leave base, and a 6 gives an extra turn", () => {
    const noSix = rollDice(newLudoGame(), 3);
    expect(noSix.turn).toBe(1); // no legal move, turn passed
    expect(noSix.lastEvent).toBe("pass");
    const six = rollDice(newLudoGame(), 6);
    expect(legalMoves(six)).toEqual([0, 1, 2, 3]); // 4 tokens each
    const moved = applyMove(six, 0);
    expect(moved.tokens[0][0]).toBe(0);
    expect(moved.turn).toBe(0);
  });

  it("captures opponent on a normal square but not on a safe square", () => {
    // Gold at progress 10 rolls 2 -> loop 12; emerald progress with loop 12 is (12-26+52)=38
    const capture = applyMove(
      state({ tokens: [[10, -1, -1, -1], [-1, -1, -1, -1], [38, -1, -1, -1], [-1, -1, -1, -1]], turn: 0, dice: 2 }),
      0,
    );
    expect(capture.tokens[2][0]).toBe(-1);
    expect(capture.lastEvent).toBe("capture");
    expect(capture.turn).toBe(0); // capture = extra turn
    // Safe loop 8: gold 6+2=8, emerald loop 8 => progress 34
    const safe = applyMove(
      state({ tokens: [[6, -1, -1, -1], [-1, -1, -1, -1], [34, -1, -1, -1], [-1, -1, -1, -1]], turn: 0, dice: 2 }),
      0,
    );
    expect(safe.tokens[2][0]).toBe(34);
    expect(safe.turn).toBe(1);
  });

  it("home column and finish: all 4 tokens home wins", () => {
    expect(loopIndex(0, 51)).toBeNull();
    expect(loopIndex(1, 0)).toBe(13);
    expect(loopIndex(2, 0)).toBe(26);
    expect(loopIndex(3, 0)).toBe(39);
    const near = state({
      tokens: [[56, 56, 56, 53], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]],
      turn: 0, dice: 3,
    });
    const won = applyMove(near, 3);
    expect(won.tokens[0][3]).toBe(56);
    expect(won.winner).toBe(0);
    expect(legalMoves(won)).toEqual([]);
  });

  it("turn rotates through all 4 colours and state shape is guarded", () => {
    expect(TOKENS_PER_PLAYER).toBe(4);
    expect(newLudoGame().tokens).toHaveLength(4);
    expect(isLudoState(newLudoGame())).toBe(true);
    expect(isLudoState({ ...newLudoGame(), tokens: [[-1, -1], [-1, -1]] })).toBe(false);
    const passed = rollDice(state({ turn: 3 }), 2); // no token out, no 6
    expect(passed.turn).toBe(0);
    expect(passed.lastEvent).toBe("pass");
  });

  it("illegal moves are ignored", () => {
    const s = state({ tokens: [[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]], turn: 0, dice: 4 });
    expect(applyMove(s, 0)).toBe(s);
  });
});

describe("solo levels (computer only)", () => {
  it("higher levels are smarter and winning unlocks the next level", () => {
    expect(levelSkill(10)).toBeGreaterThan(levelSkill(1));
    expect(unlockedAfterWin(1, 1)).toBe(2);
    expect(unlockedAfterWin(5, 2)).toBe(5); // never backwards
    expect(unlockedAfterWin(10, 10)).toBe(10);
  });

  it("computer at high level takes the capture", () => {
    // Ruby (player 1) token0 progress 10 rolls 2 -> loop 25; gold loop 25 = progress 25
    const s = state({
      tokens: [[25, -1, -1, -1], [10, 20, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]],
      turn: 1, dice: 2,
    });
    expect(chooseAiMove(s, 10, () => 0)).toBe(0);
    expect(chooseAiMove(state({ turn: 1, dice: 3 }), 10, () => 0)).toBeNull();
  });
});

describe("diamonds (test points)", () => {
  it("win reward respects daily earn cap and day rollover", () => {
    let ledger = freshLedger("2026-12-22");
    for (let i = 0; i < 4; i++) ledger = awardWinDiamonds(ledger, "2026-12-22").ledger;
    expect(ledger.balance).toBe(30); // capped, 4th win grants 0
    const nextDay = awardWinDiamonds(ledger, "2026-12-23");
    expect(nextDay.granted).toBe(10);
    expect(nextDay.ledger.balance).toBe(40);
  });

  it("send respects balance and daily send cap; receive validates amount", () => {
    const ledger = { ...freshLedger("2026-12-22"), balance: 25 };
    expect(canSendDiamonds(ledger, 20, "2026-12-22")).toBe(true);
    const after = sendDiamonds(ledger, 20, "2026-12-22")!;
    expect(after.balance).toBe(5);
    expect(canSendDiamonds(after, 1, "2026-12-22")).toBe(false); // send cap hit
    expect(sendDiamonds(ledger, 99, "2026-12-22")).toBeNull();
    expect(receiveDiamonds(ledger, 5).balance).toBe(30);
    expect(receiveDiamonds(ledger, 999).balance).toBe(25);
  });

  it("room codes are 6 chars and valid", () => {
    const code = makeRoomCode(() => 0.5);
    expect(code).toHaveLength(6);
    expect(isValidRoomCode(code)).toBe(true);
    expect(isValidRoomCode("abc")).toBe(false);
  });
});
