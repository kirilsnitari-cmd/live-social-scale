import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      // Carry the intended destination so a shared link survives sign-in.
      throw redirect({ to: "/welcome", search: { redirect: location.href } });
    }

    // Everyone needs a filled-in profile before they can appear on the map.
    if (!location.pathname.startsWith("/onboarding")) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("onboarding_completed")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profile && !profile.onboarding_completed) {
        throw redirect({ to: "/onboarding", search: { redirect: location.href } });
      }
    }

    return { user: data.user };
  },
  component: () => <Outlet />,
});
