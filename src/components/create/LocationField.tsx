import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/components/create/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { geocodeAddress } from "@/lib/geocode";

export type Coords = { lat: number; lng: number };

/**
 * Shared coordinate picker for every object that lands on the map.
 * Address geocoding or the current position — nothing is saved without coords.
 */
export function LocationField({
  label = "Адрес",
  placeholder = "Anexartisias 82, Лимассол",
  address,
  onAddressChange,
  coords,
  coordsLabel,
  onResolved,
}: {
  label?: string;
  placeholder?: string;
  address: string;
  onAddressChange: (value: string) => void;
  coords: Coords | null;
  coordsLabel: string | null;
  onResolved: (coords: Coords, label: string) => void;
}) {
  const [locating, setLocating] = useState(false);

  const resolve = useMutation({
    mutationFn: async () => geocodeAddress(address.trim()),
    onSuccess: (result) => {
      if (!result) {
        toast.error("Адрес не найден — уточните его или используйте текущее местоположение");
        return;
      }
      onResolved({ lat: result.lat, lng: result.lng }, result.label);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Геолокация недоступна в этом браузере");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onResolved({ lat: pos.coords.latitude, lng: pos.coords.longitude }, "Текущее местоположение");
        setLocating(false);
      },
      () => {
        toast.error("Не удалось получить местоположение");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <Field label={label} hint="Точка нужна, чтобы объект появился на карте">
      <Input
        value={address}
        maxLength={160}
        onChange={(e) => onAddressChange(e.target.value)}
        placeholder={placeholder}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          variant="glass"
          size="sm"
          disabled={address.trim().length < 3 || resolve.isPending}
          onClick={() => resolve.mutate()}
        >
          <MapPin className="size-4" aria-hidden /> Найти на карте
        </Button>
        <Button variant="glass" size="sm" disabled={locating} onClick={useCurrentLocation}>
          <LocateFixed className="size-4" aria-hidden /> Я здесь
        </Button>
      </div>
      <p className="mt-2 text-[0.65rem] text-muted-foreground">
        {coords
          ? `📍 ${coordsLabel ?? "Точка выбрана"} · ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
          : "Точка не выбрана"}
      </p>
    </Field>
  );
}
