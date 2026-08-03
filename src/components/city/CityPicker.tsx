import { useEffect, useMemo, useState } from "react";
import { Loader2, MapPin, Navigation } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { useCity } from "@/lib/city";
import { searchCities, type CitySuggestion } from "@/lib/geocode";

/**
 * Manual city selection. Opened from the map header or automatically when the
 * app has no city yet and device location is unavailable.
 */
export function CityPicker({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useI18n();
  const { status, select, detect } = useCity();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CitySuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const found = await searchCities(trimmed);
        if (active) setResults(found);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setSearching(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const hint = useMemo(() => {
    if (status === "denied") return t("city.locationDenied");
    if (status === "unavailable") return t("city.locationUnavailable");
    return null;
  }, [status, t]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle>{t("city.chooseCity")}</DialogTitle>
          <DialogDescription>{t("city.chooseCityBody")}</DialogDescription>
        </DialogHeader>

        <Button
          variant="glass"
          className="w-full justify-start gap-2"
          disabled={status === "detecting"}
          onClick={async () => {
            setError(null);
            const city = await detect();
            if (city) onOpenChange(false);
            else setError(t("city.locationUnavailable"));
          }}
        >
          {status === "detecting" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Navigation className="size-4 text-live" aria-hidden />
          )}
          {t("city.useMyLocation")}
        </Button>

        {error ?? hint ? (
          <p className="text-xs text-muted-foreground">{error ?? hint}</p>
        ) : null}

        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("city.searchPlaceholder")}
          aria-label={t("city.searchPlaceholder")}
        />

        <div className="max-h-64 space-y-1 overflow-y-auto">
          {searching ? (
            <p className="px-1 py-2 text-xs text-muted-foreground">{t("common.loading")}</p>
          ) : null}
          {!searching && query.trim().length >= 2 && results.length === 0 ? (
            <p className="px-1 py-2 text-xs text-muted-foreground">{t("city.noResults")}</p>
          ) : null}
          {results.map((suggestion) => (
            <button
              key={suggestion.id}
              type="button"
              className="flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-sm hover:bg-muted/40"
              onClick={() => {
                select(suggestion);
                onOpenChange(false);
              }}
            >
              <MapPin className="size-4 shrink-0 text-social" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate font-medium">{suggestion.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {suggestion.label}
                </span>
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
