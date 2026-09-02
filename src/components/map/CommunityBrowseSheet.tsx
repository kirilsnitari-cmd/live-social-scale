/**
 * Community browse sheet — communities WITHOUT leaving the map.
 *
 * A draggable glass sheet that floats above the bottom navigation while the
 * Communities layer is selected. It is a presentation surface only: scopes,
 * permissions and join flows all reuse the existing hooks, and a community with
 * no coordinates simply lives here instead of being placed at a fake position.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Plus, Radio, Users } from "lucide-react";

import { CommunityActions } from "@/components/social/CommunityActions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { openCreate } from "@/components/create/create-store";
import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";
import type { BrowseCommunity } from "@/lib/community-browse";
import { relationLabel } from "@/lib/my-communities";
import { formatShareWhen } from "@/lib/share";
import { cn } from "@/lib/utils";
import { categoryLabel } from "@/config/liveActivities";
import { memberCountLabel, useI18n } from "@/i18n";

type SnapId = "peek" | "half" | "full";

/** Fractions of the usable viewport height the sheet snaps to. */
const SNAPS: Record<SnapId, number> = { peek: 0.18, half: 0.42, full: 0.78 };

/** Small overlapping member avatars — only what the viewer may already read. */
function useMemberAvatars(ids: string[]) {
  const key = [...ids].sort().join(",");
  return useQuery({
    queryKey: ["communities", "browse", "avatars", key],
    enabled: ids.length > 0,
    staleTime: 120_000,
    queryFn: async (): Promise<Map<string, string[]>> => {
      const { data } = await supabase
        .from("community_members")
        .select("community_id, user_id")
        .in("community_id", ids)
        .eq("status", "member")
        .limit(240);
      const rows = data ?? [];
      if (!rows.length) return new Map();
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, avatar_url")
        .in("id", [...new Set(rows.map((r) => r.user_id))]);
      const resolved = await resolveAvatars((profiles ?? []).map((p) => p.avatar_url));
      const urlByUser = new Map(
        (profiles ?? []).map(
          (p) => [p.id, (p.avatar_url ? resolved.get(p.avatar_url) : null) ?? null] as const,
        ),
      );
      const out = new Map<string, string[]>();
      for (const row of rows) {
        const url = urlByUser.get(row.user_id);
        if (!url) continue;
        const list = out.get(row.community_id) ?? [];
        if (list.length < 3) list.push(url);
        out.set(row.community_id, list);
      }
      return out;
    },
  });
}

function AvatarStack({ urls }: { urls: string[] }) {
  if (!urls.length) return null;
  return (
    <span className="flex shrink-0 items-center" aria-hidden>
      {urls.map((url, index) => (
        <img
          key={`${url}-${index}`}
          src={url}
          alt=""
          loading="lazy"
          className={cn(
            "size-5 rounded-full border-2 border-background object-cover",
            index > 0 && "-ml-2",
          )}
        />
      ))}
    </span>
  );
}

