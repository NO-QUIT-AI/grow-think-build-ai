// @ts-nocheck -- Bun test runner.
import { expect, test } from "bun:test";
import { authorizeCallAccess, formatCallDuration, isBusyWithOtherCall, isCallSignal, parseCloudflareTurn } from "./webrtc-call";

const invite = { room_id: "room-1", status: "accepted", from_user: "caller", to_user: "recipient", call_type: "video" };
test("accepted participants may get ICE servers, outsiders may not", () => {
  expect(authorizeCallAccess(invite, "caller", "room-1")).toBe("video");
  expect(() => authorizeCallAccess(invite, "outsider", "room-1")).toThrow();
  expect(() => authorizeCallAccess({ ...invite, status: "ringing" }, "caller", "room-1")).toThrow();
});
test("only peer signals are accepted", () => {
  expect(isCallSignal({ kind: "offer", from: "peer", sdp: "v=0" }, "peer")).toBe(true);
  expect(isCallSignal({ kind: "offer", from: "stranger", sdp: "v=0" }, "peer")).toBe(false);
  expect(isCallSignal({ kind: "offer", from: "peer", sdp: "" }, "peer")).toBe(false);
  expect(isCallSignal(null, "peer")).toBe(false);
});
test("cloudflare TURN response parses turn urls only", () => {
  const servers = parseCloudflareTurn({ iceServers: { urls: ["stun:stun.cloudflare.com:3478", "turn:turn.cloudflare.com:3478?transport=udp"], username: "u", credential: "c" } });
  expect(servers).toEqual([{ urls: ["turn:turn.cloudflare.com:3478?transport=udp"], username: "u", credential: "c" }]);
  expect(parseCloudflareTurn(null)).toEqual([]);
  expect(parseCloudflareTurn({})).toEqual([]);
  // Current Cloudflare generate-ice-servers shape: iceServers is an array
  // (STUN entry first, TURN entry with username/credential second).
  const arrayForm = parseCloudflareTurn({
    iceServers: [
      { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:443"] },
      {
        urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:443?transport=tcp"],
        username: "u2",
        credential: "c2",
      },
    ],
  });
  expect(arrayForm).toEqual([
    {
      urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:443?transport=tcp"],
      username: "u2",
      credential: "c2",
    },
  ]);
});
test("busy ignores own invite and stale rings", () => {
  const now = 1_000_000;
  const fresh = new Date(now - 1000).toISOString();
  const stale = new Date(now - 60_000).toISOString();
  expect(isBusyWithOtherCall([{ id: "me", status: "ringing", created_at: fresh }], "me", 30_000, now)).toBe(false);
  expect(isBusyWithOtherCall([{ id: "other", status: "accepted", created_at: stale }], "me", 30_000, now)).toBe(true);
  expect(isBusyWithOtherCall([{ id: "other", status: "ringing", created_at: stale }], "me", 30_000, now)).toBe(false);
});
test("duration formats mm:ss", () => {
  expect(formatCallDuration(0)).toBe("00:00");
  expect(formatCallDuration(125)).toBe("02:05");
});
