import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { authorizeCallAccess, FREE_STUN_SERVERS, parseCloudflareTurn, type IceServerConfig } from "./webrtc-call";
import { authorizeGroupAccess } from "./group-call";
import { CALL_RING_TIMEOUT_MS } from "./call-rules";

async function iceServersWithTurn(): Promise<IceServerConfig[]> {
  const iceServers: IceServerConfig[] = [...FREE_STUN_SERVERS];
  const keyId = process.env["CLOUDFLARE_TURN_KEY_ID"];
  const apiToken = process.env["CLOUDFLARE_TURN_API_TOKEN"];
  if (keyId && apiToken) {
    try {
      const response = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ ttl: 3600 }),
        },
      );
      if (response.ok) iceServers.push(...parseCloudflareTurn(await response.json()));
    } catch {
      // TURN is a fallback only; STUN/direct still applies.
    }
  }
  return iceServers;
}

// Returns ICE servers for an accepted call. STUN is always free. When
// CLOUDFLARE_TURN_KEY_ID + CLOUDFLARE_TURN_API_TOKEN are configured, short-lived
// TURN credentials are minted server-side (keys never reach the browser);
// without them calls still work direct/STUN-only.
export const getCallIceServers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ inviteId: z.string().uuid(), roomId: z.string().min(1).max(128).regex(/^[\w-]+$/) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: invite, error } = await context.supabase
      .from("call_invites")
      .select("room_id,status,from_user,to_user,call_type")
      .eq("id", data.inviteId)
      .maybeSingle();
    if (error) throw new Error("Call invitation check nahi hui. Dobara try karo.");
    const callType = authorizeCallAccess(invite, context.userId, data.roomId);
    return { iceServers: await iceServersWithTurn(), callType, userId: context.userId };
  });

// Group room ICE: host may enter while invites still ring; a guest only
// after accepting. RLS limits the invite rows to this user's own.
export const getGroupCallIceServers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ roomId: z.string().min(1).max(128).regex(/^[\w-]+$/) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: invites, error } = await context.supabase
      .from("call_invites")
      .select("room_id,status,from_user,to_user,call_type,created_at")
      .eq("room_id", data.roomId);
    if (error) throw new Error("Group call check nahi hui. Dobara try karo.");
    const callType = authorizeGroupAccess(invites ?? [], context.userId, data.roomId, CALL_RING_TIMEOUT_MS);
    return { iceServers: await iceServersWithTurn(), callType, userId: context.userId };
  });
