/**
 * Quick logistics signals for the temporary Meeting Coordination panel.
 *
 * Live Social is not a messenger: coordination is a fixed set of taps that
 * only exist while a meeting is active. Free text is an escape hatch, never
 * the default interaction.
 */
export type CoordinationSignal = {
  id: string;
  emoji: string;
  label: string;
  /** Text stored as the logistics note. */
  body: string;
};

export const coordinationSignals: CoordinationSignal[] = [
  { id: "here", emoji: "📍", label: "Я на месте", body: "📍 Я на месте" },
  { id: "late5", emoji: "⏱", label: "Опоздаю на 5 минут", body: "⏱ Опоздаю на 5 минут" },
  { id: "entrance", emoji: "🚪", label: "Не тот вход", body: "🚪 Не тот вход" },
  { id: "need10", emoji: "🕙", label: "Нужно ещё 10 минут", body: "🕙 Нужно ещё 10 минут" },
];
