import type { LucideIcon } from "lucide-react";
import {
  Beer,
  BookOpen,
  Briefcase,
  Coffee,
  Dumbbell,
  Footprints,
  Gamepad2,
  Flower2,
  Sparkles,
  Trophy,
  Waves,
} from "lucide-react";

export type LiveActivity = {
  id: string;
  label: string;
  icon: LucideIcon;
  accent: "live" | "social";
};

/** Activity catalog for the "Go Live" sheet — add an entry and it appears. */
export const liveActivities: LiveActivity[] = [
  { id: "coffee", label: "Кофе", icon: Coffee, accent: "social" },
  { id: "run", label: "Бег", icon: Footprints, accent: "live" },
  { id: "tennis", label: "Теннис", icon: Trophy, accent: "live" },
  { id: "drinks", label: "Напитки", icon: Beer, accent: "live" },
  { id: "walk", label: "Прогулка", icon: Footprints, accent: "social" },
  { id: "coworking", label: "Коворкинг", icon: Briefcase, accent: "social" },
  { id: "yoga", label: "Йога", icon: Flower2, accent: "social" },
  { id: "beach", label: "Пляж", icon: Waves, accent: "social" },
  { id: "books", label: "Книги", icon: BookOpen, accent: "social" },
  { id: "gaming", label: "Игры", icon: Gamepad2, accent: "live" },
  { id: "other", label: "Другое", icon: Sparkles, accent: "live" },
];

/** Hard cap for any live check-in, including "until I stop". */
export const LIVE_MAX_MINUTES = 12 * 60;

export const liveDurations = [
  { id: "15", label: "15 мин", minutes: 15 },
  { id: "30", label: "30 мин", minutes: 30 },
  { id: "60", label: "1 час", minutes: 60 },
  { id: "120", label: "2 часа", minutes: 120 },
  { id: "until", label: "Пока не остановлю", minutes: LIVE_MAX_MINUTES },
];


export const liveRadii = [
  { id: "500", label: "500 м", meters: 500, hint: "Только совсем рядом" },
  { id: "1500", label: "1,5 км", meters: 1500, hint: "Район вокруг вас" },
  { id: "3000", label: "3 км", meters: 3000, hint: "Весь центр города" },
];

export const NOTE_MAX = 80;

export function findLiveActivity(id: string | null | undefined) {
  return liveActivities.find((a) => a.id === id) ?? null;
}

export const communityCategories = [
  "Спорт",
  "Стартапы",
  "Творчество",
  "Музыка",
  "Еда",
  "Путешествия",
  "Технологии",
  "Здоровье",
];

export const placeCategories = [
  "Кафе",
  "Бар",
  "Ресторан",
  "Коворкинг",
  "Спорт",
  "Студия",
  "Магазин",
  "Другое",
];
