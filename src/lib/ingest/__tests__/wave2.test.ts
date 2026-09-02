/**
 * Wave 2 venue adapters: parsing, Cyprus wall-clock handling, bounded
 * recurrence, verified-only coordinates and cross-source dedupe.
 * Fixtures are trimmed real markup, so no test touches the network.
 */
import { describe, expect, it } from "vitest";
import { parseMarinaWhatsOn, marinaCandidate } from "../adapters/limassol-marina.server";
import {
  parseAgoraList,
  parseAgoraDetail,
  agoraCandidates,
} from "../adapters/limassol-agora.server";
import { parseKeshList, keshCandidate, keshVenueFromDescription } from "../adapters/kesh-limassol.server";
import { fingerprintOf, isLikelyDuplicate } from "../normalize.server";

const MARINA = `
<div class="monthItem"><h2 class="headingL">September 2026</h2>
  <div class="swiper-slide eventItem">
    <div class="thumb"><a href="/event/istorm-new-era/"><img src="x.jpg"></a></div>
    <div class="info"><div class="date"><h3>4</h3><p>Sep</p></div>
      <div class="tag">Retail</div>
      <h3 class="title"><a href="/event/istorm-new-era/">A new era for iStorm at Limassol Marina</a></h3>
      <div class="eventSummary">The new iStorm store opens its doors.</div>
    </div>
  </div>
</div>
<div class="monthItem"><h2 class="headingL">October 2026</h2>
  <div class="swiper-slide eventItem">
    <div class="info"><div class="date"><h3>10</h3><p>Oct</p></div>
      <h3 class="title"><a href="/event/limassol-marina-regatta/">Limassol Marina Regatta</a></h3>
    </div>
  </div>
</div>
<div id="past_events"><div class="monthItem"><h2 class="headingL">July 2026</h2>
  <div class="swiper-slide eventItem"><div class="info"><div class="date"><h3>1</h3><p>Jul</p></div>
  <h3 class="title"><a href="/event/old/">Old party</a></h3></div></div></div></div>`;

const AGORA_LIST = `
<a href="https://www.limassolagora.com/event-details/kesh-xl">KESH XL</a>
<a href="https://www.limassolagora.com/event-details/kids-pizza-making-classes">Kids Pizza</a>
<a href="https://www.limassolagora.com/event-details/kids-pizza-making-classes">dup</a>`;

const AGORA_DETAIL = `
<h1 data-hook="event-title">Kids Pizza Making Classes at Limassol AGORA</h1>
<p data-hook="event-description">Join us for our Kids Pizza Making Class.</p>
<p data-hook="event-full-date">Sep 08, 2026, 4:30 PM – 6:30 PM</p>
<p data-hook="event-full-location">Lemesos Limassol AGORA, Kanari 47-49, Lemesos 3041, Cyprus</p>
<div data-hook="upcoming-occurrences"><div data-hook="upcoming-occurrences-label">Other dates</div>
<button data-hook="upcoming-occurrence"><span>Tue, Sep 15, 4:30 PM</span></button>
<button data-hook="upcoming-occurrence"><span>Tue, Sep 22, 4:30 PM</span></button></div>`;

const KESH = `
<div class="ev-meta uk-margin-top">SEP 4, 2026 <span class="uk-label">Upcoming</span></div>
<h3 class="ev-title uk-margin-top"><a class="uk-link-reset" href="https://www.keshlimassol.com/event/kesh-xl-is-back/">KESH XL IS BACK &#8211; 4TH SEPTEMBER AT COLUMBIA SUN</a></h3>
<p class="event-desc"><p>Sunset to midnight.</p><p>📍 Columbia Sun 📅 4 September 🕖 From 7PM</p>
<div class="event-time"><div><strong>TIME</strong> <span>7PM – 23:55PM </span></div></div>
<div class="ev-meta uk-margin-top">JUL 1, 2026 <span class="uk-label">Past</span></div>
<h3 class="ev-title"><a href="https://www.keshlimassol.com/event/old/">Old night</a></h3>`;

