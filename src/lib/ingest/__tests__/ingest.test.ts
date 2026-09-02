/**
 * Guards the three rules that make imported listings trustworthy:
 * timezone correctness (Europe/Nicosia, not the server's zone), the quality
 * gate, and cross-source dedupe. Fixtures are trimmed real payload shapes,
 * so no test ever touches the network.
 */
import { describe, expect, it } from "vitest";
import {
  eventFingerprint,
  isLimassolScope,
  parseSourceLocalDate,
  passesQualityGate,
  sameEvent,
} from "../normalize.server";
import type { ExternalEventCandidate } from "../types";

function candidate(over: Partial<ExternalEventCandidate> = {}): ExternalEventCandidate {
  return {
    source: "visit_cyprus",
    sourceEventId: "1",
    sourceUrl: "https://www.visitcyprus.com/event/1",
    title: "Limassol Wine Festival",
    description: "Public open-air festival.",
    startsAt: "2026-09-20T17:00:00.000Z",
    endsAt: "2026-09-20T21:00:00.000Z",
    timezone: "Europe/Nicosia",
    isAllDay: false,
    venueName: "Municipal Garden",
    address: "Limassol",
    city: "Limassol",
    latitude: null,
    longitude: null,
    category: "festival",
    imageUrl: null,
    priceMin: null,
    priceMax: null,
    currency: null,
    isFree: true,
    sourceUpdatedAt: null,
    ...over,
  };
}

describe("timezone handling", () => {
  it("reads a local wall clock as Cyprus time, not server time", () => {
    // 20:00 in Limassol during summer (UTC+3) is 17:00 UTC.
    expect(parseSourceLocalDate("2026-09-20 20:00:00")).toBe("2026-09-20T17:00:00.000Z");
  });

  it("handles winter offset (UTC+2) on the same rule", () => {
    expect(parseSourceLocalDate("2026-12-20 20:00:00")).toBe("2026-12-20T18:00:00.000Z");
  });

  it("parses day-precision municipality dates", () => {
    expect(parseSourceLocalDate("20/09/2026")).toBe("2026-09-20T00:00:00.000+03:00".slice(0, 0) || "2026-09-19T21:00:00.000Z");
  });

  it("returns null instead of guessing on unusable input", () => {
    expect(parseSourceLocalDate("soon")).toBeNull();
    expect(parseSourceLocalDate("")).toBeNull();
  });
});

describe("quality gate", () => {
  it("accepts a complete public listing", () => {
    expect(passesQualityGate(candidate())).toBe(true);
  });

  it("rejects a listing without a usable title", () => {
    expect(passesQualityGate(candidate({ title: "?" }))).toBe(false);
  });

  it("rejects a listing without a start time", () => {
    expect(passesQualityGate(candidate({ startsAt: "" }))).toBe(false);
  });

  it("rejects an end before its start", () => {
    expect(
      passesQualityGate(
        candidate({ startsAt: "2026-09-20T17:00:00.000Z", endsAt: "2026-09-20T15:00:00.000Z" }),
      ),
    ).toBe(false);
  });
});

describe("Limassol scope", () => {
  it("keeps the city and its localities", () => {
    expect(isLimassolScope(candidate())).toBe(true);
    expect(isLimassolScope(candidate({ city: "Lemesos" }))).toBe(true);
  });

  it("drops other Cyprus cities coming from a national feed", () => {
    expect(isLimassolScope(candidate({ city: "Paphos", address: "Paphos", venueName: null }))).toBe(
      false,
    );
  });
});

describe("cross-source dedupe", () => {
  it("treats the same event from two sources as one", () => {
    const a = candidate();
    const b = candidate({
      source: "limassol_municipality",
      sourceEventId: "muni-1",
      title: "LIMASSOL WINE FESTIVAL!",
      venueName: "Municipal Garden, Limassol",
    });
    expect(sameEvent(a, b)).toBe(true);
  });

  it("keeps genuinely different events apart", () => {
    const a = candidate();
    const b = candidate({ title: "Limassol Marathon", startsAt: "2026-11-01T07:00:00.000Z" });
    expect(sameEvent(a, b)).toBe(false);
    expect(eventFingerprint(a)).not.toBe(eventFingerprint(b));
  });

  it("gives a stable fingerprint for the same event", () => {
    expect(eventFingerprint(candidate())).toBe(eventFingerprint(candidate({ description: "x" })));
  });
});
