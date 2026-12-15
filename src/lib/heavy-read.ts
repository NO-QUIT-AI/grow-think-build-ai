import { z } from "zod";

export const heavyReadInputSchema = z.object({
  kind: z.enum(["threads", "messages", "memories"]),
  conversationId: z.string().uuid().optional(),
});
export type HeavyReadInput = z.infer<typeof heavyReadInputSchema>;
export type HeavyReadReason = "active" | "not-owner" | "switch-off" | "mirror-off" | "pending-saves";

export interface HeavyReadFacts {
  owner: boolean;
  switchOn: boolean;
  mirrorOn: boolean;
  pendingSaves: number;
}

/** Supabase reads are an owner-only test: anything short of every condition falls back to Lovable Cloud. */
export function resolveHeavyReadSource(facts: HeavyReadFacts): { source: "external" | "cloud"; reason: HeavyReadReason } {
  if (!facts.owner) return { source: "cloud", reason: "not-owner" };
  if (!facts.switchOn) return { source: "cloud", reason: "switch-off" };
  if (!facts.mirrorOn) return { source: "cloud", reason: "mirror-off" };
  if (facts.pendingSaves > 0) return { source: "cloud", reason: "pending-saves" };
  return { source: "external", reason: "active" };
}

export function externalReadHintKey(userId: string) {
  return `nqai_ext_reads_${userId}`;
}
