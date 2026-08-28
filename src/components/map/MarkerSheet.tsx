import { Link } from "@tanstack/react-router";
import { Compass, Flag, Share2, ShieldBan, Users } from "lucide-react";
import { toast } from "sonner";

import { interestLabel } from "@/config/interests";

import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { InteractionActions } from "@/components/social/InteractionActions";
import { EventActions } from "@/components/social/EventActions";
import { CommunityActions } from "@/components/social/CommunityActions";
import { PlaceDetails } from "@/components/business/PlaceDetails";
import { DemoBadge } from "@/components/dev/DemoBadge";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, type Locale, type TranslateFn } from "@/i18n";
import { shareCommunity, shareEvent } from "@/lib/share";
import { useBlockUser, useReportUser } from "@/lib/social";
import { formatDistance, formatRemaining, type MapMarker } from "@/lib/geo";
import { distanceMeters } from "@/lib/geo";
import { cn } from "@/lib/utils";

const kindLabel: Record<MapMarker["kind"], string> = {
  person: "Человек в эфире",
  place: "Место",
  community: "Сообщество",
  event: "Событие",
};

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

  const url = `${window.location.origin}/?live=${marker.id}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: marker.title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success(t("share.copied"));
  } catch {
    toast.error(t("share.failed"));
  }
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
  const block = useBlockUser(user?.id);
  const report = useReportUser(user?.id);

  // Person markers carry a deliberately fuzzed position, so distance is approximate.
  const distance = marker
    ? `${marker.kind === "person" ? "~" : ""}${formatDistance(distanceMeters(origin, marker))}`
    : null;
  const remaining = formatRemaining(marker?.expiresAt);

  return (
    <Drawer open={Boolean(marker)} onOpenChange={onOpenChange}>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {marker ? (
          <div className="space-y-5 pt-2">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl text-base font-semibold",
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
                  <DrawerTitle className="truncate text-base">{marker.title}</DrawerTitle>
                  {marker.isDemo ? <DemoBadge /> : null}
                  {marker.pending ? <StatusBadge tone="warning">На проверке</StatusBadge> : null}
                </div>

                <p className="truncate text-sm text-muted-foreground">{marker.activity}</p>
                <p className="truncate text-xs text-muted-foreground">{marker.intention}</p>
              </div>
              <span
                className={cn(
                  "shrink-0 self-start rounded-full px-2.5 py-1 text-[0.6rem] font-medium",
                  marker.accent === "live" ? "bg-live/15 text-live" : "bg-social/15 text-social",
                )}
              >
                {kindLabel[marker.kind]}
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
                  Сообщество{" "}
                  <span className="text-foreground font-medium">{marker.communityName}</span>
                </span>
              </Link>
            ) : null}

            {marker.bio ? <p className="text-sm text-muted-foreground">{marker.bio}</p> : null}


            {marker.interests?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {marker.interests.slice(0, 6).map((id) => (
                  <span
                    key={id}
                    className="glass rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground"
                  >
                    {interestLabel(id)}
                  </span>
                ))}
              </div>
            ) : null}

            {marker.kind === "person" && peerId !== user?.id ? (
              <>
                <InteractionActions
                  peerId={peerId}
                  peerName={marker.title}
                  liveStatusId={marker.id}
                  onNavigateAway={() => onOpenChange(false)}
                  onReport={() => {
                    if (!peerId) return;
                    const reason = window.prompt("Что произошло? Опишите коротко");
                    if (!reason?.trim()) return;
                    report.mutate(
                      { peerId, reason },
                      { onSuccess: () => toast.success("Жалоба отправлена") },
                    );
                  }}
                />
                <p className="text-[0.65rem] text-muted-foreground">
                  Точные координаты не передаются. После взаимного привета вы выбираете активность —
                  Live Social ведёт к встрече офлайн, а не к переписке.
                </p>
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

            {marker.kind === "person" ? (
              <div className="grid grid-cols-3 gap-2">
                <SheetAction
                  icon={Share2}
                  label="Поделиться"
                  onClick={() => void shareMarker(marker, t, locale)}
                />
                <SheetAction
                  icon={ShieldBan}
                  label="Заблокировать"
                  disabled={!peerId}
                  onClick={() =>
                    peerId &&
                    block.mutate(peerId, {
                      onSuccess: () => {
                        toast.success("Пользователь заблокирован");
                        onOpenChange(false);
                      },
                    })
                  }
                />
                <SheetAction
                  icon={Flag}
                  label="Пожаловаться"
                  disabled={!peerId}
                  onClick={() => {
                    if (!peerId) return;
                    const reason = window.prompt("Что произошло? Опишите коротко");
                    if (!reason?.trim()) return;
                    report.mutate(
                      { peerId, reason },
                      { onSuccess: () => toast.success("Жалоба отправлена") },
                    );
                  }}
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <SheetAction
                  icon={Share2}
                  label="Поделиться"
                  onClick={() => void shareMarker(marker, t, locale)}
                />
                <SheetAction icon={Compass} label="Маршрут" onClick={() => openRoute(marker)} />
              </div>
            )}
          </div>
        ) : null}
      </DrawerContent>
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
