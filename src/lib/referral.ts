/**
 * Simple referral attribution. No rewards, no dashboard, no payouts.
 *
 * A visitor arriving on `/?ref=<code>` has that code stored locally so it
 * survives the whole auth flow (email confirmation, OAuth redirect). Once a
 * session exists we hand the code to the backend once; the database refuses
 * self-referrals and never overwrites an existing attribution.
 */

import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

const STORAGE_KEY = "ls.ref";

function normalize(code: unknown) {
  if (typeof code !== "string") return null;
  const value = code.trim().toLowerCase();
  return /^[a-z0-9]{4,32}$/.test(value) ? value : null;
}

/** Stores `?ref=` from the current URL. First one wins — later links never override it. */
export function captureReferralFromUrl() {
  if (typeof window === "undefined") return;
  const code = normalize(new URLSearchParams(window.location.search).get("ref"));
  if (!code) return;
  try {
    if (!window.localStorage.getItem(STORAGE_KEY)) {
      window.localStorage.setItem(STORAGE_KEY, code);
    }
  } catch {
    /* private mode — attribution is best effort */
  }
}

export function getStoredReferral() {
  if (typeof window === "undefined") return null;
  try {
    return normalize(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function clearStoredReferral() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Attributes the signed-in user to the stored referrer. Safe to call repeatedly:
 * the backend ignores self-referrals and already-attributed users.
 */
export async function claimStoredReferral() {
  const code = getStoredReferral();
  if (!code) return;
  try {
    // Supabase reports database failures through `error`, not by throwing —
    // clearing the code on an error would lose the attribution for good.
    const { error } = await supabase.rpc("claim_referral", { _code: code });
    if (error) return; // keep the code stored so a later attempt can succeed
  } catch {
    return;
  }
  clearStoredReferral();
}

/**
 * The caller's own stable invite code — ONE canonical query for every surface
 * (Profile overflow, Settings). Read through a security-definer RPC that never
 * returns another user's code. `staleTime: Infinity`: the code never changes.
 */
export function useReferralCode(userId?: string | null) {
  return useQuery({
    queryKey: ["referral-code", userId ?? null],
    enabled: userId === undefined ? true : Boolean(userId),
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_referral_code");
      if (error) throw error;
      const code = typeof data === "string" ? data.trim() : "";
      // No code means the share link would silently degrade to the generic
      // homepage URL — treat it as a failure instead.
      if (!code) throw new Error("referral-code-missing");
      return code;
    },
  });
}
