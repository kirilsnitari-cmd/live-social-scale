/**
 * Guards the three rules that make imported listings trustworthy:
 * timezone correctness (Europe/Nicosia, not the server's zone), the publish
 * quality gate, and cross-source dedupe. Fixtures are trimmed real payload
 * shapes, so no test touches the network.
 */
import { describe, expect, it } from "vitest";
import {
  fingerprintOf,
  isLikelyDuplicate,
  parseSourceLocalDate,
  parseSourceLocalDateTime,
  rejectReason,
} from "../normalize.server";
import type { ExternalEventCandidate } from "../types";

const WINDOW = {
  fromIso: "2026-09-01T00:00:00.000Z",
  toIso: "2026-11-30T00:00:00.000Z",
};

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
    expect(parseSourceLocalDateTime("2026-09-20 20:00:00")).toBe("2026-09-20T17:00:00.000Z");
  });

  it("applies the winter offset (UTC+2) by the same rule", () => {
    expect(parseSourceLocalDateTime("2026-12-20 20:00:00")).toBe("2026-12-20T18:00:00.000Z");
  });

  it("parses day-precision municipality dates as local midnight", () => {
    expect(parseSourceLocalDate("20/09/2026")).toBe("2026-09-19T21:00:00.000Z");
  });

  it("returns null instead of guessing on unusable input", () => {
    expect(parseSourceLocalDateTime("soon")).toBeNull();
    expect(parseSourceLocalDate("")).toBeNull();
  });
});

describe("quality gate", () => {
  it("accepts a complete public listing", () => {
    expect(rejectReason(candidate(), WINDOW)).toBeNull();
  });

  it("rejects a listing without a usable title", () => {
    expect(rejectReason(candidate({ title: "?" }), WINDOW)).toBe("no_title");
    expect(rejectReason(candidate({ title: "Events" }), WINDOW)).toBe("placeholder_title");
  });

  it("rejects a listing without a start time or source URL", () => {
    expect(rejectReason(candidate({ startsAt: "" }), WINDOW)).toBe("no_start");
    expect(rejectReason(candidate({ sourceUrl: "" }), WINDOW)).toBe("no_start");
  });

  it("rejects anything already over or beyond the window", () => {
    expect(
      rejectReason(
        candidate({ startsAt: "2026-07-01T10:00:00.000Z", endsAt: null }),
        WINDOW,
      ),
    ).toBe("past");
    expect(rejectReason(candidate({ startsAt: "2027-05-01T10:00:00.000Z" }), WINDOW)).toBe(
      "outside_window",
    );
  });

  it("rejects a listing with no location at all", () => {
    expect(
      rejectReason(candidate({ venueName: null, address: null, city: null }), WINDOW),
    ).toBe("no_location");
  });
});

describe("supported Cyprus cities", () => {
  it("resolves the main cities and their local districts", async () => {
    const { resolveSupportedCity } = await import("../cities.server");
    expect(resolveSupportedCity("Lemesos")?.name).toBe("Limassol");
    expect(resolveSupportedCity("Strovolos")?.name).toBe("Nicosia");
    expect(resolveSupportedCity("Finikoudes")?.name).toBe("Larnaca");
    expect(resolveSupportedCity("Geroskipou")?.name).toBe("Paphos");
    expect(resolveSupportedCity("Ayia Napa")?.name).toBe("Ayia Napa");
    expect(resolveSupportedCity("Agia Napa")?.name).toBe("Ayia Napa");
    expect(resolveSupportedCity("Protaras")?.name).toBe("Famagusta");
  });

  it("rejects places outside the supported Cyprus catalogue", async () => {
    const { resolveSupportedCity } = await import("../cities.server");
    expect(resolveSupportedCity("Athens")).toBeNull();
    expect(resolveSupportedCity("Unknown venue")).toBeNull();
  });
});

describe("cross-source dedupe", () => {
  it("treats the same event from two sources as one", () => {
    const a = candidate();
    const b = candidate({
      source: "limassol_municipality",
      sourceEventId: "muni-1",
      title: "LIMASSOL WINE FESTIVAL!",
      venueName: "Municipal Garden",
    });
    expect(isLikelyDuplicate(a, b)).toBe(true);
  });

  it("keeps genuinely different events apart", () => {
    const a = candidate();
    const b = candidate({ title: "Limassol Marathon", startsAt: "2026-11-01T07:00:00.000Z" });
    expect(isLikelyDuplicate(a, b)).toBe(false);
    expect(fingerprintOf(a)).not.toBe(fingerprintOf(b));
  });

  it("gives a stable fingerprint for the same event", () => {
    expect(fingerprintOf(candidate())).toBe(fingerprintOf(candidate({ description: "x" })));
  });
});


