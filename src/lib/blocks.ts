import { supabase } from "@/integrations/supabase/client";

// Block / report safety. The real enforcement is in the database
// (supabase/migrations/*_block_report.sql): restrictive RLS policies stop
// messages, calls, friend requests, follows and notifications in BOTH
// directions once either side blocks. This client code is only the UI path
// plus early, friendly guards. A blocked user is never told who blocked
// them: user_blocks rows are readable only by the blocker.

export const REPORT_REASONS = [
  "harassment",
  "spam",
  "sexual",
  "threats",
  "fake",
  "other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportContext = "chat" | "call" | "profile";

export const REPORT_DETAILS_MAX = 1000;

export function isReportReason(value: string): value is ReportReason {
  return (REPORT_REASONS as readonly string[]).includes(value);
}

/** Pure validation shared by the dialog and tests. Returns an error key or null. */
export function validateReport(reason: string, details: string): string | null {
  if (!isReportReason(reason)) return "reason";
  if (details.trim().length > REPORT_DETAILS_MAX) return "details";
  return null;
}

/**
 * Can I contact this person? Only my own block list is visible to me, so
 * this covers "I blocked them". If they blocked me, the server rejects the
 * insert and the UI shows a generic failure — by design, no signal leaks.
 */
export function canContact(blockedByMe: boolean, isSelf: boolean): boolean {
  return !blockedByMe && !isSelf;
}

export async function fetchBlockedByMe(meId: string, otherId: string): Promise<boolean> {
  if (meId === otherId) return false;
  const { data, error } = await supabase
    .from("user_blocks")
    .select("blocked_id")
    .eq("blocker_id", meId)
    .eq("blocked_id", otherId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function fetchMyBlockedIds(meId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("blocked_id")
    .eq("blocker_id", meId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => row.blocked_id as string);
}

/**
 * Block a user. The DB trigger ends the friendship/follows and closes any
 * ringing/accepted call between the two, so no extra client cleanup (which
 * RLS might silently refuse) is needed.
 */
export async function blockUser(meId: string, otherId: string): Promise<void> {
  if (meId === otherId) throw new Error("cannot block yourself");
  const { error } = await supabase
    .from("user_blocks")
    .upsert(
      { blocker_id: meId, blocked_id: otherId },
      { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true },
    );
  if (error) throw error;
}

export async function unblockUser(meId: string, otherId: string): Promise<void> {
  const { error } = await supabase
    .from("user_blocks")
    .delete()
    .eq("blocker_id", meId)
    .eq("blocked_id", otherId);
  if (error) throw error;
}

export async function reportUser(input: {
  meId: string;
  otherId: string;
  reason: ReportReason;
  details?: string;
  context: ReportContext;
}): Promise<void> {
  if (input.meId === input.otherId) throw new Error("cannot report yourself");
  const details = (input.details ?? "").trim().slice(0, REPORT_DETAILS_MAX);
  const invalid = validateReport(input.reason, details);
  if (invalid) throw new Error(`invalid report: ${invalid}`);
  const { error } = await supabase.from("user_reports").insert({
    reporter_id: input.meId,
    reported_id: input.otherId,
    reason: input.reason,
    details: details || null,
    context: input.context,
  });
  if (error) throw error;
}
