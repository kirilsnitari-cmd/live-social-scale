import { supabase } from "@/integrations/supabase/client";

export type Court = {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  district: string | null;
  lat: number | null;
  lng: number | null;
  sport: string | null;
  surface: string | null;
  indoor: boolean | null;
  outdoor: boolean | null;
  phone: string | null;
  website: string | null;
  notes: string | null;
  status: string | null;
};

/** Fetch active courts in a city (or all if city is null). */
export async function fetchCourts(city?: string | null): Promise<Court[]> {
  let query = supabase
    .from("courts")
    .select("*")
    .eq("status", "active")
    .order("name");

  if (city) {
    query = query.ilike("city", city);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Court[];
}

/** Fetch courts within a bounding box (for map viewport). */
export async function fetchCourtsInBounds(
  minLat: number,
  maxLat: number,
  minLng: number,
  maxLng: number,
): Promise<Court[]> {
  const { data, error } = await supabase
    .from("courts")
    .select("*")
    .eq("status", "active")
    .gte("lat", minLat)
    .lte("lat", maxLat)
    .gte("lng", minLng)
    .lte("lng", maxLng);

  if (error) throw error;
  return (data ?? []) as Court[];
}
