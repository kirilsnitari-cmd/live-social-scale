import type { LucideIcon } from "lucide-react";
import { CalendarCheck, CalendarHeart, Map, Search, User } from "lucide-react";

export type NavItem = {
  to: string;
  /** i18n key — resolved at render time so the tab bar follows the locale. */
  labelKey: string;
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
  { to: "/", labelKey: "nav.map", icon: Map, accent: "social" },
  { to: "/communities", labelKey: "nav.discover", icon: Search, accent: "social" },
  {
    to: "/meetings",
    labelKey: "nav.meetings",
    icon: CalendarCheck,
    accent: "live",
    requiresAuth: true,
  },
  { to: "/profile", labelKey: "nav.profile", icon: User, accent: "live", requiresAuth: true },
];

/** Center "+" action — entry point into the Live Status flow. */
export const liveAction = {
  to: "/live",
  labelKey: "nav.goLive",
  icon: CalendarHeart,
};
