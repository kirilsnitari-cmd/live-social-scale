import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CalendarPlus, LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";

import { Chip, Field, FormCard } from "@/components/create/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { geocodeAddress } from "@/lib/geocode";
import { supabase } from "@/integrations/supabase/client";

/**
 * `datetime-local` gives "YYYY-MM-DDTHH:mm" without a zone. We parse the parts
 * explicitly instead of letting the browser guess, so the value always means
 * "this wall-clock time here" and is stored as the matching UTC instant.
 */
function parseLocalDateTime(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

const dateTimeFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "long",
  timeStyle: "short",
});

/** Create a real-world event that lands on the live map. */
export function EventForm({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [place, setPlace] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [capacity, setCapacity] = useState("");
  const [visibility, setVisibility] = useState<"public" | "invite">("public");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [coordsLabel, setCoordsLabel] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  // Approved venues the user already owns are the fastest way to pick a point.
  const venues = useQuery({
    queryKey: ["places", "mine", "coords", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("places")
        .select("id, name, lat, lng")
        .eq("owner_id", user!.id)
        .not("lat", "is", null)
        .not("lng", "is", null)
        .order("created_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      return data;
    },
  });

  const startsAtDate = useMemo(() => parseLocalDateTime(startsAt), [startsAt]);
  const timeError = startsAt
    ? !startsAtDate
      ? "Некорректная дата и время"
      : startsAtDate.getTime() <= Date.now()
        ? "Это время уже прошло — выберите будущее"
        : null
    : null;

  const coordsValid =
    coords != null &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng) &&
    Math.abs(coords.lat) <= 90 &&
    Math.abs(coords.lng) <= 180;

  const resolveAddress = useMutation({
    mutationFn: async () => geocodeAddress(place.trim()),
    onSuccess: (result) => {
      if (!result) {
        toast.error("Место не найдено — уточните адрес или используйте «Я здесь»");
        return;
      }
      setCoords({ lat: result.lat, lng: result.lng });
      setCoordsLabel(result.label);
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
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setCoordsLabel("Текущее местоположение");
        setLocating(false);
      },
      () => {
        toast.error("Не удалось получить местоположение");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const valid =
    name.trim().length > 1 &&
    place.trim().length > 1 &&
    (visibility === "public" || visibility === "invite") &&
    Boolean(startsAtDate) &&
    !timeError &&
    coordsValid;

  const create = useMutation({
    mutationFn: async () => {
      if (!valid || !startsAtDate || !coords) throw new Error("Заполните все поля события");
      const { data, error } = await supabase
        .from("events")
        .insert({
          host_id: user!.id,
          name: name.trim(),
          place: place.trim(),
          // Local wall-clock time → the matching UTC instant.
          starts_at: startsAtDate.toISOString(),
          capacity: capacity ? Number(capacity) : null,
          visibility,
          city: "Лимассол",
          lat: coords.lat,
          lng: coords.lng,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: async (event) => {
      toast.success("Событие создано", { description: name.trim() });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      onDone();
      navigate({ to: "/", search: { live: event.id } });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="space-y-4">
      <FormCard>
        <Field label="Название">
          <Input
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            placeholder="Sunset Run на Molos"
          />
        </Field>
        <Field label="Место">
          <Input
            value={place}
            maxLength={120}
            onChange={(e) => {
              setPlace(e.target.value);
              setCoords(null);
              setCoordsLabel(null);
            }}
            placeholder="Набережная Molos, вход у скульптуры"
          />
        </Field>

        <Field
          label="Точка на карте"
          hint={
            coordsValid
              ? `${coordsLabel ?? "Координаты"} · ${coords!.lat.toFixed(5)}, ${coords!.lng.toFixed(5)}`
              : "Без координат событие нельзя опубликовать — выберите точку"
          }
        >
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="glass"
              size="sm"
              disabled={place.trim().length < 3 || resolveAddress.isPending}
              onClick={() => resolveAddress.mutate()}
            >
              <MapPin className="size-4" aria-hidden /> Найти по адресу
            </Button>
            <Button
              type="button"
              variant="glass"
              size="sm"
              disabled={locating}
              onClick={useCurrentLocation}
            >
              <LocateFixed className="size-4" aria-hidden /> Я здесь
            </Button>
          </div>
          {venues.data?.length ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {venues.data.map((venue) => (
                <Chip
                  key={venue.id}
                  accent="social"
                  active={coordsLabel === venue.name}
                  onClick={() => {
                    setCoords({ lat: venue.lat as number, lng: venue.lng as number });
                    setCoordsLabel(venue.name);
                    if (!place.trim()) setPlace(venue.name);
                  }}
                >
                  {venue.name}
                </Chip>
              ))}
            </div>
          ) : null}
        </Field>

        <Field label="Дата и время" hint="Время указывается в вашем часовом поясе">
          <Input
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
          {timeError ? <p className="text-live mt-2 text-[0.7rem]">{timeError}</p> : null}
        </Field>

        <Field label="Сколько человек" hint="Оставьте пустым, если без ограничений">
          <Input
            type="number"
            min={2}
            max={500}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            placeholder="12"
          />
        </Field>

        <Field
          label="Доступ"
          hint={
            visibility === "public"
              ? "Открытое: событие видно всем на карте и в поиске"
              : "По приглашению: событие видит только вы и приглашённые"
          }
        >
          <div className="flex flex-wrap gap-2">
            <Chip
              active={visibility === "public"}
              accent="social"
              onClick={() => setVisibility("public")}
            >
              Открытое
            </Chip>
            <Chip active={visibility === "invite"} onClick={() => setVisibility("invite")}>
              По приглашению
            </Chip>
          </div>
        </Field>
      </FormCard>

      {/* Final preview before publishing */}
      <div className="glass space-y-1 rounded-3xl p-4 text-xs">
        <p className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
          Проверьте перед публикацией
        </p>
        <p className="text-sm font-semibold">{name.trim() || "Без названия"}</p>
        <p className="text-muted-foreground">{place.trim() || "Место не выбрано"}</p>
        <p className="text-muted-foreground">
          {startsAtDate && !timeError ? dateTimeFormat.format(startsAtDate) : "Время не выбрано"}
        </p>
        <p className="text-muted-foreground">
          {coordsValid
            ? `Координаты: ${coords!.lat.toFixed(5)}, ${coords!.lng.toFixed(5)}`
            : "Координаты не выбраны"}
        </p>
        <p className={visibility === "public" ? "text-social" : "text-muted-foreground"}>
          Доступ: {visibility === "public" ? "Открытое" : "По приглашению"}
        </p>
      </div>

      <Button
        variant="live"
        size="lg"
        className="w-full"
        disabled={!valid || create.isPending}
        onClick={() => create.mutate()}
      >
        <CalendarPlus className="size-4" aria-hidden /> Создать событие
      </Button>
    </div>
  );
}
