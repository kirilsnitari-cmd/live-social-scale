import { useState } from "react";
import { Phone, MapPin, Layers, Clock } from "lucide-react";
import type { MapMarker } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const TIME_SLOTS = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"];

export function CourtDetails({ marker }: { marker: MapMarker }) {
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const count = marker.courtCount;
  const phone = marker.phone;

  const handleRequest = () => {
    if (!selectedTime) return;
    setRequested(true);
    // Later: send booking request to club / create intent
    console.log("Booking request", { court: marker.title, time: selectedTime });
  };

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

      {/* Time selection */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <Clock className="size-4 text-social" />
          <span className="font-medium">Выберите время</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TIME_SLOTS.map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => {
                setSelectedTime(slot);
                setRequested(false);
              }}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs transition-colors",
                selectedTime === slot
                  ? "bg-social text-white"
                  : "bg-background/60 text-muted-foreground hover:bg-background",
              )}
            >
              {slot}
            </button>
          ))}
        </div>
        {selectedTime && !requested && (
          <Button size="sm" className="w-full" onClick={handleRequest}>
            Запросить {selectedTime}
          </Button>
        )}
        {requested && (
          <p className="text-xs text-social">Запрос на {selectedTime} отправлен в клуб</p>
        )}
      </div>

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
