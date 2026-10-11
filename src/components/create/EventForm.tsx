import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  CalendarPlus,
  Check,
  ImagePlus,
  LocateFixed,
  MapPin,
  Sparkles,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import type { ExternalEvent } from "@/lib/external-events";
import { validCompanyStart } from "@/lib/event-company";
import type { ImportedEventDraft } from "@/lib/event-import";
import { Chip, Field, FormCard } from "@/components/create/primitives";
import { WeeklyClasses } from "@/components/social/WeeklyClasses";
import { EventSuccessPanel } from "@/components/create/EventSuccessPanel";
import { Wizard, type WizardStep } from "@/components/create/Wizard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import { geocodeAddress } from "@/lib/geocode";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";
import { cn } from "@/lib/utils";
import { useManagedCommunities } from "@/lib/community-live";
import { requestPosition } from "@/lib/location-consent";
import { uploadAvatar } from "@/lib/avatar";
import { getLocale, useI18n, type TranslateFn, systemIntlLocale } from "@/i18n";

// Optional AI helper: streamed in only when the person asks to scan a poster.
const PosterImportForm = lazy(() =>
  import("@/components/create/PosterImportForm").then((m) => ({
    default: m.PosterImportForm,
  })),
);
import {
  DEFAULT_EVENT_DURATION_MS,
  endForNewStart,
  parseLocalDateTime,
  toLocalInput,
  friendlyEventError,
  validateEventTimes,
} from "@/lib/event-time";

const dateTimeFormat = new Intl.DateTimeFormat(systemIntlLocale(), {
  dateStyle: "long",
  timeStyle: "short",
});

