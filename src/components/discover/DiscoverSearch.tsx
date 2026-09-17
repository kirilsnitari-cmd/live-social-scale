/**
 * Universal search at the top of Discover.
 *
 * Same single search engine the Map uses (`useGlobalSearch`) — existing
 * entities only: Live people (through their current intention), events,
 * communities, places. Inactive profiles are never listed, because people only
 * enter the index through an allowed Live row.
 */
import { Link } from "@tanstack/react-router";
import { Loader2, Search } from "lucide-react";

import { EntityThumb } from "@/components/ui/entity";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { useGlobalSearch, type SearchHit, type SearchKind } from "@/lib/global-search";

const order: SearchKind[] = ["event", "person", "community", "place"];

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

export function DiscoverSearch({
  query,
  onQueryChange,
  cityName,
  center,
  onExternalOpen,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  cityName?: string | null;
  center?: { lat: number; lng: number } | null;
  onExternalOpen?: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const search = useGlobalSearch({
    query,
    cityName,
    center,
    userId: user?.id ?? null,
    locale,
    t,
  });

  const groups = order
    .map((kind) => ({ kind, hits: search.results[kind] }))
    .filter((group) => group.hits.length > 0);

  return (
    <div className="mt-1">
      <div className="surface-float flex items-center gap-3 rounded-2xl px-4 py-3">
        <Search className="size-5 shrink-0 text-soft-blue" aria-hidden />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={t("communities.discoverSearch")}
          aria-label={t("communities.discoverSearch")}
          className="min-w-0 flex-1 bg-transparent text-sm text-night-foreground outline-none placeholder:text-night-muted"
        />
        {search.isLoading ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        ) : null}
      </div>

      {search.enabled ? (
        <div className="surface-card mt-2 space-y-3 rounded-2xl p-2">
          {groups.length ? (
            groups.map((group) => (
              <section key={group.kind}>
                <h2 className="px-2 pb-1 text-[0.6rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                  {t(groupTitle[group.kind])}
                </h2>
                <div className="space-y-0.5">
                  {group.hits.map((hit) => (
                    <ResultRow
                      key={`${hit.kind}-${hit.id}`}
                      hit={hit}
                      onExternalOpen={onExternalOpen}
                    />
                  ))}
                </div>
              </section>
            ))
          ) : search.isLoading ? (
            <p className="px-3 py-3 text-sm text-muted-foreground">{t("search.searching")}</p>
          ) : (
            <div className="space-y-1 px-3 py-3">
              <p className="text-sm font-semibold">
                {t("map.noResultsFor", { query: query.trim() })}
              </p>
              <p className="text-xs text-muted-foreground">{t("search.emptyBody")}</p>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** One row, one destination. People stay approximate: they open the map layer. */
function ResultRow({ hit, onExternalOpen }: { hit: SearchHit; onExternalOpen?: (id: string) => void }) {
  const body = (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <EntityThumb
        src={hit.image}
        kind={thumbKind[hit.kind]}
        accent={thumbAccent[hit.kind]}
        seed={hit.title}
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

  const rowClass = "press flex min-w-0 items-center rounded-2xl px-2 py-2 text-left";

  if (hit.kind === "community")
    return (
      <Link
        to={hit.slug ? "/c/$slug" : "/community/$communityId"}
        params={hit.slug ? { slug: hit.slug } : { communityId: hit.id }}
        className={rowClass}
      >
        {body}
      </Link>
    );

  if (hit.kind === "event" && hit.external)
    return onExternalOpen ? (
      <button
        type="button"
        className={`${rowClass} w-full`}
        onClick={() => onExternalOpen(hit.id)}
      >
        {body}
      </button>
    ) : (
      <Link to="/x/$externalId" params={{ externalId: hit.id }} className={rowClass}>
        {body}
      </Link>
    );

  if (hit.kind === "event")
    return (
      <Link to="/event/$eventId" params={{ eventId: hit.id }} className={rowClass}>
        {body}
      </Link>
    );

  return (
    <Link
      to="/"
      search={{ layer: hit.kind === "person" ? "now" : "places" }}
      className={rowClass}
    >
      {body}
    </Link>
  );
}
