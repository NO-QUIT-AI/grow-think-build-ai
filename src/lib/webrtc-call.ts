// Free 1:1 WebRTC calling: media goes phone-to-phone, signaling rides the
// existing Supabase Realtime channel for the accepted call_invite.
// STUN is free; TURN (Cloudflare, optional env) only relays when a direct
// connection fails. No per-minute vendor.

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export const FREE_STUN_SERVERS: IceServerConfig[] = [
  { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] },
];

export type CallSignal =
  | { kind: "ready"; from: string }
  | { kind: "offer"; from: string; sdp: string }
  | { kind: "answer"; from: string; sdp: string }
  | { kind: "ice"; from: string; candidate: RTCIceCandidateInit }
  | { kind: "bye"; from: string };

export function isCallSignal(value: unknown, peerId: string): value is CallSignal {
  if (!value || typeof value !== "object") return false;
  const signal = value as Record<string, unknown>;
  if (signal["from"] !== peerId) return false;
  switch (signal["kind"]) {
    case "ready":
    case "bye":
      return true;
    case "offer":
    case "answer":
      return typeof signal["sdp"] === "string" && signal["sdp"].length > 0 && signal["sdp"].length < 100_000;
    case "ice":
      return !!signal["candidate"] && typeof signal["candidate"] === "object";
    default:
      return false;
  }
}

// Cloudflare TURN credential response: { iceServers: { urls, username, credential } }
export function parseCloudflareTurn(payload: unknown): IceServerConfig[] {
  if (!payload || typeof payload !== "object") return [];
  const ice = (payload as Record<string, unknown>)["iceServers"];
  const list = Array.isArray(ice) ? ice : ice ? [ice] : [];
  const servers: IceServerConfig[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const urls = row["urls"];
    const validUrls = typeof urls === "string" ? [urls] : Array.isArray(urls) ? urls.filter((u): u is string => typeof u === "string") : [];
    const turnUrls = validUrls.filter((u) => u.startsWith("turn:") || u.startsWith("turns:"));
    if (!turnUrls.length) continue;
    servers.push({
      urls: turnUrls,
      ...(typeof row["username"] === "string" ? { username: row["username"] } : {}),
      ...(typeof row["credential"] === "string" ? { credential: row["credential"] } : {}),
    });
  }
  return servers;
}

export function authorizeCallAccess(
  invite: { room_id: string; status: string; from_user: string; to_user: string; call_type: string } | null,
  userId: string,
  roomId: string,
): "audio" | "video" {
  if (
    !invite ||
    invite.status !== "accepted" ||
    invite.room_id !== roomId ||
    (invite.from_user !== userId && invite.to_user !== userId)
  ) {
    throw new Error("Call ab active nahi hai ya aap is call ka hissa nahi hain.");
  }
  return invite.call_type === "video" ? "video" : "audio";
}

// Busy = another fresh ringing/accepted invite exists besides this one.
export function isBusyWithOtherCall(
  rows: Array<{ id: string; status: string; created_at: string }>,
  inviteId: string,
  ringTimeoutMs: number,
  now = Date.now(),
): boolean {
  return rows.some(
    (row) =>
      row.id !== inviteId &&
      (row.status === "accepted" ||
        (row.status === "ringing" && now - Date.parse(row.created_at) < ringTimeoutMs)),
  );
}

export function formatCallDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}
