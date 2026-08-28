/**
 * Quick logistics signals for the temporary Meeting Coordination panel.
 *
 * Live Social is not a messenger: coordination is a fixed set of taps that
 * only exist while a meeting is active. Free text is an escape hatch, never
 * the default interaction.
 */
import { tSys } from "@/i18n";

export type CoordinationSignal = {
  id: string;
  emoji: string;
  label: string;
  /** Text stored as the logistics note. */
  body: string;
};

const SIGNALS: { id: string; emoji: string }[] = [
  { id: "here", emoji: "\ud83d\udccd" },
  { id: "late5", emoji: "\u23f1" },
  { id: "entrance", emoji: "\ud83d\udeaa" },
  { id: "need10", emoji: "\ud83d\udd59" },
];

/** Labels and stored note bodies follow the reader's locale; ids stay stable. */
export const coordinationSignals: CoordinationSignal[] = SIGNALS.map(({ id, emoji }) =>
  Object.defineProperties({ id, emoji } as CoordinationSignal, {
    label: { get: () => tSys(`catalog.signal.${id}`), enumerable: true },
    body: { get: () => `${emoji} ${tSys(`catalog.signal.${id}`)}`, enumerable: true },
  }),
);
