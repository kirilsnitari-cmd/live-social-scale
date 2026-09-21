/**
 * Public server reads for external events (SSR + link previews).
 *
 * Uses the publishable-key client: these rows are public by policy, so no
 * privileged access is needed and the endpoint stays safe to call unauthenticated.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export const getPublicExternalEvent = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { data: row } = await publicClient()
      .from("external_events")
      .select(
        "id, source, source_url, title, description, starts_at, ends_at, is_all_day, venue_name, address, city, lat, lng, coord_precision, category, source_image_url, price_min, price_max, currency, is_free, interested_count, going_count",
      )
      .eq("id", data.id)
      .eq("is_published", true)
      .maybeSingle();
    return row ?? null;
  });


const seoCitySchema = z.enum(["Limassol", "Nicosia", "Larnaca", "Paphos", "Famagusta", "Ayia Napa"]);

/** Server-rendered city agenda used by the public SEO landing pages. */
export const getSeoCityEvents = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ city: seoCitySchema }).parse(input))
  .handler(async ({ data }) => {
    const cutoff = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
    const { data: rows, error } = await publicClient()
      .from("external_events")
      .select(
        "id, source_url, title, description, starts_at, ends_at, is_all_day, venue_name, address, city, category, source_image_url, price_min, price_max, currency, is_free",
      )
      .eq("is_published", true)
      .eq("status", "active")
      .eq("city", data.city)
      .or(`ends_at.gte.${cutoff},and(ends_at.is.null,starts_at.gte.${cutoff})`)
      .order("starts_at", { ascending: true })
      .limit(40);
    if (error) {
      console.error("[seo] city events read failed", error.message);
      return [];
    }
    return rows ?? [];
  });
