import { useQuery } from "@tanstack/react-query";
import { Clock3, Globe, Phone } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n";

/** Public business details for a venue marker: photos, hours and contacts. */
export function PlaceDetails({ placeId }: { placeId: string }) {
  const place = useQuery({
    queryKey: ["places", "detail", placeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("places")
        .select("id, description, photos, opening_hours, phone, website, status")
        .eq("id", placeId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (place.isLoading) return <Skeleton className="h-16 rounded-2xl" />;
  if (!place.data) return null;

  const photos = (place.data.photos ?? []).filter(Boolean).slice(0, 6);
  const chips = [
    place.data.opening_hours ? { icon: Clock3, value: place.data.opening_hours } : null,
    place.data.phone ? { icon: Phone, value: place.data.phone } : null,
    place.data.website ? { icon: Globe, value: place.data.website } : null,
  ].filter(Boolean) as { icon: typeof Clock3; value: string }[];

  if (!photos.length && !chips.length && !place.data.description) return null;

  return (
    <div className="space-y-3">
      {photos.length ? (
        <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none]">
          {photos.map((src) => (
            <img
              key={src}
              src={src}
              alt=""
              loading="lazy"
              className="h-24 w-32 shrink-0 rounded-2xl object-cover"
            />
          ))}
        </div>
      ) : null}

      {place.data.description ? (
        <p className="text-sm text-muted-foreground">{place.data.description}</p>
      ) : null}

      {chips.length ? (
        <div className="flex flex-wrap gap-2 text-[0.7rem] text-muted-foreground">
          {chips.map(({ icon: Icon, value }) => (
            <span
              key={value}
              className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1"
            >
              <Icon className="size-3.5 text-social" aria-hidden />
              <span className="max-w-[12rem] truncate">{value}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
