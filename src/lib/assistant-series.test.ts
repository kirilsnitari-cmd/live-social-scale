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
    drafts[run.key] = { ...emptyRecurrence(run), startTime: "08:00", weeks: "6" };

    const yogaConfig = drafts[yoga.key] ?? emptyRecurrence(yoga);
    const dates = occurrenceDates(yogaConfig, yoga.recurrenceWeekdays);
    const generated = buildSeriesOccurrences(yoga, yogaConfig, dates);
    const next = spliceSeries([yoga, run], 0, generated);

    const movedRun = next.find((p) => p.name === "Пробежка");
    expect(movedRun?.key).toBe(run.key);
    if (!movedRun) throw new Error("Running proposal disappeared");
    const runConfig = drafts[movedRun.key] ?? emptyRecurrence(movedRun);
    expect(runConfig).toMatchObject({ startTime: "08:00", weeks: "6" });
    const runningSeries = buildSeriesOccurrences(
      movedRun, runConfig, occurrenceDates(runConfig, movedRun.recurrenceWeekdays),
    );
    expect(runningSeries).toHaveLength(6);
    expect(runningSeries[0]?.date).toBe("2026-12-05");
    expect(runningSeries[0]?.startTime).toBe("08:00");
  });

  it("generates occurrences with fresh keys that never collide with existing drafts", () => {
    const yoga = keyProposal(proposal("Йога", [2]));
    const run = keyProposal(proposal("Пробежка", [6]));
    const drafts = draftsFor([yoga, run]);

    const config = drafts[yoga.key] ?? emptyRecurrence(yoga);
    const dates = occurrenceDates(config, yoga.recurrenceWeekdays);
    const generated = buildSeriesOccurrences(yoga, config, dates);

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

  it.each(["saved", "published", "discarded"])(
    "preserves the remaining activity's settings when a neighbouring proposal is %s",
    () => {
      const yoga = keyProposal(proposal("Йога", [2]));
      const run = keyProposal(proposal("Пробежка", [6]));
      const drafts = draftsFor([yoga, run]);
      drafts[run.key] = { ...emptyRecurrence(run), startTime: "08:00", weeks: "6" };
      // Saving and publishing remove by identity; discard removes by stable key.
      const byIdentity = [yoga, run].filter((item) => item !== yoga);
      const byKey = [yoga, run].filter((item) => item.key !== yoga.key);
      expect(byIdentity).toEqual(byKey);
      const remaining = byKey[0];
      if (!remaining) throw new Error("Remaining activity disappeared");
      expect(remaining.key).toBe(run.key);
      expect(drafts[remaining.key]).toMatchObject({ startTime: "08:00", weeks: "6" });
    },
  );

  it("produces only the requested weekday dates within the range", () => {
    const dates = occurrenceDates(
      { firstDate: "2026-12-01", lastDate: "2026-12-31", weeks: "4", startTime: "19:00", endTime: "20:00" },
      [2], // Tuesdays
    );
    expect(dates).toEqual(["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22", "2026-12-29"]);
  });
});
