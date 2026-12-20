import { photoWaitMessage, photoWaitSeconds } from "@/lib/photo-cooldown";

export type PhotoSlot =
  | { ok: true }
  | { ok: false; waitSeconds: number; message: string };

type UsageClient = {
  from: (table: "usage") => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        eq: (column: string, value: string) => {
          order: (column: string, options: { ascending: boolean }) => {
            limit: (count: number) => PromiseLike<{
              data: Array<{ created_at: string }> | null;
              error: { message: string } | null;
            }>;
          };
        };
      };
    };
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>;
  };
};

/**
 * Server-side 45-second photo cooldown, stored in the existing usage table
 * (usd 0, so Genesis budgets are untouched; no new table/migration needed).
 * `kind` separates the chat photo start from the server-image fallback so a
 * fallback for the same photo is not blocked by its own start. On a database
 * error the photo is allowed (free feature; never break photos over the
 * cooldown bookkeeping) and the error is logged.
 */
export async function claimPhotoSlot(
  userId: string,
  kind: "free_photo" | "free_photo_server" | "project_image",
  nowMs: number = Date.now(),
  client?: UsageClient,
): Promise<PhotoSlot> {
  try {
    const db = client ?? ((await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as UsageClient);
    const { data, error } = await db
      .from("usage")
      .select("created_at")
      .eq("user_id", userId)
      .eq("tool", kind)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw new Error(error.message);
    const last = data?.[0]?.created_at ? Date.parse(data[0].created_at) : null;
    const waitSeconds = photoWaitSeconds(last, nowMs);
    if (waitSeconds > 0) return { ok: false, waitSeconds, message: photoWaitMessage(waitSeconds) };
    const inserted = await db.from("usage").insert({
      user_id: userId,
      tool: kind,
      usd: 0,
      cost_kind: "free",
      status: "completed",
    });
    if (inserted.error) throw new Error(inserted.error.message);
    return { ok: true };
  } catch (e) {
    console.error("[photo-cooldown] claim failed, allowing photo", e);
    return { ok: true };
  }
}
