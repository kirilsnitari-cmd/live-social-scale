import { Phone, MapPin, Layers } from "lucide-react";
import type { MapMarker } from "@/lib/geo";
import { cn } from "@/lib/utils";

export function CourtDetails({ marker }: { marker: MapMarker }) {
  const count = marker.courtCount;
  const phone = marker.phone;

  return (
    <div className="space-y-3 rounded-2xl bg-muted/30 p-3">
      {/* Court count — primary info */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <Layers className="size-4 text-social" />
          <span className="font-medium">Корты</span>
        </div>
        <span className="text-lg font-semibold tabular-nums">
          {count != null ? count : "—"}
        </span>
      </div>

      {/* Surface / type */}
      {(marker.surface || marker.indoor != null) && (
        <div className="text-xs text-muted-foreground">
          {[
            marker.surface && marker.surface.charAt(0).toUpperCase() + marker.surface.slice(1),
            marker.indoor && marker.outdoor ? "Крытые + открытые" : marker.indoor ? "Крытые" : marker.outdoor ? "Открытые" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      )}

      {/* Phone for booking — prominent */}
      {phone ? (
        <a
          href={`tel:${phone.replace(/[^\d+]/g, "")}`}
          className={cn(
            "flex items-center justify-between rounded-xl bg-social/10 px-3 py-2.5 text-sm font-medium text-social transition-colors hover:bg-social/20",
          )}
        >
          <span className="flex items-center gap-2">
            <Phone className="size-4" />
            Позвонить для брони
          </span>
          <span className="tabular-nums">{phone}</span>
        </a>
      ) : (
        <div className="text-xs text-muted-foreground">Телефон для брони не указан</div>
      )}

      {marker.notes ? (
        <p className="text-xs text-muted-foreground leading-relaxed">{marker.notes}</p>
      ) : null}

      {marker.intention ? (
        <div className="flex items-start gap-2 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0 mt-0.5" />
          <span>{marker.intention}</span>
        </div>
      ) : null}
    </div>
  );
}
