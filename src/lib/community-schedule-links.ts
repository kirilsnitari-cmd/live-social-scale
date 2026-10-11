export function scheduleLink(baseUrl: string) {
  const url = new URL(baseUrl);
  url.searchParams.set("view", "schedule");
  return url.href;
}
export function announcementId(dedupe: string | null | undefined) {
  return (
    dedupe?.match(
      /^announcement:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?::|$)/i,
    )?.[1] ?? null
  );
}
export function dayKey(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const value = (name: string) => parts.find((p) => p.type === name)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}
