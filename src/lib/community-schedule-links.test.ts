import { describe, expect, it } from "vitest";
import { announcementId, dayKey, scheduleLink } from "./community-schedule-links";

describe("community links and calendar", () => {
  it("keeps the community and unrelated parameters in a stable schedule link", () => {
    const link = scheduleLink("https://livesocial.app/c/yoga?ref=anna&view=old");
    expect(link).toBe("https://livesocial.app/c/yoga?ref=anna&view=schedule");
    expect(scheduleLink(link)).toBe(link);
  });
  it("finds both a broadcast and its helper response", () => {
    const id = "a1111111-2222-3333-4444-555555555555";
    expect(announcementId(`announcement:${id}`)).toBe(id);
    expect(announcementId(`announcement:${id}:help:user`)).toBe(id);
  });
  it.each([
    null,
    undefined,
    "old-announcement",
    "announcement:bad",
    "announcement:a1111111-2222-3333-4444-555555555555x",
    "event-reminder:a1111111-2222-3333-4444-555555555555",
  ])("rejects invalid or unrelated dedupe keys: %s", (value) => {
    expect(announcementId(value)).toBeNull();
  });
  it("groups Cyprus dates at local midnight in summer and winter", () => {
    expect(dayKey("2026-07-05T21:30:00Z", "Asia/Nicosia")).toBe("2026-07-06");
    expect(dayKey("2026-12-05T21:30:00Z", "Asia/Nicosia")).toBe("2026-12-05");
    expect(dayKey("2026-12-05T22:30:00Z", "Asia/Nicosia")).toBe("2026-12-06");
  });
});
