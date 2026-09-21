import { describe, expect, it } from "vitest";

import { monthFromName, parseTimeRange, parseVisibleDate, toUtcIso } from "../dates.server";
import { parseCityOfDreamsCards } from "../adapters/city-of-dreams.server";
import { parseEtkoEventLinks } from "../adapters/etko.server";
import { parseAyiaNapaCards } from "../adapters/ayia-napa-municipality.server";
import { SOURCE_COVERAGE } from "../source-catalog";
import { EXTERNAL_SOURCES } from "../types";

describe("visible date parsing", () => {
  it("reads English and Greek month names", () => {
    expect(monthFromName("September")).toBe(9);
    expect(monthFromName("Sep")).toBe(9);
    expect(monthFromName("Σεπτεμβρίου")).toBe(9);
    expect(monthFromName("Δεκεμβρίου")).toBe(12);
    expect(monthFromName("Hall")).toBeNull();
  });

  it("reads single dates, ranges and numeric formats", () => {
    expect(parseVisibleDate("19 September 2026")).toEqual({
      start: { year: 2026, month: 9, day: 19 },
      end: null,
    });
    expect(parseVisibleDate("9 – 11 October 2026")).toEqual({
      start: { year: 2026, month: 10, day: 9 },
      end: { year: 2026, month: 10, day: 11 },
    });
    expect(parseVisibleDate("25 Sep 2026 - 27 Sep 2026")?.end).toEqual({
      year: 2026,
      month: 9,
      day: 27,
    });
    expect(parseVisibleDate("Σάββατο 20 Σεπτεμβρίου 2026")?.start).toEqual({
      year: 2026,
      month: 9,
      day: 20,
    });
    expect(parseVisibleDate("19/09/2026")?.start).toEqual({ year: 2026, month: 9, day: 19 });
    expect(parseVisibleDate("coming soon")).toBeNull();
  });

  it("reads time ranges without inventing times", () => {
    expect(parseTimeRange("12:00 - 18:30")).toEqual({ startMinutes: 720, endMinutes: 1110 });
    expect(parseTimeRange("8:30 PM")).toEqual({ startMinutes: 1230, endMinutes: null });
    expect(parseTimeRange("Hall 3")).toBeNull();
  });

  it("converts Cyprus wall clock to UTC", () => {
    expect(toUtcIso({ year: 2026, month: 9, day: 19 }, 720)).toBe("2026-09-19T09:00:00.000Z");
  });
});

describe("City of Dreams card parser", () => {
  const html = `
    <div class="booking-item" data-index="0">
      <div class="image-box"><img src="https://cdn.example.com/levi.webp" alt></div>
      <a href="/en/entertainment/levi-live-19-september">more</a>
      <div class="categories-list"><span class="text">Wet Glam</span></div>
      <h3 class="line-clamp-2">LEVI Live on 19 September</h3>
      <div class="cmsEditorLineClamp line-clamp-2">Pool party with a renowned DJ.</div>
      <div class="label cmsEditor">19 September 2026</div>
      <div class="label cmsEditor">12:00 - 18:30</div>
    </div>
    <div class="booking-item" data-index="1">
      <a href="/en/entertainment/no-date">more</a>
      <h3>Undated teaser</h3>
      <div class="label">Coming soon</div>
    </div>
  `;

  it("keeps only cards with a readable date", () => {
    const rows = parseCityOfDreamsCards(html);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      source: "city_of_dreams",
      title: "LEVI Live on 19 September",
      sourceUrl: "https://www.cityofdreamsmed.com.cy/en/entertainment/levi-live-19-september",
      city: "Limassol",
      isAllDay: false,
      imageUrl: "https://cdn.example.com/levi.webp",
    });
    expect(rows[0].startsAt).toBe("2026-09-19T09:00:00.000Z");
    expect(rows[0].endsAt).toBe("2026-09-19T15:30:00.000Z");
  });

  it("never emits the same event twice", () => {
    expect(parseCityOfDreamsCards(html + html)).toHaveLength(1);
  });
});

describe("ETKO listing parser", () => {
  it("collects public event page links only", () => {
    const links = parseEtkoEventLinks(`
      <a href="/events">All events</a>
      <a href="/events/beonix-music-festival2026">Beonix</a>
      <a href="https://etkocyprus.com/events/wine-fest">Wine</a>
      <a href="/about">About</a>
    `);
    expect(links).toEqual([
      "https://etkocyprus.com/events/beonix-music-festival2026",
      "https://etkocyprus.com/events/wine-fest",
    ]);
  });
});

describe("source coverage catalogue", () => {
  it("covers every declared source exactly once", () => {
    expect(SOURCE_COVERAGE.map((row) => row.source).sort()).toEqual([...EXTERNAL_SOURCES].sort());
  });

  it("marks the blocked source as not fetched", () => {
    const soldout = SOURCE_COVERAGE.find((row) => row.source === "soldout_tickets");
    expect(soldout?.status).toBe("blocked");
    expect(soldout?.automated).toBe(false);
  });
});


describe("Ayia Napa Municipality parser", () => {
  it("imports upcoming cards and skips expired or monthly digest cards", () => {
    const html = `
      <div class="uk-card uk-card-default uk-card-small uk-card-body uk-padding-small">
        <div class="uk-card-header"><a href="/en/information/events/event/1281-song"><h3 class="uk-h4 uk-card-title">A Lifetime of Song</h3></a></div>
        <div class="uk-card-body"><div class="uk-card-badge uk-label">Later</div>
          <div>Live municipal concert.</div>
          <div>Category: Music</div><div>Date: 30/09/2026, 20:00</div>
          <div>Location: Sotira Municipal Open-Air Theatre</div>
          <img src="https://www.agianapa.org.cy/images/event.jpg">
        </div>
      </div>
      <div class="uk-card uk-card-default uk-card-small uk-card-body uk-padding-small">
        <div class="uk-card-header"><a href="/en/information/events/event/1279-month"><h3>Monthly Events - September 2026</h3></a></div>
        <div class="uk-card-body"><div>Start: 01/09/2026, 00:00</div><div>Location: Agia Napa Municipality</div></div>
      </div>
      <div class="uk-card uk-card-default uk-card-small uk-card-body uk-padding-small">
        <div class="uk-card-header"><a href="/en/information/events/event/1200-old"><h3>Old event</h3></a></div>
        <div class="uk-card-body"><div class="uk-card-badge uk-label uk-label-danger">Expired</div><div>Date: 01/01/2026, 20:00</div><div>Location: Agia Napa</div></div>
      </div>`;
    const result = parseAyiaNapaCards(html);
    expect(result.candidates).toHaveLength(1);
    expect(result.skipped).toBe(2);
    expect(result.candidates[0]).toMatchObject({
      source: "ayia_napa_municipality",
      sourceEventId: "1281",
      city: "Famagusta",
      venueName: "Sotira Municipal Open-Air Theatre",
    });
    expect(result.candidates[0].startsAt).toBe("2026-09-30T17:00:00.000Z");
  });
});
