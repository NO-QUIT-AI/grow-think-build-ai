// Free mesh group call (max 4): every pair gets its own RTCPeerConnection,
// signaling rides Supabase Realtime broadcast on the unguessable group room id.
// No per-minute vendor, no extra table: the host creates one call_invite per
// friend, all sharing one NOQUIT-GROUP- room_id. Friendship and block rules
// are enforced by the existing call_invites database validation.

export const GROUP_CALL_MAX_PEOPLE = 4;
export const GROUP_ROOM_PREFIX = "NOQUIT-GROUP-";

export function isGroupRoom(roomId: string): boolean {
  return roomId.startsWith(GROUP_ROOM_PREFIX);
}

export function makeGroupRoomId(): string {
  return `${GROUP_ROOM_PREFIX}${crypto.randomUUID()}`;
}

// Host invites at most 3 friends (4 people total), no duplicates, never self.
export function validGroupInvitees(hostId: string, inviteeIds: string[]): string[] {
  const unique = [...new Set(inviteeIds)].filter((id) => id && id !== hostId);
  return unique.slice(0, GROUP_CALL_MAX_PEOPLE - 1);
}

// Deterministic offerer per pair avoids offer glare: the lower id offers.
export function shouldOffer(myId: string, peerId: string): boolean {
  return myId < peerId;
}

// A room never grows past the cap, even if a stray signal arrives.
export function canAcceptPeer(currentPeerIds: string[], peerId: string, myId: string): boolean {
  if (peerId === myId) return false;
  if (currentPeerIds.includes(peerId)) return true;
  return currentPeerIds.length < GROUP_CALL_MAX_PEOPLE - 1;
}

export type GroupSignal =
  | { kind: "ready"; from: string }
  | { kind: "offer"; from: string; to: string; sdp: string }
  | { kind: "answer"; from: string; to: string; sdp: string }
  | { kind: "ice"; from: string; to: string; candidate: RTCIceCandidateInit }
  | { kind: "bye"; from: string };

export function isGroupSignal(value: unknown, myId: string): value is GroupSignal {
  if (!value || typeof value !== "object") return false;
  const signal = value as Record<string, unknown>;
  const from = signal["from"];
  if (typeof from !== "string" || !from || from === myId) return false;
  switch (signal["kind"]) {
    case "ready":
    case "bye":
      return true;
    case "offer":
    case "answer":
      return (
        signal["to"] === myId &&
        typeof signal["sdp"] === "string" &&
        signal["sdp"].length > 0 &&
        signal["sdp"].length < 100_000
      );
    case "ice":
      return signal["to"] === myId && !!signal["candidate"] && typeof signal["candidate"] === "object";
    default:
      return false;
  }
}

// Who may open media / get ICE servers for a group room, from the invites
// visible to this user (RLS shows only own rows):
// - host: at least one own invite in the room, fresh ringing or accepted
// - guest: own invite accepted
export function authorizeGroupAccess(
  invites: Array<{
    room_id: string;
    status: string;
    from_user: string;
    to_user: string;
    call_type: string;
    created_at: string;
  }>,
  userId: string,
  roomId: string,
  ringTimeoutMs: number,
  now = Date.now(),
): "audio" | "video" {
  if (!isGroupRoom(roomId)) throw new Error("Group call room nahi hai.");
  const mine = invites.filter(
    (invite) => invite.room_id === roomId && (invite.from_user === userId || invite.to_user === userId),
  );
  const allowed = mine.some((invite) =>
    invite.from_user === userId
      ? invite.status === "accepted" ||
        (invite.status === "ringing" && now - Date.parse(invite.created_at) < ringTimeoutMs)
      : invite.status === "accepted",
  );
  if (!allowed) throw new Error("Group call ab active nahi hai ya aap is ka hissa nahi hain.");
  return mine[0]?.call_type === "video" ? "video" : "audio";
}
