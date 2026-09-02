import type { LucideIcon } from "lucide-react";
import { CalendarCheck, CalendarHeart, Compass, Map, User } from "lucide-react";

export type NavItem = {
  to: string;
  /** i18n key — resolved at render time so the tab bar follows the locale. */
  labelKey: string;
  icon: LucideIcon;
  /** Accent used for the active state — LIVE pink, community violet, social blue. */
  accent: "live" | "social" | "violet";
  requiresAuth?: boolean;
};

/**
 * Single navigation registry — canonical five-slot bar:
 * Map · Discover · + · Meetings · Profile. The center "+" is rendered by
 * BottomNav as the emphasized middle slot (not a separate floating FAB).
 */
export const primaryNav: NavItem[] = [
  { to: "/", labelKey: "nav.map", icon: Map, accent: "social" },
  { to: "/communities", labelKey: "nav.discover", icon: Compass, accent: "social" },
  {
    to: "/meetings",
    labelKey: "nav.meetings",
    icon: CalendarCheck,
    accent: "violet",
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