describe("strict external-event geodata", () => {
  it("accepts only a high-confidence concrete POI or address", async () => {
    const { trustedGeocodePoint } = await import("../geocode.server");
    const { SUPPORTED_CITIES } = await import("../cities.server");
    const limassol = SUPPORTED_CITIES.find((city) => city.name === "Limassol")!;

    expect(
      trustedGeocodePoint(
        {
          center: [33.0402, 34.6696],
          place_name: "Limassol Marina, Cyprus",
          relevance: 0.98,
          place_type: ["poi"],
        },
        limassol,
        "Limassol Marina, Limassol, Cyprus",
      ),
    ).toMatchObject({ lat: 34.6696, lng: 33.0402 });

    expect(
      trustedGeocodePoint(
        {
          center: [33.0226, 34.7071],
          place_name: "Limassol, Cyprus",
          relevance: 1,
          place_type: ["place"],
        },
        limassol,
        "Limassol, Cyprus",
      ),
    ).toBeNull();
  });

  it("rejects a concrete result whose label does not match the requested venue", async () => {
    const { trustedGeocodePoint } = await import("../geocode.server");
    const { SUPPORTED_CITIES } = await import("../cities.server");
    const limassol = SUPPORTED_CITIES.find((city) => city.name === "Limassol")!;

    expect(
      trustedGeocodePoint(
        {
          center: [32.961, 34.688],
          place_name: "Vyronos Avenue, Ypsonas, Cyprus",
          relevance: 0.99,
          place_type: ["address"],
        },
        limassol,
        "Limassol Municipal Gardens, Vyronos Avenue, Limassol, Cyprus",
      ),
    ).toBeNull();
  });

  it("rejects low-confidence and wrong-city points", async () => {
    const { trustedGeocodePoint } = await import("../geocode.server");
    const { SUPPORTED_CITIES } = await import("../cities.server");
    const nicosia = SUPPORTED_CITIES.find((city) => city.name === "Nicosia")!;

    expect(
      trustedGeocodePoint(
        {
          center: [33.38, 35.18],
          relevance: 0.55,
          place_type: ["poi"],
        },
        nicosia,
        "Eleftheria Square, Nicosia, Cyprus",
      ),
    ).toBeNull();

    expect(
      trustedGeocodePoint(
        {
          center: [33.04, 34.67],
          relevance: 0.99,
          place_type: ["address"],
        },
        nicosia,
        "Eleftheria Square, Nicosia, Cyprus",
      ),
    ).toBeNull();
  });
  it("chooses the best trusted candidate instead of the first Mapbox result", async () => {
    const { bestTrustedGeocodePoint } = await import("../geocode.server");
    const { SUPPORTED_CITIES } = await import("../cities.server");
    const limassol = SUPPORTED_CITIES.find((city) => city.name === "Limassol")!;

    expect(
      bestTrustedGeocodePoint(
        [
          {
            center: [32.961, 34.688],
            place_name: "Municipal Gardens, Vyronos Avenue, Ypsonas, Cyprus",
            relevance: 0.99,
            place_type: ["poi"],
          },
          {
            center: [33.05476, 34.68336],
            place_name: "Limassol Municipal Gardens, Vyronos Avenue, Limassol, Cyprus",
            relevance: 0.96,
            place_type: ["poi"],
          },
        ],
        limassol,
        "Limassol Municipal Gardens, Vyronos Avenue, Limassol, Cyprus",
      ),
    ).toMatchObject({ lat: 34.68336, lng: 33.05476 });
  });
});

describe("verified venue coordinates", () => {
  it("pins every Municipal Gardens alias to the reviewed Limassol location", async () => {
    const { verifiedVenue } = await import("../venues.server");
    for (const alias of [
      "Limassol Municipal Gardens",
      "Limassol Public Garden",
      "Municipal Garden",
    ]) {
      expect(verifiedVenue(alias)).toMatchObject({
        lat: 34.68336,
        lng: 33.05476,
        address: "Vyronos Avenue, Limassol 3105, Cyprus",
      });
    }
  });
});
