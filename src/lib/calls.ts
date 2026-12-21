import { supabase } from "@/integrations/supabase/client";
import { CALL_RING_TIMEOUT_MS, expectedCallStatus } from "./call-rules";
import { isBusyWithOtherCall } from "./webrtc-call";
import { dispatchCallPush } from "./call-push.functions";
import { fetchBlockedByMe } from "./blocks";
import { makeGroupRoomId, validGroupInvitees } from "./group-call";
export { isGroupRoom, GROUP_CALL_MAX_PEOPLE } from "./group-call";
export { CALL_RING_TIMEOUT_MS, isFreshRingingCall } from "./call-rules";

export type CallType = "audio" | "video";
export type CallStatus = "ringing" | "accepted" | "rejected" | "ended" | "missed";

export interface CallInvite {
  id: string;
  from_user: string;
  to_user: string;
  room_id: string;
  call_type: CallType;
  status: CallStatus;
  created_at: string;
}

// Prefix used for call history entries inside dm_messages (no schema change).
export const CALL_SYSTEM_PREFIX = "__call__:";

export function makeRoomId(fromUser: string, toUser: string): string {
  return `NOQUIT-PRIVATE-${crypto.randomUUID()}`;
}

export async function hasActiveCall(userId: string, excludeInviteId = ""): Promise<boolean> {
  const { data, error } = await supabase
    .from("call_invites")
    .select("id, status, created_at")
    .or(`from_user.eq.${userId},to_user.eq.${userId}`)
    .in("status", ["ringing", "accepted"]);
  if (error) throw error;
  return isBusyWithOtherCall(data ?? [], excludeInviteId, CALL_RING_TIMEOUT_MS);
}

export async function createCallInvite(
  fromUser: string,
  toUser: string,
  callType: CallType,
): Promise<CallInvite | null> {
  if (await fetchBlockedByMe(fromUser, toUser).catch(() => false)) return null;
  const { data, error } = await supabase
    .from("call_invites")
    .insert({
      from_user: fromUser,
      to_user: toUser,
      room_id: makeRoomId(fromUser, toUser),
      call_type: callType,
      status: "ringing",
    })
    .select()
    .single();
  if (error) return null;
  try { await dispatchCallPush({ data: { inviteId: data.id } }); }
  catch (pushError) { console.error("Incoming call notification:", pushError); }
  return data as CallInvite;
}

// Group call: one invite per friend (max 3), all sharing one group room.
// Existing DB validation still enforces friendship/block per invite, so a
// non-friend or blocked invitee simply fails to insert and is skipped.
export async function createGroupCallInvites(
  hostId: string,
  inviteeIds: string[],
  callType: CallType,
): Promise<{ roomId: string; invites: CallInvite[] }> {
  const roomId = makeGroupRoomId();
  const invites: CallInvite[] = [];
  for (const toUser of validGroupInvitees(hostId, inviteeIds)) {
    if (await fetchBlockedByMe(hostId, toUser).catch(() => false)) continue;
    const { data, error } = await supabase
      .from("call_invites")
      .insert({ from_user: hostId, to_user: toUser, room_id: roomId, call_type: callType, status: "ringing" })
      .select()
      .single();
    if (error || !data) continue;
    invites.push(data as CallInvite);
    try { await dispatchCallPush({ data: { inviteId: data.id } }); }
    catch (pushError) { console.error("Incoming call notification:", pushError); }
  }
  return { roomId, invites };
}

// Invites in this room visible to me (RLS: only rows I sent or received).
export async function fetchRoomInvites(roomId: string): Promise<CallInvite[]> {
  const { data, error } = await supabase.from("call_invites").select("*").eq("room_id", roomId);
  if (error) throw error;
  return (data ?? []) as CallInvite[];
}

export async function updateCallStatus(id: string, status: CallStatus): Promise<boolean> {
  const { data, error } = await supabase.from("call_invites").update({ status }).eq("id", id)
    .eq("status", expectedCallStatus(status)).select("id");
  if (error) throw error;
  if (data?.length) void dispatchCallPush({ data: { inviteId: id } }).catch(() => {});
  return (data?.length ?? 0) > 0;
}

export async function fetchCallInvite(id: string): Promise<CallInvite | null> {
  const { data, error } = await supabase.from("call_invites").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as CallInvite | null;
}

export async function findConversationId(a: string, b: string): Promise<string | null> {
  const { data } = await supabase
    .from("dm_conversations")
    .select("id")
    .or(
      `and(user1_id.eq.${a},user2_id.eq.${b}),and(user1_id.eq.${b},user2_id.eq.${a})`,
    )
    .limit(1);
  return (data?.[0]?.id as string | undefined) ?? null;
}

// Call history lands in dm_messages as a prefixed system message — the
// private chat table structure stays untouched.
export async function sendCallSystemMessage(
  a: string,
  b: string,
  senderId: string,
  kind: string,
): Promise<void> {
  const conversationId = await findConversationId(a, b);
  if (!conversationId) return;
  await supabase.from("dm_messages").insert({
    conversation_id: conversationId,
    sender_id: senderId,
    text: `${CALL_SYSTEM_PREFIX}${kind}`,
  });
  await supabase
    .from("dm_conversations")
    .update({ last_message: "📞 Call", updated_at: new Date().toISOString() })
    .eq("id", conversationId);
}

// Looping ringtone built with WebAudio — no audio file needed.
export function startRingtone(): () => void {
  const Ctx =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  const gain = ctx.createGain();
  gain.gain.value = 0.06;
  gain.connect(ctx.destination);
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = 880;
  osc.connect(gain);
  osc.start();
  let on = true;
  const interval = window.setInterval(() => {
    on = !on;
    gain.gain.setTargetAtTime(on ? 0.06 : 0.0001, ctx.currentTime, 0.02);
  }, 600);
  return () => {
    window.clearInterval(interval);
    try {
      osc.stop();
    } catch {
      /* already stopped */
    }
    void ctx.close();
  };
}