function CommunityBrowseCard({
  community,
  avatars,
  selected,
  onFocus,
}: {
  community: BrowseCommunity;
  avatars: string[];
  selected: boolean;
  onFocus: (community: BrowseCommunity) => void;
}) {
  const { t, locale } = useI18n();
  const hasAnchor = community.lat != null && community.lng != null;
  const state =
    community.liveNow > 0
      ? { label: t("map.browseLiveNow", { count: community.liveNow }), tone: "live" as const }
      : community.nextEvent
        ? {
            label: formatShareWhen(community.nextEvent.starts_at),
            tone: "social" as const,
          }
        : null;

  return (
    <article
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-border/60 bg-card/70 p-2 transition-shadow duration-200",
        selected && "border-violet/60 shadow-glow-social",
      )}
    >
      <Link
        to={community.slug ? "/c/$slug" : "/community/$communityId"}
        params={
          community.slug
            ? ({ slug: community.slug } as never)
            : ({ communityId: community.id } as never)
        }
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span className="bg-gradient-live grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl">
          {community.cover_url ? (
            <img
              src={community.cover_url}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
          ) : (
            <Users className="size-5 text-live-foreground" aria-hidden />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{community.name}</span>
            {community.relation ? (
              <span className="text-violet shrink-0 text-[0.6rem] font-semibold tracking-wide uppercase">
                {relationLabel(community.relation, t)}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {[
              community.category ? categoryLabel(community.category) : null,
              memberCountLabel(community.member_count, locale),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="mt-1 flex items-center gap-2">
            <AvatarStack urls={avatars} />
            {state ? (
              <span
                className={cn(
                  "flex items-center gap-1 text-[0.65rem] font-semibold",
                  state.tone === "live" ? "text-live" : "text-social",
                )}
              >
                {state.tone === "live" ? (
                  <Radio className="size-3" aria-hidden />
                ) : (
                  <span className="bg-social size-1.5 rounded-full" aria-hidden />
                )}
                {state.label}
              </span>
            ) : null}
          </span>
        </span>
      </Link>

      <div className="flex shrink-0 flex-col items-end gap-1">
        <CommunityActions
          communityId={community.id}
          compact
          teaser={{
            member_count: community.member_count,
            category: community.category,
            description: community.description,
            join_policy: community.join_policy,
            discoverability: community.discoverability,
          }}
        />
        {hasAnchor ? (
          <button
            type="button"
            onClick={() => onFocus(community)}
            className="text-violet flex items-center gap-1 text-[0.65rem] font-semibold"
          >
            <MapPin className="size-3" aria-hidden />
            {t("map.browseShowOnMap")}
          </button>
        ) : null}
      </div>
    </article>
  );
}

export function CommunityBrowseSheet({
  scope,
  onScopeChange,
  communities,
  loading,
  selectedId,
  onFocus,
}: {
  scope: "mine" | "city";
  onScopeChange: (scope: "mine" | "city") => void;
  communities: BrowseCommunity[];
  loading: boolean;
  selectedId: string | null;
  onFocus: (community: BrowseCommunity) => void;
}) {
  const { t } = useI18n();
  const [snap, setSnap] = useState<SnapId>("half");
  const drag = useRef<{ startY: number; startSnap: SnapId } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const ids = useMemo(() => communities.slice(0, 12).map((c) => c.id), [communities]);
  const avatars = useMemberAvatars(ids);

  // A marker tap must reveal its card even from the collapsed peek.
  useEffect(() => {
    if (!selectedId) return;
    setSnap((current) => (current === "peek" ? "half" : current));
    const node = listRef.current?.querySelector<HTMLElement>(`[data-community="${selectedId}"]`);
    node?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  const height = `calc((100dvh - env(safe-area-inset-bottom)) * ${SNAPS[snap]})`;

  return (
    <section
      aria-label={t("map.browseTitle")}
      style={{ height }}
      className="glass pointer-events-auto absolute inset-x-2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 flex flex-col overflow-hidden rounded-3xl transition-[height] duration-300"
    >
      <div
        role="separator"
        aria-label={t("map.browseDrag")}
        className="shrink-0 cursor-grab touch-none px-4 pt-2 pb-1"
        onPointerDown={(event) => {
          drag.current = { startY: event.clientY, startSnap: snap };
          (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
        }}
        onPointerUp={(event) => {
          const start = drag.current;
          drag.current = null;
          if (!start) return;
          const delta = event.clientY - start.startY;
          const order: SnapId[] = ["peek", "half", "full"];
          const index = order.indexOf(start.startSnap);
          if (delta < -40) setSnap(order[Math.min(order.length - 1, index + 1)]);
          else if (delta > 40) setSnap(order[Math.max(0, index - 1)]);
        }}
      >
        <span className="mx-auto block h-1.5 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
      </div>

      <div className="shrink-0 space-y-2 px-3 pb-2">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
            {scope === "mine" ? t("map.browseMineTitle") : t("map.browseCityTitle")}
          </h2>
          <div className="flex shrink-0 gap-1 rounded-full bg-muted/60 p-0.5">
            {(["mine", "city"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={scope === id}
                onClick={() => onScopeChange(id)}
                className={cn(
                  "rounded-full px-3 py-1 text-[0.7rem] font-semibold transition-all duration-200",
                  scope === id ? "chip-selected" : "text-muted-foreground",
                )}
              >
                {id === "mine" ? t("map.browseForMe") : t("map.browseInCity")}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 pb-3">
        {loading ? (
          <>
            <Skeleton className="h-[4.5rem] w-full rounded-2xl" />
            <Skeleton className="h-[4.5rem] w-full rounded-2xl" />
          </>
        ) : communities.length ? (
          communities.map((community) => (
            <div key={community.id} data-community={community.id}>
              <CommunityBrowseCard
                community={community}
                avatars={avatars.data?.get(community.id) ?? []}
                selected={selectedId === community.id}
                onFocus={onFocus}
              />
            </div>
          ))
        ) : (
          <div className="rounded-2xl border border-border/60 bg-card/70 p-4 text-center">
            <p className="text-sm font-semibold">{t("map.browseEmptyTitle")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("map.browseEmptyBody")}</p>
            <Button
              size="sm"
              className="mt-3"
              onClick={() => openCreate({ intent: "community" })}
            >
              <Plus className="size-4" aria-hidden />
              {t("map.browseEmptyCta")}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
