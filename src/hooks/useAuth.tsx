import { useCallback, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";


export type AppRole = "user" | "business" | "admin";

export type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  city: string | null;
  account_type: "user" | "business";
  interests: string[];
  onboarding_completed: boolean;
  hide_from_map: boolean;
};


/**
 * Single source of truth for the browser-side session.
 * Server functions still re-validate the bearer token on every call.
 */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

  return { session, user: session?.user ?? null, loading };
}

export function useProfile(user: User | null) {
  return useQuery({
    queryKey: ["profile", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, username, display_name, avatar_url, bio, city, account_type, interests, onboarding_completed, hide_from_map",
        )

        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useRoles(user: User | null) {
  return useQuery({
    queryKey: ["roles", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async (): Promise<AppRole[]> => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).map((row) => row.role as AppRole);
    },
  });
}

/**
 * Full sign-out teardown: stop in-flight queries, drop every cached
 * user-scoped entity, end the Supabase session everywhere and wipe any
 * leftover persisted session so the next visit never auto-restores it.
 */
export function useSignOut() {
  const queryClient = useQueryClient();

  return useCallback(async () => {
    await queryClient.cancelQueries();
    queryClient.removeQueries();
    queryClient.clear();

    try {
      await supabase.auth.signOut({ scope: "global" });
    } catch {
      // Network hiccups must not leave the client stuck in a signed-in shell.
    }

    if (typeof window !== "undefined") {
      for (const store of [window.localStorage, window.sessionStorage]) {
        for (const key of Object.keys(store)) {
          if (key.startsWith("sb-") || key.includes("supabase")) store.removeItem(key);
        }
      }
    }
  }, [queryClient]);
}

export function useAuth() {
  const { session, user, loading } = useSession();
  const profile = useProfile(user);
  const roles = useRoles(user);
  const signOut = useSignOut();

  return {
    session,
    user,
    loading,
    profile: profile.data ?? null,
    roles: roles.data ?? [],
    isBusiness: (roles.data ?? []).includes("business"),
    isAdmin: (roles.data ?? []).includes("admin"),
    signOut,

  };
}
