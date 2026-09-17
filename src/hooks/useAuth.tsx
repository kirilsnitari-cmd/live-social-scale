import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { removePushSubscription } from "@/lib/push";
import { forgetPushSubscription } from "@/lib/push.functions";
import { useI18n } from "@/i18n";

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
 * One process-wide session store. Every `useAuth()` consumer subscribes to the
 * same snapshot instead of opening its own `onAuthStateChange` listener and
 * `getSession()` request — that duplication (20+ components) was the main cause
 * of redundant work and render cascades on navigation.
 */
type SessionSnapshot = { session: Session | null; user: User | null; loading: boolean };

let snapshot: SessionSnapshot = { session: null, user: null, loading: true };
const serverSnapshot: SessionSnapshot = { session: null, user: null, loading: true };
const subscribers = new Set<() => void>();
let started = false;
let stopAuth: (() => void) | null = null;

function publish(session: Session | null) {
  const nextUser = session?.user ?? null;
  if (!snapshot.loading && snapshot.session?.access_token === session?.access_token) return;
  snapshot = { session, user: nextUser, loading: false };
  subscribers.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  if (!started) {
    started = true;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => publish(next));
    void supabase.auth.getSession().then(({ data: initial }) => publish(initial.session));
    stopAuth = () => data.subscription.unsubscribe();
  }
  return () => {
    subscribers.delete(notify);
    if (subscribers.size === 0) {
      stopAuth?.();
      stopAuth = null;
      started = false;
    }
  };
}

/**
 * Single source of truth for the browser-side session.
 * Server functions still re-validate the bearer token on every call.
 */
export function useSession() {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => serverSnapshot,
  );
}

export function useProfile(user: User | null) {
  return useQuery({
    queryKey: ["profile", user?.id],
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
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
    staleTime: 10 * 60_000,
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
    // Detach this device first: a signed-out phone must never keep ringing.
    try {
      const endpoint = await removePushSubscription();
      if (endpoint) await forgetPushSubscription({ data: { endpoint } });
    } catch {
      // Best effort — sign-out must never be blocked by push cleanup.
    }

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

  const roleList = roles.data ?? [];
  const profileData = profile.data ?? null;

  // Stable object identity keeps memoised consumers from re-rendering.
  return useMemo(
    () => ({
      session,
      user,
      loading,
      profile: profileData,
      roles: roleList,
      isBusiness: roleList.includes("business"),
      isAdmin: roleList.includes("admin"),
      signOut,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, user, loading, profileData, roles.data, signOut],
  );
}
