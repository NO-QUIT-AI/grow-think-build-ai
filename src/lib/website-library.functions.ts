import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type OwnerCheck = { rpc: (fn: "is_owner", args: { _uid: string }) => PromiseLike<{ data: boolean | null }> };
async function ownerOnly(supabase: OwnerCheck, userId: string) {
  const { data } = await supabase.rpc("is_owner", { _uid: userId });
  return data === true;
}

export const getWebsiteLibraryFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await ownerOnly(context.supabase as unknown as OwnerCheck, context.userId))) return { allowed: false as const };
    const { libraryOverview } = await import("./website-library.server");
    return { allowed: true as const, ...(await libraryOverview()) };
  });

export const getWebsiteLibraryPreviewFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    if (!(await ownerOnly(context.supabase as unknown as OwnerCheck, context.userId))) return { html: null };
    const { libraryPreview } = await import("./website-library.server");
    return libraryPreview(data.id);
  });
