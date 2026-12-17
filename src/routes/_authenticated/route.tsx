import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { GUEST_USER_ID, isGuestToolPath } from "@/lib/guest-tools";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      // Guests may use the free on-device tools without an account.
      // Everything else (save/sync, AI, community, points) needs login.
      if (isGuestToolPath(location.pathname)) {
        return { user: { id: GUEST_USER_ID } as NonNullable<typeof data.user> };
      }
      throw redirect({ to: "/auth", replace: true });
    }
    return { user: data.user };
  },
  component: Outlet,
});