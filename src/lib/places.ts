/**
 * Verified places in the active city — one query, shared by every surface.
 *
 * Discover and the dedicated Places screen used to run two identical queries
 * against the same cache key with two different local shapes.
 */
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type VerifiedPlace = {
  id: string;
  name: string;
  category: string | null;
  address: string | null;
  city: string | null;
  opening_hours: string | null;
  phone: string | null;
  website: string | null;
  photos: string[];
};

export const verifiedPlacesKey = (cityName: string | null) => ["places", "verified", cityName];

export function useVerifiedPlaces(cityName: string | null | undefined, enabled = true) {
  const city = cityName?.trim() || null;
  return useQuery({
    queryKey: verifiedPlacesKey(city),
    enabled,
    queryFn: async (): Promise<VerifiedPlace[]> => {
      let query = supabase
        .from("places")
        .select("id, name, category, address, city, opening_hours, phone, website, photos")
        .eq("status", "approved")
        .limit(30);
      if (city) query = query.ilike("city", city);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as VerifiedPlace[];
    },
  });
}
