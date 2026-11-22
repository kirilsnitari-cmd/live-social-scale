import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import type { MapMarker } from "@/lib/geo";

// Source URLs and pavilion coordinates verified against the public VDNH pages.
const listings = [
  {
    id: "3677",
    title: "Программа «Охотники за погодой»",
    venue: "Павильон №34. Центр «Космонавтика и авиация»",
    lat: 55.83489744,
    lng: 37.62209916,
  },
  {
    id: "3897",
    title: "Обзорные экскурсии по выставке «Искусство сцены. Академическая живопись»",
    venue: "Павильон №1 «Центральный»",
    lat: 55.8285299,
    lng: 37.63402382,
  },
  {
    id: "4245",
    title: "Выставка «Фактуры света»",
    venue: "Павильон №68. Выставочно-торговый центр Республики Армения",
    lat: 55.8307158,
    lng: 37.63337517,
    end: "2026-12-18T00:00:00+03:00",
  },
];

export function vdnhMarkers(now: number): MapMarker[] {
  return listings
    .filter(listing => !listing.end || now < Date.parse(listing.end))
    .map(listing => ({
      id: `vdnh:${listing.id}`,
      kind: "external",
      title: listing.title,
      activity: "ВДНХ",
      intention: listing.venue,
      lat: listing.lat,
      lng: listing.lng,
      accent: "social",
      externalSource: "vdnh",
    }));
}

export function VdnhListingSheet({ marker, onClose }: {
  marker: MapMarker;
  onClose: () => void;
}) {
  const listing = listings.find(item => marker.id === `vdnh:${item.id}`);
  if (!listing) return null;
  return (
    <Drawer open onOpenChange={open => { if (!open) onClose(); }}>
      <DrawerContent className="mx-auto max-w-lg space-y-3 px-5 pb-6">
        <DrawerTitle className="mt-4 text-lg">{listing.title}</DrawerTitle>
        <p className="text-sm text-muted-foreground">{listing.venue}</p>
        <a className="font-medium underline" href={`https://vdnh.ru/events/${listing.id}`}
          target="_blank" rel="noopener noreferrer">
          Расписание на сайте ВДНХ
        </a>
      </DrawerContent>
    </Drawer>
  );
}
