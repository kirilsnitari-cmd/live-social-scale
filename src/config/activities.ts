import type { LucideIcon } from "lucide-react";
import {
  Briefcase,
  Coffee,
  Dumbbell,
  Footprints,
  Music,
  Palette,
  PartyPopper,
  Users,
} from "lucide-react";

export type Scenario = { id: string; label: string; hint: string };

export type Activity = {
  id: string;
  label: string;
  icon: LucideIcon;
  accent: "live" | "social";
  scenarios: Scenario[];
};

const common: Scenario[] = [
  { id: "partner", label: "Ищу компанию", hint: "Найти человека рядом" },
  { id: "now", label: "Уже здесь", hint: "Занимаюсь прямо сейчас" },
  { id: "plan", label: "Планирую", hint: "Соберусь в ближайшее время" },
];

/** Activity catalog for the Live Status flow. Add a module here — flow picks it up. */
export const activities: Activity[] = [
  {
    id: "tennis",
    label: "Теннис",
    icon: Dumbbell,
    accent: "live",
    scenarios: [
      { id: "partner", label: "Ищу партнёра", hint: "Нужен человек на игру" },
      { id: "now", label: "Играю сейчас", hint: "Уже на корте" },
      { id: "training", label: "Тренировка", hint: "Отрабатываю технику" },
      { id: "coaching", label: "Тренирую", hint: "Готов дать урок" },
    ],
  },
  {
    id: "coffee",
    label: "Кофе",
    icon: Coffee,
    accent: "social",
    scenarios: [
      { id: "partner", label: "Ищу компанию", hint: "Кофе вдвоём лучше" },
      { id: "now", label: "Сижу в кафе", hint: "Присоединяйтесь" },
      { id: "work", label: "Работаю за кофе", hint: "Тихая компания welcome" },
    ],
  },
  {
    id: "networking",
    label: "Нетворкинг",
    icon: Briefcase,
    accent: "social",
    scenarios: [
      { id: "partner", label: "Открыт к знакомству", hint: "Обменяться идеями" },
      { id: "pitch", label: "Ищу партнёров", hint: "Проект или стартап" },
      { id: "mentor", label: "Готов помочь", hint: "Менторство и советы" },
    ],
  },
  {
    id: "running",
    label: "Бег",
    icon: Footprints,
    accent: "live",
    scenarios: [
      { id: "partner", label: "Ищу пару на пробежку", hint: "Темп любой" },
      { id: "now", label: "Бегу сейчас", hint: "Присоединяйтесь по пути" },
      { id: "plan", label: "Планирую пробежку", hint: "Соберу компанию" },
    ],
  },
  {
    id: "nightlife",
    label: "Вечер",
    icon: PartyPopper,
    accent: "live",
    scenarios: common,
  },
  { id: "music", label: "Музыка", icon: Music, accent: "social", scenarios: common },
  { id: "art", label: "Искусство", icon: Palette, accent: "social", scenarios: common },
  { id: "community", label: "Сообщество", icon: Users, accent: "social", scenarios: common },
];

export const durations = [
  { id: "30", label: "30 мин", minutes: 30 },
  { id: "60", label: "1 час", minutes: 60 },
  { id: "120", label: "2 часа", minutes: 120 },
  { id: "240", label: "Пока я здесь", minutes: 240 },
];

export const visibilities = [
  { id: "public", label: "Все", hint: "Виден всем рядом" },
  { id: "friends", label: "Друзья", hint: "Только мои контакты" },
  { id: "community", label: "Сообщество", hint: "Участники сообщества" },
];

export function findActivity(id: string | null | undefined) {
  return activities.find((a) => a.id === id) ?? null;
}
