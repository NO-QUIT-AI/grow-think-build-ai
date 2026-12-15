import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { heavyReadInputSchema } from "./heavy-read";

export const getHeavyReadStatusFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { heavyReadStatus } = await import("./heavy-read.server");
    return heavyReadStatus(context.supabase, context.userId);
  });

export const setHeavyReadSwitchFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ enabled: z.boolean() }).parse(input))
  .handler(async ({ context, data }) => {
    const { setHeavyReadSwitch } = await import("./heavy-read.server");
    return setHeavyReadSwitch(context.supabase, context.userId, data.enabled);
  });

export const readHeavyExternalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => heavyReadInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { readHeavyFromExternal } = await import("./heavy-read.server");
    return readHeavyFromExternal(context.supabase, context.userId, data);
  });
