/**
 * Minimal HTML text helpers shared by the venue adapters.
 *
 * These are deliberately *helpers*, not a generic scraper: every source keeps
 * its own adapter with its own selectors, and only entity decoding / tag
 * stripping / month parsing is shared, because those rules are identical
 * everywhere and must never diverge.
 */

const ENTITIES: [RegExp, string][] = [
  [/&lt;/g, "<"],
  [/&gt;/g, ">"],
  [/&quot;/g, '"'],
  [/&#0?39;|&apos;|&#8217;|&#039;/g, "'"],
  [/&#8211;|&ndash;/g, "–"],
  [/&#8212;|&mdash;/g, "—"],
  [/&nbsp;/g, " "],
  [/&amp;/g, "&"],
];

export function decodeEntities(value: string): string {
  let out = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  for (const [pattern, replacement] of ENTITIES) out = out.replace(pattern, replacement);
  return out;
}

/** Tags out, entities decoded, whitespace collapsed. Empty string → null. */
export function textOf(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = decodeEntities(value)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|h\d)>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text : null;
}

/** Inner text of the first element carrying `data-hook="<hook>"` (Wix markup). */
export function hookText(html: string, hook: string): string | null {
  const open = new RegExp(`<([a-z0-9]+)[^>]*data-hook="${hook}"[^>]*>`, "i").exec(html);
  if (!open) return null;
  const start = open.index + open[0].length;
  const tag = open[1];
  const close = html.indexOf(`</${tag}>`, start);
  return textOf(html.slice(start, close === -1 ? start + 4000 : close));
}

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

/** "Sep" / "September" / "SEP" → 1-12, or null. */
export function monthNumber(name: string | null | undefined): number | null {
  if (!name) return null;
  const index = MONTHS.indexOf(name.trim().slice(0, 3).toLowerCase());
  return index === -1 ? null : index + 1;
}

/** "7PM", "7:30 PM", "19:00" → minutes since local midnight, or null. */
export function clockMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(value.trim());
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  const suffix = match[3]?.toLowerCase();
  if (suffix === "pm" && hour < 12) hour += 12;
  if (suffix === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

/** Drops obvious site furniture so titles stay readable. */
export function cleanTitle(value: string | null): string | null {
  const text = textOf(value);
  if (!text) return null;
  return text
    .replace(/\s*[|–-]\s*(limassol marina|limassol agora|agora|kesh(?: lounge)?)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}
