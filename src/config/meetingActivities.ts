/**
 * Activity catalog for the meeting flow.
 *
 * Live Social optimises for real-life meetings: after a mutual Hi the next
 * step is never "open a chat" but "pick what we do together". The chosen
 * activity is encoded into the meeting label so every surface — invitation,
 * meeting card, history — can render it back.
 */
import type { LucideIcon } from "lucide-react";
import { Beer, CalendarHeart, Coffee, Footprints, Trophy, Waves } from "lucide-react";

import { tSys } from "@/i18n";

export type MeetingActivity = {
  id: string;
  label: string;
  emoji: string;
  icon: LucideIcon;
  accent: "live" | "social";
  /** Default place suggestion shown as an input placeholder. */
  placeHint: string;
};

function meeting(
  id: string,
  emoji: string,
  icon: LucideIcon,
  accent: "live" | "social",
  placeHint: string,
): MeetingActivity {
  return Object.defineProperty({ id, emoji, icon, accent, placeHint } as MeetingActivity, "label", {
    get: () => tSys(`catalog.meeting.${id}`),
    enumerable: true,
  });
}

export const meetingActivities: MeetingActivity[] = [
  meeting("coffee", "\u2615", Coffee, "social", "Starbucks Molos"),
  meeting("drink", "\ud83c\udf7a", Beer, "live", "Bar Anexartisias"),
  meeting("walk", "\ud83d\udeb6", Footprints, "social", "Molos promenade"),
  meeting("tennis", "\ud83c\udfbe", Trophy, "live", "Limassol Sporting courts"),
  meeting("beach", "\ud83c\udfd6", Waves, "social", "Dasoudi Beach"),
  meeting("event", "\ud83c\udf89", CalendarHeart, "live", "Startup Meetup"),
];

const SEPARATOR = " · ";

export function findMeetingActivity(id: string | null | undefined) {
  return meetingActivities.find((a) => a.id === id) ?? null;
}

/** Encode activity + place into the single `meeting_label` column. */
export function buildMeetingLabel(activityId: string, place: string): string {
  const activity = findMeetingActivity(activityId);
  const name = activity ? `${activity.emoji} ${activity.label}` : tSys("catalog.meeting.fallback");
  const trimmed = place.trim();
  return (trimmed ? `${name}${SEPARATOR}${trimmed}` : name).slice(0, 160);
}

/** Decode a stored meeting label back into activity + place. */
export function parseMeetingLabel(label: string | null | undefined): {
  activity: MeetingActivity | null;
  title: string;
  place: string | null;
} {
  if (!label) return { activity: null, title: tSys("catalog.meeting.fallback"), place: null };
  const activity = meetingActivities.find((a) => label.startsWith(a.emoji)) ?? null;
  const [head, ...rest] = label.split(SEPARATOR);
  const place = rest.join(SEPARATOR).trim() || null;
  return { activity, title: activity ? activity.label : head.trim(), place };
}
