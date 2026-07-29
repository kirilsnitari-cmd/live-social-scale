import type { LucideIcon } from "lucide-react";
import { Compass, Map, Radio, Store, User } from "lucide-react";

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
 */
export const primaryNav: NavItem[] = [
  { to: "/", label: "Карта", icon: Map, accent: "social" },
  { to: "/communities", label: "Сообщества", icon: Compass, accent: "social" },
  { to: "/live", label: "Live", icon: Radio, accent: "live", requiresAuth: true },
  { to: "/places", label: "Места", icon: Store, accent: "social" },
  { to: "/profile", label: "Профиль", icon: User, accent: "live", requiresAuth: true },
];
