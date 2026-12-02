import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Compass,
  Flag,
  MoreHorizontal,
  Pencil,
  Share2,
  ShieldBan,
  Square,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { interestLabel } from "@/config/interests";

import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InteractionActions } from "@/components/social/InteractionActions";
import { EventActions } from "@/components/social/EventActions";
import { CommunityActions } from "@/components/social/CommunityActions";
import { PlaceDetails } from "@/components/business/PlaceDetails";
import { CourtDetails } from "@/components/map/CourtDetails";
import { DemoBadge } from "@/components/dev/DemoBadge";
import { ExternalEventDetails } from "@/components/social/ExternalEventDetails";
import { useExternalEvent } from "@/lib/external-events";
import { StatusBadge } from "@/components/ui/status-badge";
import { openCreate } from "@/components/create/create-store";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, type Locale, type TranslateFn } from "@/i18n";
import { useStopLive } from "@/lib/live-status";
import { shareCommunity, shareEvent, shareLive } from "@/lib/share";
import { useBlockUser, useReportUser } from "@/lib/social";
import { formatDistance, formatRemaining, type MapMarker } from "@/lib/geo";
import { distanceMeters } from "@/lib/geo";
import { cn } from "@/lib/utils";

const kindLabel = (t: TranslateFn): Record<MapMarker["kind"], string> => ({
  person: t("markerSheet.k1"),
  place: t("eventForm.k32"),
  community: t("createSheet.k6"),
  event: t("createSheet.k3"),
  external: t("external.badge"),
  court: "Корт",
});

/** How many interest chips fit before the compact "+N" summary. */
const MAX_INTERESTS = 4;

/**
 * Joins optional context without ever producing a dangling separator
 * (t("markerSheet.k5") / "Other ·"). Empty or punctuation-only parts are dropped.
 */
function joinCopy(parts: (string | null | undefined)[]): string {
  const seen = new Set<string>();
  return parts
    .flatMap((part) => String(part ?? "").split(/\s+[—·]\s+/))
    .map((part) => part.trim())
    .filter((part) => /[\p{L}\p{N}]/u.test(part))
    .filter((part) => !seen.has(part.toLowerCase()) && seen.add(part.toLowerCase()))
    .join(" · ");
}

/** Opens the OS/maps route to a marker. Person pins are deliberately fuzzed. */
function openRoute(marker: MapMarker) {
  window.open(
    `https://www.google.com/maps/dir/?api=1&destination=${marker.lat},${marker.lng}`,
    "_blank",
    "noopener,noreferrer",
  );
}

/**
 * Native share when available, clipboard fallback otherwise.
 * Event markers go through the shared event-sharing utility so the map
 * produces exactly the same public link and text as every other surface.
 */
async function shareMarker(marker: MapMarker, t: TranslateFn, locale: Locale) {
  if (marker.kind === "event") {
    await shareEvent(
      {
        id: marker.id,
        name: marker.title,
        starts_at: marker.expiresAt ?? new Date().toISOString(),
        place: marker.intention ?? null,
      },
      t,
      locale,
    );
    return;
  }

  if (marker.kind === "community") {
    // Communities have their own copy and their own public URL — an event error
    // message must never surface here.
    await shareCommunity({ id: marker.id, name: marker.title }, t);
    return;
  }

  // Live: activity + canonical public link only, never coordinates.
  await shareLive({ id: marker.id, activity: marker.intention ?? marker.title }, t);
}

