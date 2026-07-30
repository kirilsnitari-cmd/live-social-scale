import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BadgePercent, ChevronRight, LocateFixed, MapPin, Store, Ticket } from "lucide-react";
import { toast } from "sonner";

import { Chip, Field, FormCard } from "@/components/create/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { placeCategories } from "@/config/liveActivities";
import { useAuth } from "@/hooks/useAuth";
import { geocodeAddress } from "@/lib/geocode.functions";
import { supabase } from "@/integrations/supabase/client";


type BusinessMode = "menu" | "venue" | "offer" | "promo";

/** Business branch of the "+" flow: venue registration, offers and promotions. */
export function BusinessForm({ onDone }: { onDone: () => void }) {
  const { user, roles } = useAuth();
  const [mode, setMode] = useState<BusinessMode>("menu");
  const isBusiness = roles.includes("business") || roles.includes("admin");

  const places = useQuery({
    queryKey: ["places", "mine", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("places")
        .select("id, name")
        .eq("owner_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  if (mode === "menu") {
    const items = [
      {
        id: "venue" as const,
        icon: Store,
        title: "Зарегистрировать место",
        hint: "Кафе, бар, студия или коворкинг на карте",
      },
      {
        id: "offer" as const,
        icon: Ticket,
        title: "Добавить предложение",
        hint: "Спецменю, скидка или бонус для гостей",
      },
      {
        id: "promo" as const,
        icon: BadgePercent,
        title: "Создать акцию",
        hint: "Ограниченная по времени активность",
      },
    ];
    return (
      <div className="space-y-2.5">
        {!isBusiness ? (
          <p className="glass rounded-2xl px-4 py-3 text-xs text-muted-foreground">
            Для публикации мест нужен бизнес-аккаунт. Переключить тип можно в профиле.
          </p>
        ) : null}
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className="glass flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-all duration-300 active:scale-[0.99]"
            >
              <span className="bg-social/15 text-social grid size-10 shrink-0 place-items-center rounded-2xl">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{item.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{item.hint}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          );
        })}
      </div>
    );
  }

  if (mode === "venue") return <VenueForm onDone={onDone} onBack={() => setMode("menu")} />;

  return (
    <OfferForm
      kind={mode === "promo" ? "promo" : "offer"}
      places={places.data ?? []}
      onDone={onDone}
      onBack={() => setMode("menu")}
    />
  );
}

function BackLink({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      ← Назад к бизнес-действиям
    </button>
  );
}

function VenueForm({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const geocode = useServerFn(geocodeAddress);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [coordsLabel, setCoordsLabel] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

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

  const resolveAddress = useMutation({
    mutationFn: async () => geocode({ data: { query: address.trim() } }),
    onSuccess: (result) => {
      if (!result) {
        toast.error("Адрес не найден — уточните его или используйте текущее местоположение");
        return;
      }
      setCoords({ lat: result.lat, lng: result.lng });
      setCoordsLabel(result.label);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("places")
        .insert({
          owner_id: user!.id,
          name: name.trim(),
          category,
          address: address.trim() || null,
          description: description.trim() || null,
          city: "Лимассол",
          lat: coords!.lat,
          lng: coords!.lng,
        })
        .select("id, owner_id, status, lat, lng")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: async (place) => {
      // TODO(debug): temporary tracing for the place visibility flow.
      console.debug("[places:create]", {
        id: place.id,
        owner_id: place.owner_id,
        status: place.status,
        lat: place.lat,
        lng: place.lng,
        includedInMapQuery: place.lat != null && place.lng != null,
      });
      toast.success("Место отправлено на проверку", { description: name.trim() });
      await queryClient.invalidateQueries({ queryKey: ["places"] });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      onDone();
      navigate({ to: "/", search: { live: place.id } });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="space-y-4">
      <BackLink onBack={onBack} />
      <FormCard>
        <Field label="Название места">
          <Input
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            placeholder="Deja Vu Coffee"
          />
        </Field>
        <Field label="Категория">
          <div className="flex flex-wrap gap-2">
            {placeCategories.map((item) => (
              <Chip
                key={item}
                accent="social"
                active={category === item}
                onClick={() => setCategory(item)}
              >
                {item}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Адрес">
          <Input
            value={address}
            maxLength={140}
            onChange={(e) => {
              setAddress(e.target.value);
              setCoords(null);
              setCoordsLabel(null);
            }}
            placeholder="Anexartisias 82, Лимассол"
          />
        </Field>
        <Field
          label="Точка на карте"
          hint={
            coords
              ? `${coordsLabel ?? "Координаты"} · ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
              : "Без координат место не появится на карте"
          }
        >
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="glass"
              size="sm"
              disabled={address.trim().length < 3 || resolveAddress.isPending}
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
        </Field>
        <Field label="Описание">
          <Textarea
            value={description}
            rows={3}
            maxLength={280}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Чем место полезно людям рядом"
          />
        </Field>
      </FormCard>
      <Button
        variant="live"
        size="lg"
        className="w-full"
        disabled={name.trim().length < 2 || !category || !coords || create.isPending}
        onClick={() => create.mutate()}
      >
        <Store className="size-4" aria-hidden /> Зарегистрировать место
      </Button>
    </div>
  );
}


function OfferForm({
  kind,
  places,
  onDone,
  onBack,
}: {
  kind: "offer" | "promo";
  places: { id: string; name: string }[];
  onDone: () => void;
  onBack: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [placeId, setPlaceId] = useState<string | null>(places[0]?.id ?? null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [validUntil, setValidUntil] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("offers").insert({
        owner_id: user!.id,
        place_id: placeId!,
        kind,
        title: title.trim(),
        description: description.trim() || null,
        valid_until: validUntil ? new Date(validUntil).toISOString() : null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(kind === "promo" ? "Акция создана" : "Предложение добавлено");
      await queryClient.invalidateQueries({ queryKey: ["offers"] });
      onDone();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="space-y-4">
      <BackLink onBack={onBack} />
      <FormCard>
        <Field label="Место">
          {places.length ? (
            <div className="flex flex-wrap gap-2">
              {places.map((place) => (
                <Chip
                  key={place.id}
                  accent="social"
                  active={placeId === place.id}
                  onClick={() => setPlaceId(place.id)}
                >
                  {place.name}
                </Chip>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Сначала зарегистрируйте место — предложения привязываются к нему.
            </p>
          )}
        </Field>
        <Field label={kind === "promo" ? "Название акции" : "Название предложения"}>
          <Input
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={kind === "promo" ? "Счастливые часы 17:00–19:00" : "−20% на весь кофе"}
          />
        </Field>
        <Field label="Описание">
          <Textarea
            value={description}
            rows={3}
            maxLength={280}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Условия и что получает гость"
          />
        </Field>
        <Field label="Действует до">
          <Input
            type="datetime-local"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
          />
        </Field>
      </FormCard>
      <Button
        variant="live"
        size="lg"
        className="w-full"
        disabled={!placeId || title.trim().length < 2 || create.isPending}
        onClick={() => create.mutate()}
      >
        {kind === "promo" ? (
          <BadgePercent className="size-4" aria-hidden />
        ) : (
          <Ticket className="size-4" aria-hidden />
        )}
        {kind === "promo" ? "Создать акцию" : "Добавить предложение"}
      </Button>
    </div>
  );
}
