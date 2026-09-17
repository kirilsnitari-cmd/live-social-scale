/**
 * Web Push subscription plumbing.
 *
 * The VAPID public key is safe for the browser but still comes from the server
 * environment (never a `VITE_` variable), so rotating it never needs a client
 * rebuild. The private key exists only inside the dispatcher.
 *
 * Subscriptions are written with the service-role client on purpose: one
 * browser endpoint may already belong to a previously signed-in account on the
 * same device, and re-pointing it at the current user is exactly what prevents
 * cross-account delivery after an account switch.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getVapidPublicKey = createServerFn({ method: "GET" }).handler(async () => ({
  key: process.env["VAPID_PUBLIC_KEY"] ?? null,
}));

const saveSchema = z.object({
  endpoint: z.string().url().max(1000),
  p256dh: z.string().min(1).max(500),
  auth: z.string().min(1).max(500),
  locale: z.enum(["ru", "en"]).default("ru"),
  userAgent: z.string().max(300).optional(),
});

export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();

    // Same-device account switch: the browser keeps returning the endpoint that
    // still belongs to the previously signed-in account (logout detach may have
    // failed). Re-pointing it at the current user is required for correctness.
    // Ownership is only transferred when the caller also presents the exact
    // subscription secrets, so an endpoint string alone can never hijack
    // another user's device: a different subscription always has a different
    // endpoint, and the p256dh/auth pair is known only to that browser.
    const { data: existing } = await supabaseAdmin
      .from("push_subscriptions")
      .select("user_id, p256dh, auth")
      .eq("endpoint", data.endpoint)
      .maybeSingle();

    if (existing && existing.user_id !== context.userId) {
      const provesOwnership = existing.p256dh === data.p256dh && existing.auth === data.auth;
      if (!provesOwnership) throw new Error("push-endpoint-conflict");
    }

    const { error } = await supabaseAdmin.from("push_subscriptions").upsert(
      {
        user_id: context.userId,
        endpoint: data.endpoint,
        p256dh: data.p256dh,
        auth: data.auth,
        locale: data.locale,
        user_agent: data.userAgent ?? null,
        enabled: true,
        updated_at: now,
        last_seen_at: now,
      },
      { onConflict: "endpoint" },
    );
    if (error) throw new Error("push-save-failed");
    return { ok: true as const };
  });

const forgetSchema = z.object({ endpoint: z.string().url().max(1000) });

/**
 * Detaching a device must also work when the session is already gone (sign-out
 * order, expired token). The endpoint is a long unguessable device secret, so
 * deleting strictly by endpoint is safe and cannot touch another device.
 */
export const forgetPushSubscription = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => forgetSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("push_subscriptions").delete().eq("endpoint", data.endpoint);
    return { ok: true as const };
  });
