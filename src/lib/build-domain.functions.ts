import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const checkBuildDomainFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ buildId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { checkBuildDomain } = await import("./build-domain.server");
    return checkBuildDomain(context.supabase, context.userId, data.buildId);
  });
