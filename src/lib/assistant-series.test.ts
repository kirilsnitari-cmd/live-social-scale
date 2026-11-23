import { describe, expect, it } from "vitest";

import {
  buildSeriesOccurrences,
  emptyRecurrence,
  keyProposal,
  occurrenceDates,
  spliceSeries,
  type KeyedProposal,
  type RecurrenceDraft,
} from "@/lib/assistant-series";
import type { AssistantProposal } from "@/lib/community-assistant.functions";

const proposal = (name: string, weekdays: number[] = []): AssistantProposal => ({
  name,
  description: "",
  date: "2026-12-01",
  startTime: "19:00",
  endTime: "20:00",
  place: "Molos",
  capacity: "",
  needsConfirmation: [],
  recurrenceWeekdays: weekdays,
  recurrenceLabel: weekdays.length ? "Каждую неделю" : "",
});

const draftsFor = (items: KeyedProposal[]): Record<string, RecurrenceDraft> =>
  Object.fromEntries(items.map((p) => [p.key, emptyRecurrence(p)]));

describe("assistant series keying", () => {
  it("keeps the second activity's repeat settings after generating the first series", () => {
    const yoga = keyProposal(proposal("Йога", [2]));
    const run = keyProposal(proposal("Пробежка", [6]));
    const drafts = draftsFor([yoga, run]);
    drafts[run.key] = { ...drafts[run.key]!, startTime: "08:00", weeks: "6" };

    const dates = occurrenceDates(drafts[yoga.key]!, yoga.recurrenceWeekdays);
    const generated = buildSeriesOccurrences(yoga, drafts[yoga.key]!, dates);
    const next = spliceSeries([yoga, run], 0, generated);

    const movedRun = next.find((p) => p.name === "Пробежка");
    expect(movedRun?.key).toBe(run.key);
    expect(drafts[movedRun!.key]).toMatchObject({ startTime: "08:00", weeks: "6" });
  });

  it("generates occurrences with fresh keys that never collide with existing drafts", () => {
    const yoga = keyProposal(proposal("Йога", [2]));
    const run = keyProposal(proposal("Пробежка", [6]));
    const drafts = draftsFor([yoga, run]);

    const dates = occurrenceDates(drafts[yoga.key]!, yoga.recurrenceWeekdays);
    const generated = buildSeriesOccurrences(yoga, drafts[yoga.key]!, dates);

    expect(generated.length).toBeGreaterThan(1);
    for (const item of generated) {
      expect(item.key).not.toBe(yoga.key);
      expect(item.key).not.toBe(run.key);
      expect(drafts[item.key]).toBeUndefined();
      expect(item.recurrenceWeekdays).toEqual([]);
      expect(item.startTime).toBe("19:00");
    }
  });

  it("falls back to the proposal defaults when no draft exists for a key", () => {
    const run = keyProposal(proposal("Пробежка", [6]));
    const drafts: Record<string, RecurrenceDraft> = {};
    const config = drafts[run.key] ?? emptyRecurrence(run);
    expect(config.startTime).toBe("19:00");
    expect(config.firstDate).toBe("2026-12-01");
  });

  it("produces only the requested weekday dates within the range", () => {
    const dates = occurrenceDates(
      { firstDate: "2026-12-01", lastDate: "2026-12-31", weeks: "4", startTime: "19:00", endTime: "20:00" },
      [2], // Tuesdays
    );
    expect(dates).toEqual(["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22", "2026-12-29"]);
  });
});