/** Quick-action bottom sheet — opens on any marker tap. */
export function MarkerSheet({
  marker,
  origin,
  onOpenChange,
}: {
  marker: MapMarker | null;
  origin: { lat: number; lng: number };
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const peerId = marker?.kind === "person" ? (marker.userId ?? null) : null;
  const isSelf = marker?.kind === "person" && Boolean(peerId) && peerId === user?.id;
  const block = useBlockUser(user?.id);
  const report = useReportUser(user?.id);
  const stopLive = useStopLive(user?.id);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [endLiveOpen, setEndLiveOpen] = useState(false);

  // Person markers carry a deliberately fuzzed position, so distance is approximate.
  const distance = marker
    ? `${marker.kind === "person" ? "~" : ""}${formatDistance(distanceMeters(origin, marker))}`
    : null;
  const remaining = formatRemaining(marker?.expiresAt);
  const interests = marker?.interests ?? [];
  const shownInterests = interests.slice(0, MAX_INTERESTS);
  const hiddenInterests = Math.max(0, interests.length - shownInterests.length);

  // Native browser dialogs look like a prototype and cannot be localized or
  // styled, so reporting and ending Live both use the design-system dialog.
  const submitReport = () => {
    const reason = reportReason.trim();
    if (!peerId || !reason) return;
    report.mutate({ peerId, reason }, { onSuccess: () => toast.success(t("liveCard.reported")) });
    setReportReason("");
    setReportOpen(false);
  };

  return (
    <Drawer open={Boolean(marker)} onOpenChange={onOpenChange}>
      <DrawerContent
        className={cn(
          "map-event-sheet mx-auto max-w-lg rounded-t-[2rem] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          marker?.kind === "external" && "h-[62dvh] max-h-[42rem] min-h-[26rem] overflow-hidden",
        )}
      >
        {marker ? (
          <div
            className={cn(
              "space-y-4 pt-2",
              marker.kind === "external" && "min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain pb-2",
            )}
          >
            {marker.kind === "external" ? (
              <ExternalMarkerBody id={marker.id} />
            ) : (
              <>
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl text-base font-semibold shadow-[var(--shadow-night-card)]",
                  marker.accent === "live"
                    ? "bg-live/15 text-live glow-live"
                    : "bg-social/15 text-social glow-social",
                )}
                aria-hidden
              >
                {marker.image ? (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={marker.image}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  marker.title.slice(0, 2).toUpperCase()
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <DrawerTitle className="truncate text-base">
                    {isSelf ? t("map.you") : marker.title}
                  </DrawerTitle>
                  {marker.isDemo ? <DemoBadge /> : null}
                  {marker.pending ? (
                    <StatusBadge tone="warning">{t("markerSheet.k7")}</StatusBadge>
                  ) : null}
                </div>

                {joinCopy([marker.activity, marker.intention]) ? (
                  <p className="truncate text-sm text-muted-foreground">
                    {joinCopy([marker.activity, marker.intention])}
                  </p>
                ) : null}
              </div>
              <span
                className={cn(
                  "shrink-0 self-start rounded-full px-2.5 py-1 text-[0.6rem] font-medium",
                  marker.accent === "live" ? "bg-live/15 text-live" : "bg-social/15 text-social",
                )}
              >
                {marker.kind === "person"
                  ? isSelf
                    ? t("liveCard.youLive")
                    : t("liveCard.personLive")
                  : kindLabel(t)[marker.kind]}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 text-[0.7rem] text-muted-foreground">
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                <Compass className="size-3.5 text-social" aria-hidden /> {distance}
              </span>
              {remaining ? (
                <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                  <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
                  {remaining}
                </span>
              ) : null}
            </div>

            {/* Community attribution: every activity keeps its origin visible. */}
            {marker.kind !== "community" && marker.communityName ? (
              <Link
                to="/c/$slug"
                params={{ slug: marker.communitySlug ?? marker.communityId ?? "" }}
                disabled={!marker.communitySlug}
                className="glass flex items-center gap-2 rounded-2xl px-3 py-2 text-xs"
              >
                <Users className="text-social size-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {t("labels.communityLabel")}{" "}
                  <span className="text-foreground font-medium">{marker.communityName}</span>
                </span>
              </Link>
            ) : null}

            {marker.bio && !isSelf ? (
              <p className="line-clamp-2 text-sm text-muted-foreground">{marker.bio}</p>
            ) : null}

            {shownInterests.length ? (
              <div className="flex flex-wrap gap-1.5">
                {shownInterests.map((id) => (
                  <span
                    key={id}
                    className="glass rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground"
                  >
                    {interestLabel(id)}
                  </span>
                ))}
                {hiddenInterests ? (
                  <span className="glass rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground">
                    {t("liveCard.moreInterests", { count: hiddenInterests })}
                  </span>
                ) : null}
              </div>
            ) : null}

            {/* Court details: count + phone for booking */}
            {marker.kind === "court" ? <CourtDetails marker={marker} /> : null}

            {/* Own live status: manage it, never "say hi" or moderate yourself. */}
            {isSelf ? (
              <div className="space-y-2">
                <Button
                  variant="live"
                  className="w-full"
                  onClick={() => {
                    onOpenChange(false);
                    openCreate("live");
                  }}
                >
                  <Pencil className="size-4" aria-hidden /> {t("liveCard.editLive")}
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <SheetAction
                    icon={Share2}
                    label={t("liveCard.share")}
                    onClick={() => void shareMarker(marker, t, locale)}
                  />
                  <SheetAction
                    icon={Square}
                    label={t("liveCard.endLive")}
                    disabled={stopLive.isPending}
                    onClick={() => {
                      setEndLiveOpen(true);
                    }}
                  />
                </div>
              </div>
            ) : null}

            {marker.kind === "person" && !isSelf ? (
              <>
                <InteractionActions
                  peerId={peerId}
                  peerName={marker.title}
                  liveStatusId={marker.id}
                  onNavigateAway={() => onOpenChange(false)}
                  onReport={() => setReportOpen(true)}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void shareMarker(marker, t, locale)}
                    className="glass flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl text-xs text-muted-foreground transition-colors duration-300 hover:text-foreground"
                  >
                    <Share2 className="size-4" aria-hidden /> {t("liveCard.share")}
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("liveCard.moreActions")}
                        className="glass grid size-11 shrink-0 place-items-center rounded-2xl text-muted-foreground transition-colors duration-300 hover:text-foreground"
                      >
                        <MoreHorizontal className="size-4" aria-hidden />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-44">
                      <DropdownMenuItem
                        disabled={!peerId}
                        onSelect={() =>
                          peerId &&
                          block.mutate(peerId, {
                            onSuccess: () => {
                              toast.success(t("liveCard.blocked"));
                              onOpenChange(false);
                            },
                          })
                        }
                      >
                        <ShieldBan className="size-4" aria-hidden /> {t("liveCard.block")}
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={!peerId} onSelect={() => setReportOpen(true)}>
                        <Flag className="size-4" aria-hidden /> {t("liveCard.report")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <p className="text-[0.65rem] text-muted-foreground">{t("liveCard.privacyNote")}</p>
              </>
            ) : null}

            {marker.kind === "event" ? (
              <EventActions
                eventId={marker.id}
                distance={distance}
                onNavigate={() => openRoute(marker)}
              />
            ) : null}

            {marker.kind === "place" ? <PlaceDetails placeId={marker.id} /> : null}

            {marker.kind === "community" ? <CommunityActions communityId={marker.id} /> : null}

            {/* Events own their full action system (EventActions) — no second
                Share/Route block here. */}
            {marker.kind !== "person" && marker.kind !== "event" ? (
              <div className="grid grid-cols-2 gap-2">
                <SheetAction
                  icon={Share2}
                  label={t("liveCard.share")}
                  onClick={() => void shareMarker(marker, t, locale)}
                />
                <SheetAction
                  icon={Compass}
                  label={t("markerSheet.k6")}
                  onClick={() => openRoute(marker)}
                />
              </div>
            ) : null}
              </>
            )}
          </div>
        ) : null}
      </DrawerContent>

      <AlertDialog open={reportOpen} onOpenChange={setReportOpen}>
        <AlertDialogContent className="glass max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("liveCard.reportTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("liveCard.reportPrompt")}</AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={reportReason}
            onChange={(event) => setReportReason(event.target.value)}
            maxLength={280}
            rows={3}
            aria-label={t("liveCard.reportTitle")}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={!reportReason.trim() || report.isPending}
              onClick={submitReport}
            >
              {t("liveCard.reportSend")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={endLiveOpen} onOpenChange={setEndLiveOpen}>
        <AlertDialogContent className="glass max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("liveCard.endLiveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("liveCard.endLiveBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={stopLive.isPending}
              onClick={() => {
                setEndLiveOpen(false);
                stopLive.mutate(undefined, { onSuccess: () => onOpenChange(false) });
              }}
            >
              {t("liveCard.endLive")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Drawer>
  );
}

function SheetAction({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: typeof Share2;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="glass flex flex-col items-center gap-1.5 rounded-2xl py-3 text-[0.68rem] text-muted-foreground transition-colors duration-300 hover:text-foreground disabled:opacity-40"
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </button>
  );
}

/** External marker body — one query, then the shared honest detail block. */
function ExternalMarkerBody({ id }: { id: string }) {
  const { data, isLoading } = useExternalEvent(id);
  if (isLoading || !data) return null;
  return <ExternalEventDetails event={data} />;
}
