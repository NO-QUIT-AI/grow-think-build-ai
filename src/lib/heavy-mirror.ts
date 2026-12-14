import { z } from "zod";

export const heavyMirrorTables = ["conversations", "messages", "memories"] as const;
export const heavyMirrorInputSchema = z.object({
  table: z.enum(heavyMirrorTables),
  operation: z.enum(["upsert", "delete"]),
  ids: z.array(z.string().uuid()).min(1).max(8),
});

export type HeavyMirrorTable = (typeof heavyMirrorTables)[number];
export type HeavyMirrorInput = z.infer<typeof heavyMirrorInputSchema>;
