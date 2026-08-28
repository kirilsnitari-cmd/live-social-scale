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

import { tSys } from "@/i18n";

export type Scenario = { id: string; label: string; hint: string };

export type Activity = {
  id: string;
  label: string;
  icon: LucideIcon;
  accent: "live" | "social";
  scenarios: Scenario[];
};

/** Scenario ids stay stable; label/hint resolve against the active locale. */
function scenario(group: string, id: string): Scenario {
  const base = `catalog.scenario.${group}_${id}`;
  return Object.defineProperties({ id } as Scenario, {
    label: { get: () => tSys(`${base}.label`), enumerable: true },
    hint: { get: () => tSys(`${base}.hint`), enumerable: true },
  });
}

const common: Scenario[] = [
  scenario("common", "partner"),
  scenario("common", "now"),
  scenario("common", "plan"),
];

function activity(
  id: string,
  icon: LucideIcon,
  accent: "live" | "social",
  scenarios: Scenario[],
): Activity {
  return Object.defineProperty({ id, icon, accent, scenarios } as Activity, "label", {
    get: () => tSys(`catalog.activity.${id}`),
    enumerable: true,
  });
}

/** Activity catalog for the Live Status flow. Add a module here — flow picks it up. */
export const activities: Activity[] = [
  activity("tennis", Dumbbell, "live", [
    scenario("tennis", "partner"),
    scenario("tennis", "now"),
    scenario("tennis", "training"),
    scenario("tennis", "coaching"),
  ]),
  activity("coffee", Coffee, "social", [
    scenario("coffee", "partner"),
    scenario("coffee", "now"),
    scenario("coffee", "work"),
  ]),
  activity("networking", Briefcase, "social", [
    scenario("networking", "partner"),
    scenario("networking", "pitch"),
    scenario("networking", "mentor"),
  ]),
  activity("running", Footprints, "live", [
    scenario("running", "partner"),
    scenario("running", "now"),
    scenario("running", "plan"),
  ]),
  activity("nightlife", PartyPopper, "live", common),
  activity("music", Music, "social", common),
  activity("art", Palette, "social", common),
  activity("community", Users, "social", common),
];

export const durations = (["60", "120", "240"] as const).map((id) =>
  Object.defineProperty({ id, minutes: Number(id) }, "label", {
    get: () => tSys(`catalog.duration.${id}`),
    enumerable: true,
  }),
) as { id: string; label: string; minutes: number }[];

export const visibilities = (["public", "friends", "community"] as const).map((id) =>
  Object.defineProperties({ id }, {
    label: { get: () => tSys(`catalog.visibility.${id}.label`), enumerable: true },
    hint: { get: () => tSys(`catalog.visibility.${id}.hint`), enumerable: true },
  }),
) as { id: string; label: string; hint: string }[];

export function findActivity(id: string | null | undefined) {
  return activities.find((a) => a.id === id) ?? null;
}
