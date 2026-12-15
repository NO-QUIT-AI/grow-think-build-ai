import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { heavyMirrorInputSchema } from "./heavy-mirror";

export const mirrorHeavyChangeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => heavyMirrorInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { runPersistedHeavyMirror } = await import("./heavy-mirror.server");
    return runPersistedHeavyMirror(context.supabase, context.userId, data);
  });
