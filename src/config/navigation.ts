import type { LucideIcon } from "lucide-react";
import { CalendarHeart, HeartHandshake, Map, Search, User } from "lucide-react";

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Accent used for the active state — LIVE pink or SOCIAL blue. */
  accent: "live" | "social";
  requiresAuth?: boolean;
};

/**
 * Single navigation registry. New modules register here and appear
 * in the bottom tab bar without touching the shell.
 * The center Live action is rendered separately (see BottomNav).
 */
export const primaryNav: NavItem[] = [
  { to: "/", label: "Карта", icon: Map, accent: "social" },
  { to: "/communities", label: "Discover", icon: Search, accent: "social" },
  { to: "/meetings", label: "Встречи", icon: CalendarCheck, accent: "live", requiresAuth: true },
  { to: "/profile", label: "Профиль", icon: User, accent: "live", requiresAuth: true },
];

/** Center "+" action — entry point into the Live Status flow. */
export const liveAction = {
  to: "/live",
  label: "Live",
  icon: CalendarHeart,
};
