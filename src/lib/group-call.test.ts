// @ts-nocheck -- Bun test runner.
import { expect, test } from "bun:test";
import {
  authorizeGroupAccess,
  canAcceptPeer,
  isGroupRoom,
  isGroupSignal,
  shouldOffer,
  validGroupInvitees,
} from "./group-call";

const now = 1_000_000;
const fresh = new Date(now - 1000).toISOString();
const stale = new Date(now - 60_000).toISOString();
const room = "NOQUIT-GROUP-abc";
const invite = (over) => ({
  room_id: room, status: "ringing", from_user: "host", to_user: "guest",
  call_type: "video", created_at: fresh, ...over,
});

test("group room prefix and invitee cap", () => {
  expect(isGroupRoom(room)).toBe(true);
  expect(isGroupRoom("NOQUIT-PRIVATE-abc")).toBe(false);
  expect(validGroupInvitees("host", ["a", "b", "c", "d", "a", "host"])).toEqual(["a", "b", "c"]);
});

test("offerer is deterministic and room caps at 4 people", () => {
  expect(shouldOffer("a", "b")).toBe(true);
  expect(shouldOffer("b", "a")).toBe(false);
  expect(canAcceptPeer(["x", "y"], "z", "me")).toBe(true);
  expect(canAcceptPeer(["x", "y", "z"], "w", "me")).toBe(false);
  expect(canAcceptPeer(["x"], "x", "me")).toBe(true);
  expect(canAcceptPeer([], "me", "me")).toBe(false);
});

test("signals must be addressed to me and not from me", () => {
  expect(isGroupSignal({ kind: "ready", from: "peer" }, "me")).toBe(true);
  expect(isGroupSignal({ kind: "offer", from: "peer", to: "me", sdp: "v=0" }, "me")).toBe(true);
  expect(isGroupSignal({ kind: "offer", from: "peer", to: "other", sdp: "v=0" }, "me")).toBe(false);
  expect(isGroupSignal({ kind: "offer", from: "me", to: "me", sdp: "v=0" }, "me")).toBe(false);
  expect(isGroupSignal({ kind: "ice", from: "peer", to: "me", candidate: {} }, "me")).toBe(true);
  expect(isGroupSignal(null, "me")).toBe(false);
});

test("host may enter while ringing, guest only after accepting", () => {
  expect(authorizeGroupAccess([invite({})], "host", room, 30_000, now)).toBe("video");
  expect(() => authorizeGroupAccess([invite({})], "guest", room, 30_000, now)).toThrow();
  expect(authorizeGroupAccess([invite({ status: "accepted" })], "guest", room, 30_000, now)).toBe("video");
  expect(() => authorizeGroupAccess([invite({ created_at: stale })], "host", room, 30_000, now)).toThrow();
  expect(() => authorizeGroupAccess([invite({ status: "accepted" })], "outsider", room, 30_000, now)).toThrow();
  expect(() => authorizeGroupAccess([invite({ status: "accepted" })], "guest", "NOQUIT-PRIVATE-x", 30_000, now)).toThrow();
});
