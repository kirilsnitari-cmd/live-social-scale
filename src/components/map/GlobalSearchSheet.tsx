/**
 * Global search overlay above the Map.
 *
 * There is exactly one search in LiveSocial and it belongs to the Map, so this
 * is an overlay, not a route: the map stays behind it, and closing it restores
 * the map state untouched. Results are grouped by category and every row opens
 * the canonical destination for that entity; "Show on map" is offered only when
 * the entity really has coordinates.
 */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, MapPin, Search, X } from "lucide-react";

import { EntityThumb } from "@/components/ui/entity";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { useGlobalSearch, type SearchHit, type SearchKind } from "@/lib/global-search";
import { cn } from "@/lib/utils";

const order: SearchKind[] = ["community", "event", "person", "place"];

const groupTitle: Record<SearchKind, string> = {
  community: "search.groupCommunities",
  event: "search.groupEvents",
  person: "search.groupPeople",
  place: "search.groupPlaces",
};

const thumbKind: Record<SearchKind, "community" | "event" | "place" | "live"> = {
  community: "community",
  event: "event",
  person: "live",
  place: "place",
};

const thumbAccent: Record<SearchKind, "violet" | "social" | "live" | "mint"> = {
  community: "violet",
  event: "social",
  person: "live",
  place: "mint",
};

export function GlobalSearchSheet({
  open,
  onClose,
  cityName,
  center,
  /** Active map layer — a matching layer is shown first, never exclusively. */
  layer,
  onShowOnMap,
}: {
  open: boolean;
  onClose: () => void;
  cityName?: string | null;
  center?: { lat: number; lng: number } | null;
  layer: string;
  onShowOnMap: (hit: SearchHit) => void;
}) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const search = useGlobalSearch({
    query,
    cityName,
    center,
    userId: user?.id ?? null,
    locale,
    t,
  });

  // Filter/search coordination: the selected layer only reorders the groups.
  const groups = useMemo(() => {
    const preferred: SearchKind | null =
      layer === "communities"
        ? "community"
        : layer === "events"
          ? "event"
          : layer === "people" || layer === "now"
            ? "person"
            : layer === "places"
              ? "place"
              : null;
    const sorted = preferred ? [preferred, ...order.filter((k) => k !== preferred)] : order;
    return sorted
      .map((kind) => ({ kind, hits: search.results[kind] }))
      .filter((group) => group.hits.length > 0);
  }, [layer, search.results]);

  if (!open) return null;

  return (
    <div className="pointer-events-auto absolute inset-x-0 top-0 z-40 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="surface-float rounded-3xl px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("search.placeholder")}
            aria-label={t("search.placeholder")}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {search.isLoading ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
          ) : null}
          <button
            type="button"
            aria-label={t("map.closeSearch")}
            className="grid size-8 shrink-0 place-items-center rounded-xl text-muted-foreground"
            onClick={() => {
              setQuery("");
              onClose();
            }}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      {search.enabled ? (
        <div className="surface-float mt-2 max-h-[62dvh] overflow-y-auto rounded-3xl p-2">
          {groups.length ? (
            <div className="space-y-3">
              {groups.map((group) => (
                <section key={group.kind} className="result-in">
                  <h2 className="px-3 pt-1 pb-1.5 text-[0.6rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                    {t(groupTitle[group.kind])}
                  </h2>
                  <div className="space-y-0.5">
                    {group.hits.map((hit) => (
                      <ResultRow
                        key={`${hit.kind}-${hit.id}`}
                        hit={hit}
                        onClose={onClose}
                        onShowOnMap={onShowOnMap}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : search.isLoading ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">{t("search.searching")}</p>
          ) : (
            <div className="space-y-1 px-3 py-3">
              <p className="text-sm font-semibold">
                {t("map.noResultsFor", { query: query.trim() })}
              </p>
              <p className="text-xs text-muted-foreground">{t("search.emptyBody")}</p>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-2 px-4 text-xs text-muted-foreground">{t("search.hint")}</p>
      )}
    </div>
  );
}

/** One row, one primary destination. "Show on map" stays a quiet secondary. */
function ResultRow({
  hit,
  onClose,
  onShowOnMap,
}: {
  hit: SearchHit;
  onClose: () => void;
  onShowOnMap: (hit: SearchHit) => void;
}) {
  const { t } = useI18n();
  const hasPoint = hit.lat != null && hit.lng != null;

  const body = (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <EntityThumb
        src={hit.image}
        kind={thumbKind[hit.kind]}
        accent={thumbAccent[hit.kind]}
        size="sm"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold">{hit.title}</span>
          {hit.live ? <span className="bg-live size-1.5 rounded-full" aria-hidden /> : null}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{hit.subtitle}</span>
      </span>
    </span>
  );

  const rowClass = "press flex min-w-0 flex-1 items-center rounded-2xl px-3 py-2 text-left";

  return (
    <div className="flex items-center gap-1">
      {hit.kind === "community" ? (
        <Link
          to={hit.slug ? "/c/$slug" : "/community/$communityId"}
          params={hit.slug ? { slug: hit.slug } : { communityId: hit.id }}
          className={rowClass}
          onClick={onClose}
        >
          {body}
        </Link>
      ) : hit.kind === "event" && hit.external ? (
        <Link
          to="/x/$externalId"
          params={{ externalId: hit.id }}
          className={rowClass}
          onClick={onClose}
        >
          {body}
        </Link>
      ) : hit.kind === "event" ? (
        <Link
          to="/event/$eventId"
          params={{ eventId: hit.id }}
          className={rowClass}
          onClick={onClose}
        >
          {body}
        </Link>
      ) : (
        <button type="button" className={rowClass} onClick={() => onShowOnMap(hit)}>
          {body}
        </button>
      )}

      {hasPoint && hit.kind !== "person" && hit.kind !== "place" ? (
        <button
          type="button"
          aria-label={t("search.showOnMap")}
          title={t("search.showOnMap")}
          className={cn("press grid size-9 shrink-0 place-items-center rounded-xl")}
          onClick={() => onShowOnMap(hit)}
        >
          <MapPin className="size-4 text-muted-foreground" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