/** Guided creation of a real-world event that lands on the live map. */
export function EventForm({
  onDone,
  presetCommunityId = null,
  initialDraft = null,
  externalEvent = null,
}: {
  onDone: () => void;
  /** When opened from a community page, the event belongs to that community. */
  presetCommunityId?: string | null;
  /** Optional values extracted from an uploaded event poster. */
  initialDraft?: ImportedEventDraft | null;
  /** Separate user-hosted company for an imported listing. */
  externalEvent?: ExternalEvent | null;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { city: activeCity, center } = useCity();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [name, setName] = useState(initialDraft?.name ?? "");
  const [description, setDescription] = useState(initialDraft?.description ?? "");
  const [place, setPlace] = useState(initialDraft?.place ?? "");
  const [startsAt, setStartsAt] = useState(initialDraft?.startsAt ?? "");
  const [endsAt, setEndsAt] = useState(
    initialDraft?.endsAt ||
      (initialDraft?.startsAt ? endForNewStart("", "", initialDraft.startsAt) : ""),
  );

  const [capacity, setCapacity] = useState(externalEvent ? "8" : "");
  const eventCity = externalEvent?.city ?? activeCity?.name ?? null;
  // Invite-only events have no invitation model (no token/RPC gives an outsider
  // access), so new events are public. The database enum and RLS stay
  // backward-compatible for events created earlier with `invite`.
  const [visibility, setVisibility] = useState<"public" | "invite">("public");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [coordsLabel, setCoordsLabel] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  // Community attribution. Only communities the user may publish into are
  // offered — the database trigger enforces the same rule server-side.
  const [communityId, setCommunityId] = useState<string | null>(presetCommunityId);
  /**
   * Distribution always starts closed: an official community event is
   * "community only" until an authorised owner/host/admin says otherwise, and a
   * personal event is city-wide by definition (see the payload below). Starting
   * at `false` also means no stale value can leak between flows.
   */
  const [showInCity, setShowInCity] = useState(false);
  /** Set when an unauthorised community context was dropped — blocks publish. */
  const [scopeDenied, setScopeDenied] = useState(false);
  const [cover, setCover] = useState<File | null>(initialDraft?.cover ?? null);
  const [coverPreview, setCoverPreview] = useState<string | null>(
    initialDraft?.coverPreview ?? null,
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  /** Optional AI helper inside this flow — never a separate creation type. */
  const [posterOpen, setPosterOpen] = useState(false);
  /** Fields an AI extraction left empty; highlighted until the person fills them. */
  const [unconfirmed, setUnconfirmed] = useState<Set<string>>(new Set());

  const managed = useManagedCommunities(user?.id);
  const managedList = managed.data ?? [];
  const selectedCommunity = managedList.find((c) => c.id === communityId) ?? null;
  const canPublishToCommunity = !communityId || Boolean(selectedCommunity);
  /** This community's policy sends my event to moderation instead of publishing. */
  const needsReview = Boolean(selectedCommunity?.needsReview);
  const ru = getLocale().startsWith("ru");
  const reviewCopy = ru
    ? {
        badge: "На модерацию",
        hint: "Событие отправится модераторам сообщества и появится на карте и в обзоре после одобрения.",
        submit: "Отправить на модерацию",
        sent: "Событие отправлено на модерацию.",
        scan: "Распознать афишу",
        scanHint: "Загрузите афишу, чтобы заполнить данные события",
        scanClose: "Скрыть распознавание",
        needsConfirm: "Проверьте это поле",
      }
    : {
        badge: "For review",
        hint: "This event goes to the community moderators and appears on Map and Overview once approved.",
        submit: "Send for review",
        sent: "Event sent for review.",
        scan: "Scan poster with AI",
        scanHint: "Upload a poster to prefill event details",
        scanClose: "Hide poster scanning",
        needsConfirm: "Please confirm this field",
      };

  /** Apply an AI extraction as a prefill only; unclear fields stay empty. */
  const applyDraft = (draft: ImportedEventDraft) => {
    const missing = new Set<string>();
    if (draft.name.trim()) setName(draft.name.trim());
    else missing.add("name");
    if (draft.description.trim()) setDescription(draft.description.trim());
    if (draft.place.trim()) {
      setPlace(draft.place.trim());
      setCoords(null);
      setCoordsLabel(null);
    } else missing.add("place");
    if (draft.startsAt) {
      setStartsAt(draft.startsAt);
      setEndsAt(draft.endsAt || endForNewStart("", "", draft.startsAt));
    } else {
      missing.add("startsAt");
    }
    if (draft.cover) setCover(draft.cover);
    if (draft.coverPreview) setCoverPreview(draft.coverPreview);
    setUnconfirmed(missing);
    setPosterOpen(false);
  };

  /**
   * Preset guard. A community context can arrive from a deep link or from a
   * stale role, and only owner/host/admin may publish an official community
   * event (the database policy enforces the same rule). The unauthorised
   * attribution is dropped immediately instead of failing at publish — and the
   * event is never silently converted into a city-wide one: the scope step
   * stays blocked until the person explicitly picks a scope again.
   */
  useEffect(() => {
    if (!managed.isSuccess || !communityId) return;
    if (managedList.some((c) => c.id === communityId)) return;
    setCommunityId(null);
    setShowInCity(false);
    setScopeDenied(true);
    toast.error(t("eventForm.noCommunityPermission"));
    // Only the resolved managed list matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [managed.isSuccess, managed.data, communityId]);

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
      ? t("eventForm.k1")
      : startsAtDate.getTime() <= Date.now()
        ? t("eventForm.k2")
        : null
    : null;

  const endsAtDate = useMemo(() => parseLocalDateTime(endsAt), [endsAt]);
  // One shared invariant for every event editor.
  const issue = validateEventTimes(startsAt, endsAt);
  const endError =
    issue === "endBeforeStart"
      ? t("eventForm.k3")
      : issue === "endInvalid"
        ? t("eventForm.k4")
        : issue === "endMissing"
          ? t("eventForm.k5")
          : null;

  const coordsValid =
    coords != null &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng) &&
    Math.abs(coords.lat) <= 90 &&
    Math.abs(coords.lng) <= 180;

  const resolveAddress = useMutation({
    mutationFn: async () =>
      geocodeAddress(
        externalEvent?.city ? `${place.trim()}, ${externalEvent.city}` : place.trim(),
        externalEvent?.lat != null && externalEvent.lng != null
          ? { lat: externalEvent.lat, lng: externalEvent.lng }
          : center,
        { requireVenue: Boolean(externalEvent) },
      ),
    onSuccess: (result) => {
      if (!result) {
        toast.error(t("eventForm.k6"));
        return;
      }
      setCoords({ lat: result.lat, lng: result.lng });
      setCoordsLabel(result.label);
    },
    onError: (error: Error) => toast.error(userMessage(error)),
  });

  const applyCurrentLocation = async () => {
    setLocating(true);
    const position = await requestPosition(t("eventForm.k7"));
    setLocating(false);
    if (!position) {
      toast.error(t("eventForm.k8"));
      return;
    }
    setCoords({
      lat: position.coords.latitude,
      lng: position.coords.longitude,
    });
    setCoordsLabel(t("eventForm.k9"));
  };

  const companyTimeValid =
    !externalEvent || Boolean(startsAtDate && validCompanyStart(externalEvent, startsAtDate));

  const valid =
    name.trim().length > 1 &&
    place.trim().length > 1 &&
    visibility === "public" &&
    Boolean(startsAtDate) &&
    Boolean(endsAtDate) &&
    !timeError &&
    !endError &&
    companyTimeValid &&
    coordsValid;

  const create = useMutation({
    mutationFn: async () => {
      if (externalEvent && (!startsAtDate || !validCompanyStart(externalEvent, startsAtDate)))
        throw new Error(t("company.timeError"));
      if (!valid || !startsAtDate || !endsAtDate || !coords) throw new Error(t("eventForm.k10"));
      // Last client-side stop before the write; the database is still the truth.
      if (scopeDenied || (communityId && !canPublishToCommunity))
        throw new Error(t("eventForm.noCommunityPermission"));
      // Covers reuse the same private storage bucket as community covers.
      const coverPath = cover ? await uploadAvatar(user!.id, cover) : null;
      // Final derived scope: a community event carries exactly the distribution
      // the authorised person selected; a personal event is city-wide.
      const scope = communityId
        ? { community_id: communityId, show_in_city: showInCity === true }
        : { community_id: null, show_in_city: true };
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
        city: eventCity,
        ...(externalEvent ? { external_event_id: externalEvent.id } : {}),
        lat: coords.lat,
        lng: coords.lng,
        ...scope,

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
      // A community event also belongs to that community's schedule, Next up
      // and community map — the creator must see it without a reload too.
      await queryClient.invalidateQueries({ queryKey: ["community"] });
      await queryClient.invalidateQueries({ queryKey: ["agenda"] });
      if (externalEvent)
        await queryClient.invalidateQueries({
          queryKey: ["events", "companies", externalEvent.id],
        });
      setPublishedId(event.id as string);
      setEditing(false);
      // A member submission is not live yet — say so instead of implying it is.
      if (needsReview) toast.success(reviewCopy.sent);
    },
    // Constraint violations become human copy; the raw text stays in the console.
    onError: (error: Error) =>
      toast.error(
        error.message.includes("company_source_unavailable")
          ? t("company.timeError")
          : error.message.includes("company_public_personal_only")
            ? t("company.meetingHint")
            : friendlyEventError(
                error.message,
                t("eventForm.k11"),
                t("eventForm.k12"),
                t("eventForm.noCommunityPermission"),
              ),
      ),
  });

  if (publishedId && !editing) {
    return (
      <div className="space-y-3">
        <EventSuccessPanel
          event={{
            id: publishedId,
            name: name.trim(),
            starts_at: startsAtDate!.toISOString(),
            place: place.trim(),
            city: eventCity,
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
            setName(externalEvent ? (initialDraft?.name ?? "") : "");
            setDescription("");
            setPlace("");
            setStartsAt("");
            setEndsAt("");
            setCapacity(externalEvent ? "8" : "");
            setVisibility("public");
            setCoords(null);
            setCoordsLabel(null);
            setCover(null);
            setCoverPreview(null);
            setCommunityId(presetCommunityId);
            setShowInCity(false);
            setScopeDenied(false);
          }}
        />
        {communityId && !externalEvent && !needsReview ? (
          <WeeklyClasses sourceId={publishedId} startsAt={startsAtDate!.toISOString()} />
        ) : null}
      </div>
    );
  }

  const steps: WizardStep[] = [
    {
      id: "about",
      label: t("eventForm.k13"),
      hint: t("eventForm.k14"),
      valid: name.trim().length > 1,
      error: t("eventForm.k15"),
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
                alt={t("eventForm.k16")}
                className="size-12 shrink-0 rounded-xl object-cover"
              />
            ) : (
              <span className="bg-social/15 text-social grid size-12 shrink-0 place-items-center rounded-xl">
                <ImagePlus className="size-5" aria-hidden />
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-sm">
              {cover ? cover.name : t("eventForm.k17")}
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
              <Trash2 className="size-3.5" aria-hidden />
              {t("ui.k13")}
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
          <Field
            label={t("communityForm.k11")}
            hint={unconfirmed.has("name") ? reviewCopy.needsConfirm : undefined}
          >
            <Input
              value={name}
              maxLength={80}
              className={unconfirmed.has("name") && !name.trim() ? "border-live" : undefined}
              onChange={(e) => {
                setName(e.target.value);
                if (e.target.value.trim()) {
                  setUnconfirmed((current) => {
                    const next = new Set(current);
                    next.delete("name");
                    return next;
                  });
                }
              }}
              placeholder={t("eventForm.k19")}
            />
          </Field>
          <Field label={t("communityForm.k13")} hint={t("eventForm.k21")}>
            <Textarea
              value={description}
              maxLength={280}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("eventForm.k22")}
            />
          </Field>

          {/* Poster scanning must not overwrite a company's meeting details. */}
          {!externalEvent ? (
            <div className="space-y-2 border-t border-border/60 pt-3">
              <button
                type="button"
                onClick={() => setPosterOpen((open) => !open)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-social"
              >
                <Sparkles className="size-4 shrink-0" aria-hidden />
                {posterOpen ? reviewCopy.scanClose : reviewCopy.scan}
              </button>
              <p className="text-[0.65rem] text-muted-foreground">{reviewCopy.scanHint}</p>
              {posterOpen ? (
                <Suspense fallback={<Skeleton className="h-40 w-full rounded-2xl" />}>
                  <PosterImportForm onDraft={applyDraft} />
                </Suspense>
              ) : null}
            </div>
          ) : null}
        </FormCard>
      ),
    },
    {
      id: "when",
      label: t("eventForm.k23"),
      hint: externalEvent ? t("company.meetingHint") : t("eventForm.k24"),
      valid:
        Boolean(startsAtDate) && Boolean(endsAtDate) && !timeError && !endError && companyTimeValid,
      error:
        !companyTimeValid && startsAtDate
          ? t("company.timeError")
          : (timeError ?? endError ?? t("eventForm.k25")),
      content: (
        <FormCard>
          <Field label={t("eventForm.k26")}>
            <Input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => {
                const next = e.target.value;
                const parsed = parseLocalDateTime(next);
                // End must never stay behind the new start; duration is preserved.
                if (parsed && !endsAt) {
                  setEndsAt(toLocalInput(new Date(parsed.getTime() + DEFAULT_EVENT_DURATION_MS)));
                } else if (parsed) {
                  setEndsAt(endForNewStart(startsAt, endsAt, next));
                }
                setStartsAt(next);
              }}
            />
            {timeError ? <p className="text-live mt-2 text-[0.7rem]">{timeError}</p> : null}
          </Field>
          <Field label={t("eventForm.k27")} hint={t("eventForm.k28")}>
            <Input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
            />
            {endsAt && endError ? <p className="text-live mt-2 text-[0.7rem]">{endError}</p> : null}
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
      label: t("eventForm.k29"),
      hint: externalEvent ? t("company.placeHint") : t("eventForm.k30"),
      valid: place.trim().length > 1 && coordsValid,
      error: t("eventForm.k31"),
      content: (
        <FormCard>
          <Field label={t("eventForm.k32")}>
            <Input
              value={place}
              maxLength={120}
              onChange={(e) => {
                setPlace(e.target.value);
                setCoords(null);
                setCoordsLabel(null);
              }}
              placeholder={t("eventForm.k33")}
            />
          </Field>

          <Field
            label={t("eventForm.k34")}
            hint={
              coordsValid
                ? t("eventForm.k35", {
                    label: coordsLabel ?? (place.trim() || t("eventForm.k55b")),
                  })
                : t("eventForm.k36")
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
                <MapPin className="size-4" aria-hidden />
                {t("ui.k14")}
              </Button>
              <Button
                type="button"
                variant="glass"
                size="sm"
                disabled={locating}
                onClick={() => void applyCurrentLocation()}
              >
                <LocateFixed className="size-4" aria-hidden />
                {t("ui.k15")}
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
                      setCoords({
                        lat: venue.lat as number,
                        lng: venue.lng as number,
                      });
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
      label: t("eventForm.k37"),
      hint: t("eventForm.k38"),
      // An unauthorised community context was dropped: the person must pick a
      // scope again before publishing, so nothing is converted behind their back.
      valid: !scopeDenied,
      error: t("eventForm.noCommunityPermission"),
      content: (
        <FormCard>
          {scopeDenied ? (
            <p className="text-live text-xs">{t("eventForm.noCommunityPermission")}</p>
          ) : null}
          {/* Attribution is a decision, not a filter chip: full-width option rows
              make "personal vs community" impossible to miss. */}
          <Field label={t("eventForm.k39")}>
            <div className="space-y-2">
              <button
                type="button"
                aria-pressed={!communityId}
                onClick={() => {
                  setCommunityId(null);
                  setShowInCity(true);
                  setScopeDenied(false);
                }}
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
                  <span className="block text-sm font-semibold">{t("eventForm.k58")}</span>
                  <span className="block text-xs text-muted-foreground">{t("ui.k16")}</span>
                </span>
                {!communityId ? <Check className="text-live size-4 shrink-0" aria-hidden /> : null}
              </button>

              {managedList.map((community) => {
                const active = communityId === community.id;
                return (
                  <button
                    key={community.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCommunityId(community.id);
                      // Community events always start community-only.
                      setShowInCity(false);
                      setScopeDenied(false);
                    }}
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
                        {t("ui.k17")}
                      </span>
                      <span className="block truncate text-sm font-semibold">{community.name}</span>
                      <span className="block text-xs text-muted-foreground">{t("ui.k18")}</span>
                    </span>
                    {active ? <Check className="text-live size-4 shrink-0" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
            {!managedList.length ? (
              <p className="mt-2 text-[0.7rem] text-muted-foreground">{t("ui.k19")}</p>
            ) : null}
          </Field>

          {/* Distribution belongs to the community decision, not to access. */}
          {communityId ? (
            <Field
              label={t("eventReach.label")}
              hint={showInCity ? t("eventReach.alsoInCityHint") : t("eventReach.communityOnlyHint")}
            >
              <div className="flex flex-wrap gap-2">
                <Chip active={!showInCity} onClick={() => setShowInCity(false)}>
                  {t("eventReach.communityOnly")}
                </Chip>
                <Chip active={showInCity} accent="social" onClick={() => setShowInCity(true)}>
                  {t("eventReach.alsoInCity")}
                </Chip>
              </div>
            </Field>
          ) : null}
        </FormCard>
      ),
    },
    {
      id: "access",
      label: t("eventForm.k40"),
      hint: t("eventForm.k41"),
      valid: visibility === "public",
      content: (
        <FormCard>
          <Field
            label={t("eventForm.k42")}
            hint={visibility === "public" ? t("eventForm.k43") : t("eventForm.k44")}
          >
            <div className="flex flex-wrap gap-2">
              <Chip
                active={visibility === "public"}
                accent="social"
                onClick={() => setVisibility("public")}
              >
                {t("eventForm.k53")}
              </Chip>
            </div>
          </Field>
          <Field label={t("eventForm.k45")} hint={t("eventForm.k46")}>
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
      label: t("communityForm.k20"),
      hint: t("eventForm.k48"),
      valid,
      error: t("eventForm.k49"),
      content: (
        <FormCard className="space-y-3">
          {coverPreview ? (
            <img
              src={coverPreview}
              alt={t("eventForm.k16")}
              className="h-32 w-full rounded-2xl object-cover"
            />
          ) : (
            <div className="from-live/20 to-social/20 h-32 rounded-2xl bg-gradient-to-br" />
          )}
          <div className="space-y-1">
            <p className="text-base font-semibold">{name.trim() || t("communityForm.k22")}</p>
            <p className="text-xs text-muted-foreground">
              {startsAtDate && !timeError
                ? dateTimeFormat.format(startsAtDate)
                : t("eventForm.k51")}
            </p>
            <p className="text-xs text-muted-foreground">{place.trim() || t("eventForm.k52")}</p>
            {description.trim() ? (
              <p className="pt-1 text-sm text-muted-foreground">{description.trim()}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={visibility === "public" ? "social" : "warning"}>
              {visibility === "public" ? t("eventForm.k53") : t("eventForm.k54")}
            </StatusBadge>
            <StatusBadge tone={coordsValid ? "success" : "danger"}>
              {coordsValid ? t("eventForm.k55c") : t("eventForm.k55")}
            </StatusBadge>
            {capacity ? (
              <StatusBadge>{t("eventForm.capacityBadge", { count: capacity })}</StatusBadge>
            ) : null}
            {selectedCommunity ? (
              <StatusBadge tone="social">{selectedCommunity.name}</StatusBadge>
            ) : null}
            {/* The badge mirrors the exact show_in_city value being inserted. */}
            <StatusBadge tone={!selectedCommunity || showInCity ? "social" : "neutral"}>
              {!selectedCommunity || showInCity
                ? t("eventReach.alsoInCity")
                : t("eventReach.communityOnly")}
            </StatusBadge>
            {needsReview ? <StatusBadge tone="warning">{reviewCopy.badge}</StatusBadge> : null}
          </div>
          {needsReview ? (
            <p className="text-[0.7rem] text-muted-foreground">{reviewCopy.hint}</p>
          ) : null}
        </FormCard>
      ),
    },
  ];

  return (
    <Wizard
      steps={externalEvent ? steps.filter((step) => step.id !== "context") : steps}
      submitLabel={
        publishedId ? t("eventForm.k56") : needsReview ? reviewCopy.submit : t("eventForm.k57")
      }
      submitIcon={<CalendarPlus className="size-4" aria-hidden />}
      submitting={create.isPending}
      onSubmit={() => create.mutate()}
    />
  );
}
