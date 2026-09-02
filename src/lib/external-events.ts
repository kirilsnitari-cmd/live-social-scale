/**
 * External events on the client.
 *
 * These rows are imported public listings, NOT LiveSocial events: they have no
 * host, no RSVP, no chat and no community. Everything in the UI must therefore
 * say where the information comes from and link to the official page. The only
 * shared surfaces are discovery ones: Map, Discover and Search.
 */
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { cityOrFilter, type CityScope } from "@/lib/city-scope";
import { eventPhase, type EventPhase } from "@/lib/agenda";
import { SOURCE_LABEL, type ExternalSource } from "@/lib/ingest/types";

export type ExternalEvent = {
  id: string;
  source: ExternalSource;
  sourceUrl: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  isAllDay: boolean;
  venueName: string | null;
  address: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  category: string;
  imageUrl: string | null;
  priceMin: number | null;
  priceMax: number | null;
  currency: string | null;
  isFree: boolean | null;
  phase: EventPhase;
};

const SELECT =
  "id, source, source_url, title, description, starts_at, ends_at, is_all_day, venue_name, address, city, lat, lng, category, source_image_url, price_min, price_max, currency, is_free";

type Row = {
  id: string;
  source: string;
  source_url: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  is_all_day: boolean;
  venue_name: string | null;
  address: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  category: string;
  source_image_url: string | null;
  price_min: number | null;
  price_max: number | null;
  currency: string | null;
  is_free: boolean | null;
};

export function toExternalEvent(row: Row): ExternalEvent {
  return {
    id: row.id,
    source: row.source as ExternalSource,
    sourceUrl: row.source_url,
    title: row.title,
    description: row.description,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    isAllDay: row.is_all_day,
    venueName: row.venue_name,
    address: row.address,
    city: row.city,
    lat: row.lat,
    lng: row.lng,
    category: row.category,
    imageUrl: row.source_image_url,
    priceMin: row.price_min == null ? null : Number(row.price_min),
    priceMax: row.price_max == null ? null : Number(row.price_max),
    currency: row.currency,
    isFree: row.is_free,
    phase: eventPhase({ starts_at: row.starts_at, ends_at: row.ends_at }),
  };
}

export const externalEventsKey = (scope: CityScope | null) => [
  "external-events",
  "city",
  scope?.canonical ?? null,
];

/**
 * Published, not-yet-finished external events in the active city. Public read —
 * a signed-out visitor sees exactly the same rows (RLS allows only published
 * upcoming rows to anonymous readers).
 */
export function useCityExternalEvents(scope: CityScope | null, enabled = true) {
  return useQuery({
    queryKey: externalEventsKey(scope),
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ExternalEvent[]> => {
      const cutoff = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
      let query = supabase
        .from("external_events")
        .select(SELECT)
        .eq("is_published", true)
        .eq("status", "active")
        .or(`ends_at.gte.${cutoff},and(ends_at.is.null,starts_at.gte.${cutoff})`)
        .order("starts_at", { ascending: true })
        .limit(80);
      const filter = cityOrFilter(scope);
      if (filter) query = query.or(filter);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map(toExternalEvent);
    },
  });
}

export function useExternalEvent(id: string | null) {
  return useQuery({
    queryKey: ["external-events", "one", id],
    enabled: Boolean(id),
    queryFn: async (): Promise<ExternalEvent | null> => {
      const { data, error } = await supabase
        .from("external_events")
        .select(SELECT)
        .eq("id", id as string)
        .maybeSingle();
      if (error) throw error;
      return data ? toExternalEvent(data) : null;
    },
  });
}

export function externalSourceLabel(source: string): string {
  return SOURCE_LABEL[source as ExternalSource] ?? source;
}

/** "Free" / "€10" / "€10–25" — never invents a price the source did not give. */
export function externalPriceLabel(
  event: Pick<ExternalEvent, "isFree" | "priceMin" | "priceMax" | "currency">,
  freeLabel: string,
): string | null {
  if (event.isFree) return freeLabel;
  const symbol = event.currency === "EUR" ? "€" : (event.currency ?? "");
  if (event.priceMin == null) return null;
  if (event.priceMax == null || event.priceMax === event.priceMin)
    return `${symbol}${event.priceMin}`;
  return `${symbol}${event.priceMin}–${event.priceMax}`;
}

export function externalWhere(event: ExternalEvent): string {
  return [event.venueName, event.address, event.city].filter(Boolean).join(", ");
}
