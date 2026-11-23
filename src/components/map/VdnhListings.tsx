import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import type { MapMarker } from "@/lib/geo";

// Source URLs and pavilion coordinates verified against the public VDNH pages.
const listings = [
  {
    id: "3677",
    description: "Экскурсия о том, как метеорологи собирают данные и составляют прогнозы. Маршрут знакомит с метеостанцией ВДНХ и павильоном «Гидрометеорология».",
    schedule: "Вт и ср в 17:30, сб и вс в 13:00",
    price: "1 150 ₽, льготный билет — 800 ₽",
    image: "https://s3.vdnh.ru/vdnhru/cache/2026/07/27/923336fdae08549ba2f7a0d404ffd4171c132a3a.jpg/23e11c32fe32e4ae93ffc0bf84632a96.webp",
    title: "Программа «Охотники за погодой»",
    venue: "Павильон №34. Центр «Космонавтика и авиация»",
    lat: 55.83489744,
    lng: 37.62209916,
  },
  {
    id: "3897",
    description: "Экскурсия по выставке к 150-летию Союза театральных деятелей. В экспозиции представлены живопись, сценические костюмы и работы театральных художников.",
    schedule: "Вт–пт в 18:00 и 19:00, сб и вс в 11:30, 13:30, 15:30, 16:00 и 19:00",
    price: "400 ₽ за экскурсию, входной билет на выставку оплачивается отдельно",
    image: "https://s3.vdnh.ru/vdnhru/cache/2026/09/09/801d7f208d3f7ee2bf5a2e0e10c8f2c750b3fe7c.jpg/b53a6eb6bed09d7ec3d069b9be7ed54d.webp",
    title: "Обзорные экскурсии по выставке «Искусство сцены. Академическая живопись»",
    venue: "Павильон №1 «Центральный»",
    lat: 55.8285299,
    lng: 37.63402382,
  },
  {
    id: "4245",
    description: "Персональная выставка художника Юрия Григоряна. В работах художник исследует свет, цвет и связь с родными местами.",
    schedule: "17 ноября — 17 декабря 2026, ежедневно с 10:00 до 20:00",
    price: "Вход свободный",
    image: "https://s3.vdnh.ru/vdnhru/cache/2026/11/17/d51ca01d642c50ef283f88a58f0cf6d1a45100c4.jpg/309a33ec2fcafefb00fea6abaa9b2eab.webp",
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
      image: listing.image,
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
      <DrawerContent className="mx-auto max-h-[85dvh] max-w-lg px-5 pb-6">
        <div className="min-h-0 space-y-3 overflow-y-auto pb-2" data-vaul-no-drag>
          <DrawerTitle className="mt-4 text-lg">{listing.title}</DrawerTitle>
          <p className="text-sm text-muted-foreground">{listing.venue}</p>
          <img src={listing.image} alt="" loading="lazy" className="aspect-video w-full rounded-xl object-cover" />
          <p className="text-sm">{listing.description}</p>
          <dl className="grid gap-3 text-sm">
            <div><dt className="font-medium">Расписание · МСК</dt><dd>{listing.schedule}</dd></div>
            <div><dt className="font-medium">Вход</dt><dd>{listing.price}</dd></div>
          </dl>
          <a className="font-medium underline" href={`https://vdnh.ru/events/${listing.id}`}
            target="_blank" rel="noopener noreferrer">
            Расписание и билеты на сайте ВДНХ
          </a>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
