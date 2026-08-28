import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CalendarPlus, Check, ImagePlus, LocateFixed, MapPin, Trash2, User, Users } from "lucide-react";
import { toast } from "sonner";

import { Chip, Field, FormCard } from "@/components/create/primitives";
import { EventSuccessPanel } from "@/components/create/EventSuccessPanel";
import { Wizard, type WizardStep } from "@/components/create/Wizard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import { geocodeAddress } from "@/lib/geocode";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";
import { cn } from "@/lib/utils";
import { useManagedCommunities } from "@/lib/community-live";
import { requestPosition } from "@/lib/location-consent";
import { uploadAvatar } from "@/lib/avatar";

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
/** Date → the "YYYY-MM-DDTHH:mm" shape a `datetime-local` input expects. */
function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}


const dateTimeFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "long",
  timeStyle: "short",
});

/** Guided creation of a real-world event that lands on the live map. */
export function EventForm({
  onDone,
  presetCommunityId = null,
}: {
  onDone: () => void;
  /** When opened from a community page, the event belongs to that community. */
  presetCommunityId?: string | null;
}) {

  const { user } = useAuth();
  const { city: activeCity, center } = useCity();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [place, setPlace] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");

  const [capacity, setCapacity] = useState("");
  const [visibility, setVisibility] = useState<"public" | "invite">("public");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [coordsLabel, setCoordsLabel] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  // Community attribution. Only communities the user may publish into are
  // offered — the database trigger enforces the same rule server-side.
  const [communityId, setCommunityId] = useState<string | null>(presetCommunityId);
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const managed = useManagedCommunities(user?.id);
  const managedList = managed.data ?? [];
  const selectedCommunity = managedList.find((c) => c.id === communityId) ?? null;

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

  const endsAtDate = useMemo(() => parseLocalDateTime(endsAt), [endsAt]);
  const endError = endsAt
    ? !endsAtDate
      ? "Некорректная дата и время окончания"
      : startsAtDate && endsAtDate.getTime() <= startsAtDate.getTime()
        ? "Окончание должно быть позже начала"
        : null
    : "Укажите, когда событие заканчивается";


  const coordsValid =
    coords != null &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng) &&
    Math.abs(coords.lat) <= 90 &&
    Math.abs(coords.lng) <= 180;

  const resolveAddress = useMutation({
    mutationFn: async () => geocodeAddress(place.trim(), center),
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

  const useCurrentLocation = async () => {
    setLocating(true);
    const position = await requestPosition(
      "Чтобы поставить событие на карту, нужно ваше текущее местоположение.",
    );
    setLocating(false);
    if (!position) {
      toast.error("Не удалось получить местоположение");
      return;
    }
    setCoords({ lat: position.coords.latitude, lng: position.coords.longitude });
    setCoordsLabel("Текущее местоположение");
  };


  const valid =
    name.trim().length > 1 &&
    place.trim().length > 1 &&
    (visibility === "public" || visibility === "invite") &&
    Boolean(startsAtDate) &&
    Boolean(endsAtDate) &&
    !timeError &&
    !endError &&
    coordsValid;

  const create = useMutation({
    mutationFn: async () => {
      if (!valid || !startsAtDate || !endsAtDate || !coords)
        throw new Error("Заполните все поля события");
      // Covers reuse the same private storage bucket as community covers.
      const coverPath = cover ? await uploadAvatar(user!.id, cover) : null;
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        place: place.trim(),
        // Local wall-clock time → the matching UTC instant.
        starts_at: startsAtDate.toISOString(),
        // The event lives on the map until this instant, then moves to history.
        ends_at: endsAtDate.toISOString(),
        capacity: capacity ? Number(capacity) : null,
        visibility,
        city: activeCity?.name || null,
        lat: coords.lat,
        lng: coords.lng,
        community_id: communityId,
        ...(coverPath ? { cover_url: coverPath } : {}),
      };


      // Re-opening the wizard from the success screen edits the same event.
      if (publishedId) {
        const { data, error } = await supabase
          .from("events")
          .update(payload)
          .eq("id", publishedId)
          .select("id")
          .single();
        if (error) throw error;
        return data;
      }

      const { data, error } = await supabase
        .from("events")
        .insert({ host_id: user!.id, ...payload })
        .select("id")
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: async (event) => {
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      await queryClient.invalidateQueries({ queryKey: ["events"] });
      setPublishedId(event.id as string);
      setEditing(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (publishedId && !editing) {
    return (
      <EventSuccessPanel
        event={{
          id: publishedId,
          name: name.trim(),
          starts_at: startsAtDate!.toISOString(),
          place: place.trim(),
          city: activeCity?.name ?? null,
          visibility,
        }}
        onView={() => {
          onDone();
          navigate({ to: "/event/$eventId", params: { eventId: publishedId } });
        }}
        onEdit={() => setEditing(true)}
        onCreateAnother={() => {
          setPublishedId(null);
          setEditing(false);
          setName("");
          setDescription("");
          setPlace("");
          setStartsAt("");
          setEndsAt("");
          setCapacity("");
          setVisibility("public");
          setCoords(null);
          setCoordsLabel(null);
          setCover(null);
          setCoverPreview(null);
          setCommunityId(presetCommunityId);
        }}
      />
    );
  }


  const steps: WizardStep[] = [
    {
      id: "about",
      label: "Название и суть",
      hint: "Так событие увидят на карте — коротко и понятно",
      valid: name.trim().length > 1,
      error: "Введите название события",
      content: (
        <FormCard>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="glass flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-all active:scale-[0.99]"
          >
            {coverPreview ? (
              <img
                src={coverPreview}
                alt="Обложка события"
                className="size-12 shrink-0 rounded-xl object-cover"
              />
            ) : (
              <span className="bg-social/15 text-social grid size-12 shrink-0 place-items-center rounded-xl">
                <ImagePlus className="size-5" aria-hidden />
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-sm">
              {cover ? cover.name : "Добавить фото"}
            </span>
          </button>
          {cover ? (
            <button
              type="button"
              onClick={() => {
                setCover(null);
                setCoverPreview(null);
                if (fileRef.current) fileRef.current.value = "";
              }}
              className="inline-flex items-center gap-1.5 text-[0.7rem] text-muted-foreground"
            >
              <Trash2 className="size-3.5" aria-hidden /> Убрать фото
            </button>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              setCover(file);
              setCoverPreview(file ? URL.createObjectURL(file) : null);
            }}
          />
          <Field label="Название">
            <Input
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sunset Run на Molos"
            />
          </Field>
          <Field label="Описание" hint="Необязательно · до 280 символов">
            <Textarea
              value={description}
              maxLength={280}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Что будет, для кого и что взять с собой"
            />
          </Field>
        </FormCard>
      ),
    },
    {
      id: "when",
      label: "Начало и окончание",
      hint: "После окончания событие уходит с карты, но остаётся в истории",
      valid: Boolean(startsAtDate) && Boolean(endsAtDate) && !timeError && !endError,
      error: timeError ?? endError ?? "Выберите дату и время в будущем",
      content: (
        <FormCard>
          <Field label="Начало">
            <Input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => {
                const next = e.target.value;
                setStartsAt(next);
                // Default duration of two hours — the host can change it.
                const parsed = parseLocalDateTime(next);
                if (parsed && !endsAt) setEndsAt(toLocalInput(new Date(parsed.getTime() + 7_200_000)));
              }}
            />
            {timeError ? <p className="text-live mt-2 text-[0.7rem]">{timeError}</p> : null}
          </Field>
          <Field label="Окончание" hint="Пока событие идёт, оно отмечено на карте как «Идёт сейчас»">
            <Input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
            />
            {endsAt && endError ? (
              <p className="text-live mt-2 text-[0.7rem]">{endError}</p>
            ) : null}
          </Field>
          {startsAtDate && endsAtDate && !timeError && !endError ? (
            <p className="text-social text-xs">
              {dateTimeFormat.format(startsAtDate)} — {dateTimeFormat.format(endsAtDate)}
            </p>
          ) : null}
        </FormCard>
      ),
    },

    {
      id: "where",
      label: "Место встречи",
      hint: "Без точки на карте событие нельзя опубликовать",
      valid: place.trim().length > 1 && coordsValid,
      error: "Укажите место и точку на карте",
      content: (
        <FormCard>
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
                : "Найдите адрес или отметьте текущее местоположение"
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
                onClick={() => void useCurrentLocation()}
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
        </FormCard>
      ),
    },
    {
      id: "context",
      label: "От кого событие",
      hint: "Событие сообщества видно в его расписании и подписано его именем",
      valid: true,
      content: (
        <FormCard>
          {/* Attribution is a decision, not a filter chip: full-width option rows
              make "personal vs community" impossible to miss. */}
          <Field label="Кто публикует событие">
            <div className="space-y-2">
              <button
                type="button"
                aria-pressed={!communityId}
                onClick={() => setCommunityId(null)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors duration-200",
                  !communityId
                    ? "border-live bg-live/6"
                    : "border-border bg-surface hover:bg-muted",
                )}
              >
                <span className="bg-muted grid size-10 shrink-0 place-items-center rounded-xl">
                  <User className="size-5 text-muted-foreground" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">Личное событие</span>
                  <span className="block text-xs text-muted-foreground">
                    Вы организатор, событие видно в городе
                  </span>
                </span>
                {!communityId ? (
                  <Check className="text-live size-4 shrink-0" aria-hidden />
                ) : null}
              </button>

              {managedList.map((community) => {
                const active = communityId === community.id;
                return (
                  <button
                    key={community.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCommunityId(community.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors duration-200",
                      active ? "border-live bg-live/6" : "border-border bg-surface hover:bg-muted",
                    )}
                  >
                    <span className="bg-muted grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl">
                      <Users className="size-5 text-muted-foreground" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.65rem] font-semibold tracking-wide text-muted-foreground uppercase">
                        Событие сообщества
                      </span>
                      <span className="block truncate text-sm font-semibold">{community.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        Появится в расписании и будет подписано сообществом
                      </span>
                    </span>
                    {active ? <Check className="text-live size-4 shrink-0" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
            {!managedList.length ? (
              <p className="mt-2 text-[0.7rem] text-muted-foreground">
                Пока нет сообществ, где вы можете публиковать события.
              </p>
            ) : null}
          </Field>
        </FormCard>
      ),
    },
    {
      id: "access",
      label: "Доступ и места",
      hint: "Открытое событие видно всем на карте и в поиске",
      valid: visibility === "public" || visibility === "invite",
      content: (
        <FormCard>
          <Field
            label="Кто видит событие"
            hint={
              visibility === "public"
                ? "Открытое: событие видно всем на карте и в поиске"
                : "По приглашению: событие видите вы и приглашённые"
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
        </FormCard>
      ),
    },
    {
      id: "preview",
      label: "Проверьте и публикуйте",
      hint: "Ровно так событие увидят люди рядом",
      valid,
      error: "Вернитесь назад и заполните пропущенные шаги",
      content: (
        <FormCard className="space-y-3">
          {coverPreview ? (
            <img
              src={coverPreview}
              alt="Обложка события"
              className="h-32 w-full rounded-2xl object-cover"
            />
          ) : (
            <div className="from-live/20 to-social/20 h-32 rounded-2xl bg-gradient-to-br" />
          )}
          <div className="space-y-1">
            <p className="text-base font-semibold">{name.trim() || "Без названия"}</p>
            <p className="text-xs text-muted-foreground">
              {startsAtDate && !timeError
                ? dateTimeFormat.format(startsAtDate)
                : "Время не выбрано"}
            </p>
            <p className="text-xs text-muted-foreground">{place.trim() || "Место не выбрано"}</p>
            {description.trim() ? (
              <p className="pt-1 text-sm text-muted-foreground">{description.trim()}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={visibility === "public" ? "social" : "warning"}>
              {visibility === "public" ? "Открытое" : "По приглашению"}
            </StatusBadge>
            <StatusBadge tone={coordsValid ? "success" : "danger"}>
              {coordsValid
                ? `${coords!.lat.toFixed(4)}, ${coords!.lng.toFixed(4)}`
                : "Нет координат"}
            </StatusBadge>
            {capacity ? <StatusBadge>до {capacity} чел.</StatusBadge> : null}
            {selectedCommunity ? (
              <StatusBadge tone="social">{selectedCommunity.name}</StatusBadge>
            ) : null}
          </div>
        </FormCard>
      ),
    },
  ];

  return (
    <Wizard
      steps={steps}
      submitLabel={publishedId ? "Сохранить изменения" : "Опубликовать событие"}
      submitIcon={<CalendarPlus className="size-4" aria-hidden />}
      submitting={create.isPending}
      onSubmit={() => create.mutate()}
    />
  );
}
