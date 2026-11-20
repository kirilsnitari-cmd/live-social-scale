import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import type { MapMarker } from "@/lib/geo";

type Session = { title: string; hall: string; start: string; url: string };
type Programme = { updated: string; sessions: Session[] };

export const venueMarker: MapMarker = {
  id: "preview:mmdm", kind: "external", title: "Дом музыки", activity: "Концерты",
  intention: "Космодамианская набережная, 52, стр. 8", accent: "social",
  lat: 55.733471, lng: 37.646559, externalSource: "mmdm",
};

const formatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
});

export function useMmdmProgramme(enabled: boolean) {
  return useQuery<Programme>({
    queryKey: ["preview", "mmdm", "programme"],
    enabled,
    refetchInterval: enabled ? 60_000 : false,
    queryFn: async () => {
      const response = await fetch("/test-map/mmdm.json", { cache: "no-store" });
      if (!response.ok) throw new Error("MMDM preview unavailable");
      const programme: Programme = await response.json();
      if (!Array.isArray(programme.sessions)) throw new Error("Invalid MMDM programme");
      return programme;
    },
  });
}

export function MmdmVenueSheet({ sessions, updated, onClose }: {
  sessions: Session[]; updated: string; onClose: () => void;
}) {
  const [hall, setHall] = useState("");
  const halls = [...new Set(sessions.map(s => s.hall))].sort();
  const selectedHall = halls.includes(hall) ? hall : "";
  return (
    <Drawer open onOpenChange={open => { if (!open) onClose(); }}>
      <DrawerContent className="mx-auto max-h-[80dvh] max-w-lg px-5 pb-6">
        <DrawerTitle className="mt-4 text-lg">Дом музыки</DrawerTitle>
        <p className="text-sm text-muted-foreground">{venueMarker.intention}</p>
        <p className="text-xs text-muted-foreground">Расписание на {formatter.format(new Date(updated))} МСК</p>
        <label className="my-3 flex items-center gap-3">Зал
          <select value={selectedHall} onChange={e => setHall(e.target.value)} className="rounded border bg-background p-2">
            <option value="">Все залы</option>
            {halls.map(h => <option key={h}>{h}</option>)}
          </select>
        </label>
        <ul className="overflow-y-auto" data-vaul-no-drag>
          {sessions.filter(s => !selectedHall || s.hall === selectedHall).map(s => (
            <li key={s.url} className="border-t py-3">
              <time dateTime={s.start} className="text-sm">{formatter.format(new Date(s.start))} МСК · {s.hall}</time>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="block font-medium underline">{s.title}</a>
            </li>
          ))}
        </ul>
      </DrawerContent>
    </Drawer>
  );
}