describe("limassol marina adapter", () => {
  const { rows } = parseMarinaWhatsOn(MARINA);

  it("reads upcoming month sections and ignores past events", () => {
    expect(rows.map((row) => row.title)).toEqual([
      "A new era for iStorm at Limassol Marina",
      "Limassol Marina Regatta",
    ]);
  });

  it("keeps day precision as an all-day Cyprus-local row with verified coordinates", () => {
    const candidate = marinaCandidate(rows[0]);
    expect(candidate.isAllDay).toBe(true);
    expect(candidate.startsAt).toBe("2026-09-04T06:00:00.000Z"); // 09:00 EEST
    expect(candidate.latitude).toBeCloseTo(34.6696, 3);
    expect(candidate.sourceUrl).toBe("https://www.limassolmarina.com/event/istorm-new-era/");
  });
});

describe("limassol agora adapter", () => {
  it("deduplicates listing links", () => {
    expect(parseAgoraList(AGORA_LIST)).toHaveLength(2);
  });

  it("expands only the occurrences the source states", () => {
    const detail = parseAgoraDetail(AGORA_DETAIL);
    expect(detail?.occurrences).toHaveLength(2);
    const candidates = agoraCandidates(
      detail!,
      "https://www.limassolagora.com/event-details/kids-pizza-making-classes",
    );
    expect(candidates.map((c) => c.startsAt)).toEqual([
      "2026-09-08T13:30:00.000Z",
      "2026-09-15T13:30:00.000Z",
      "2026-09-22T13:30:00.000Z",
    ]);
    // Each occurrence is its own stable row id, and keeps the 2h duration.
    expect(new Set(candidates.map((c) => c.sourceEventId)).size).toBe(3);
    expect(candidates[0].endsAt).toBe("2026-09-08T15:30:00.000Z");
    expect(candidates[0].latitude).toBeCloseTo(34.67616, 4);
  });
});

describe("kesh limassol adapter", () => {
  const { rows, skipped } = parseKeshList(KESH);

  it("imports only entries the source labels upcoming", () => {
    expect(rows).toHaveLength(1);
    expect(skipped).toBe(1);
  });

  it("parses the stated time window in Cyprus local time", () => {
    const candidate = keshCandidate(rows[0]);
    expect(candidate.startsAt).toBe("2026-09-04T16:00:00.000Z"); // 19:00 EEST
    expect(candidate.endsAt).toBe("2026-09-04T20:55:00.000Z");
    expect(candidate.category).toBe("nightlife");
  });

  it("takes the venue from the source line and never invents coordinates", () => {
    expect(keshVenueFromDescription("📍 Columbia Sun 📅 4 September")).toBe("Columbia Sun");
    const candidate = keshCandidate(rows[0]);
    expect(candidate.venueName).toBe("Columbia Sun");
    expect(candidate.latitude).toBeNull();
  });
});

describe("cross-source dedupe for venue sources", () => {
  const kesh = {
    title: "KESH XL IS BACK – 4TH SEPTEMBER AT COLUMBIA SUN",
    startsAt: "2026-09-04T16:00:00.000Z",
    venueName: "Columbia Sun",
    latitude: null,
    longitude: null,
  };

  it("merges the same listing when both sources describe it alike", () => {
    expect(
      isLikelyDuplicate(kesh, {
        ...kesh,
        title: "KESH XL at Columbia Sun",
        startsAt: "2026-09-04T17:00:00.000Z",
      }),
    ).toBe(true);
  });

  it("does not overmerge a bare ticket title into the organiser listing", () => {
    // Conservative by design: too little title overlap keeps two honest rows
    // rather than silently hiding one source's event behind another's.
    expect(
      isLikelyDuplicate(kesh, { ...kesh, title: "KESH XL", startsAt: "2026-09-04T17:00:00.000Z" }),
    ).toBe(false);
  });

  it("never merges different events at the same venue", () => {
    expect(
      isLikelyDuplicate(kesh, {
        ...kesh,
        title: "Sunday Jazz Brunch",
        startsAt: "2026-09-04T16:30:00.000Z",
      }),
    ).toBe(false);
    expect(fingerprintOf).toBeTypeOf("function");
  });
});
