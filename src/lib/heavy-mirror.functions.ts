import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { heavyMirrorInputSchema } from "./heavy-mirror";

export const mirrorHeavyChangeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => heavyMirrorInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { createHeavyMirrorDeps, mirrorHeavyChange } = await import("./heavy-mirror.server");
    return mirrorHeavyChange(context.userId, data, createHeavyMirrorDeps(context.supabase));
  });
