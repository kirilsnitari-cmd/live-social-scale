import { describe, expect, it } from "vitest";
import {
  companyAuthRedirect,
  companyDraft,
  externalEventEnd,
  validCompanyStart,
} from "../event-company";

const event = {
  starts_at: "2026-11-01T17:00:00Z",
  ends_at: "2026-11-03T21:00:00Z",
};
const now = Date.parse("2026-10-11T12:00:00Z");

describe("company meeting details", () => {
  it("does not infer a venue, pin or meeting time from the original listing", () => {
    const draft = companyDraft({ title: "Festival" }, "Go together");
    expect(draft).toEqual({
      name: "Go together: Festival",
      description: "",
      place: "",
      startsAt: "",
      endsAt: "",
    });
    expect(draft).not.toHaveProperty("lat");
    expect(draft).not.toHaveProperty("lng");
  });
  it("keeps long source titles within the existing name limit", () => {
    expect(companyDraft({ title: "A".repeat(200) }, "Идём вместе").name.length).toBe(80);
  });
  it("allows a future meetup before the start or during a multi-day event", () => {
    expect(validCompanyStart(event, new Date("2026-11-01T16:30:00Z"), now)).toBe(true);
    expect(validCompanyStart(event, new Date("2026-11-02T18:00:00Z"), now)).toBe(true);
  });
  it("rejects past times, exact end time, finished events and invalid dates", () => {
    expect(validCompanyStart(event, new Date(now), now)).toBe(false);
    expect(validCompanyStart(event, new Date(event.ends_at), now)).toBe(false);
    expect(validCompanyStart(event, new Date("2026-11-04T18:00:00Z"), now)).toBe(false);
    expect(validCompanyStart(event, new Date("invalid"), now)).toBe(false);
    expect(
      validCompanyStart(
        event,
        new Date("2026-11-02T18:00:00Z"),
        Date.parse("2026-11-04T00:00:00Z"),
      ),
    ).toBe(false);
  });
  it("uses the existing two-hour fallback for sources with no end", () => {
    expect(externalEventEnd({ starts_at: event.starts_at, ends_at: null })).toBe(
      Date.parse(event.starts_at) + 7_200_000,
    );
  });
  it("preserves create intent through authentication on the same event", () => {
    expect(companyAuthRedirect("6757afb8-4ce0-4826-8ebe-5125d8db1b52")).toBe(
      "/x/6757afb8-4ce0-4826-8ebe-5125d8db1b52?company=create",
    );
  });
});
