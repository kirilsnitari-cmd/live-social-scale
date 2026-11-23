import type { AssistantProposal } from "@/lib/community-assistant.functions";

export type KeyedProposal = AssistantProposal & { key: string };

export type RecurrenceDraft = {
  firstDate: string;
  lastDate: string;
  weeks: string;
  startTime: string;
  endTime: string;
};

let proposalSeq = 0;

/** Attach a stable key so recurrence drafts survive list reorders/splices. */
export const keyProposal = (proposal: AssistantProposal): KeyedProposal => ({
  ...proposal,
  key: `p${++proposalSeq}`,
});

export const emptyRecurrence = (proposal: AssistantProposal): RecurrenceDraft => ({
  firstDate: proposal.date,
  lastDate: "",
  weeks: "4",
  startTime: proposal.startTime,
  endTime: proposal.endTime,
});

export function occurrenceDates(config: RecurrenceDraft, weekdays: number[]) {
  if (!config.firstDate || !weekdays.length) return [];
  const first = new Date(`${config.firstDate}T12:00:00`);
  const last = config.lastDate
    ? new Date(`${config.lastDate}T12:00:00`)
    : new Date(
        first.getTime() + Math.max(1, Number(config.weeks) || 1) * 7 * 86_400_000 - 86_400_000,
      );
  const dates: string[] = [];
  for (
    const day = new Date(first);
    day <= last && dates.length < 52;
    day.setDate(day.getDate() + 1)
  ) {
    const isoDay = day.getDay() === 0 ? 7 : day.getDay();
    if (weekdays.includes(isoDay)) dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}

/** Turn one recurring proposal into concrete dated occurrences with fresh keys. */
export function buildSeriesOccurrences(
  source: KeyedProposal,
  config: RecurrenceDraft,
  dates: string[],
): KeyedProposal[] {
  return dates.map((date) =>
    keyProposal({
      ...source,
      date,
      startTime: config.startTime,
      endTime: config.endTime,
      recurrenceWeekdays: [],
      recurrenceLabel: source.recurrenceLabel,
      needsConfirmation: source.needsConfirmation.filter(
        (f) => f !== "date" && f !== "start_time" && f !== "recurrence_range",
      ),
    }),
  );
}

/** Replace the proposal at `index` with its generated series, keeping every other proposal (and its key) untouched. */
export function spliceSeries(
  proposals: KeyedProposal[],
  index: number,
  generated: KeyedProposal[],
): KeyedProposal[] {
  return [...proposals.slice(0, index), ...generated, ...proposals.slice(index + 1)];
}
