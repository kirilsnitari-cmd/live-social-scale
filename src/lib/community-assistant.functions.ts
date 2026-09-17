/**
 * Community schedule assistant — turns a host's pasted, unstructured text
 * ("training every Tuesday 19:00 at the marina, quiz night on the 14th…") into
 * *proposals only*.
 *
 * Nothing here writes to the database and nothing is published: the caller gets
 * draft field values, shows them for review, and the authorised host publishes,
 * saves as a draft, or discards each one. Anything the text does not state stays
 * empty — the model is explicitly told never to guess a date, time or place.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  communityId: z.string().uuid(),
  text: z.string().min(10).max(6000),
  locale: z.string().max(10).optional(),
});

export type AssistantProposal = {
  name: string;
  description: string;
  /** `YYYY-MM-DD`, empty when the text does not state a concrete date. */
  date: string;
  /** `HH:MM`, empty when unknown. */
  startTime: string;
  endTime: string;
  place: string;
  capacity: string;
  /** Fields the host must confirm because the source text was unclear. */
  needsConfirmation: string[];
  /** ISO weekdays (1 Monday … 7 Sunday) when the source describes a series. */
  recurrenceWeekdays: number[];
  recurrenceLabel: string;
};

type Ctx = { supabase: { from: (table: string) => any }; userId: string };

/** Same rule as `private.can_manage_community`: owner, or host/admin member. */
async function assertManages(context: Ctx, communityId: string) {
  const [{ data: community }, { data: membership }] = await Promise.all([
    context.supabase.from("communities").select("owner_id").eq("id", communityId).maybeSingle(),
    context.supabase
      .from("community_members")
      .select("role, status")
      .eq("community_id", communityId)
      .eq("user_id", context.userId)
      .maybeSingle(),
  ]);
  const manages =
    community?.owner_id === context.userId ||
    (membership?.status === "member" &&
      (membership?.role === "host" || membership?.role === "admin"));
  if (!manages) throw new Error("forbidden");
}

const SYSTEM = `You extract event proposals from a community host's notes.
Rules:
- Return ONLY events that the text actually describes.
- Never invent a date, time, place, title or capacity. If the text does not state it, leave the field as an empty string and list the field name in needs_confirmation.
- Dates must be absolute ISO calendar dates (YYYY-MM-DD) resolved against the provided current date. If a date is relative or ambiguous ("every Tuesday", "next month"), leave date empty and add "date" to needs_confirmation.
- Times are 24h HH:MM.
- When a recurring plan is explicit (for example "every Tuesday and Thursday"), return one proposal with recurrence_weekdays as ISO weekday numbers (1 Monday through 7 Sunday) and recurrence_label copied as a concise human-readable frequency. Do not create individual occurrences.
- For a recurring plan, leave date empty unless the text states a concrete first date. Add "recurrence_range" to needs_confirmation until the owner supplies the series range.
- capacity is a plain number string, or empty.
Answer with JSON only: {"events":[{"name":"","description":"","date":"","start_time":"","end_time":"","place":"","capacity":"","needs_confirmation":[],"recurrence_weekdays":[],"recurrence_label":""}]}`;

function str(value: unknown, max = 400): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export const proposeCommunitySchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<{ proposals: AssistantProposal[] }> => {
    await assertManages(context as unknown as Ctx, data.communityId);

    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("AI is not configured");

    const today = new Date().toISOString().slice(0, 10);
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        reasoning_effort: "low",
        messages: [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: `Current date: ${today}. Answer language: ${data.locale ?? "en"}.\n\nHost notes:\n${data.text}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      console.error(`AI gateway failed [${response.status}]: ${body}`);
      if (response.status === 402) throw new Error("AI credits exhausted");
      if (response.status === 429) throw new Error("AI is busy, try again shortly");
      throw new Error(`AI request failed (${response.status})`);
    }

    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = payload.choices?.[0]?.message?.content ?? "";
    const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    let parsed: { events?: Record<string, unknown>[] } = {};
    try {
      parsed = JSON.parse(json) as { events?: Record<string, unknown>[] };
    } catch {
      throw new Error("Could not read the schedule from this text");
    }

    const proposals: AssistantProposal[] = (parsed.events ?? []).slice(0, 12).map((row) => {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(str(row.date, 10)) ? str(row.date, 10) : "";
      const time = (value: unknown) => {
        const v = str(value, 5);
        return /^\d{2}:\d{2}$/.test(v) ? v : "";
      };
      const startTime = time(row.start_time);
      const recurrenceWeekdays = Array.isArray(row.recurrence_weekdays)
        ? [...new Set(row.recurrence_weekdays.map(Number).filter((day) => day >= 1 && day <= 7))]
        : [];
      const needs = new Set(
        Array.isArray(row.needs_confirmation)
          ? row.needs_confirmation.map((f) => str(f, 24)).filter(Boolean)
          : [],
      );
      if (!date && !recurrenceWeekdays.length) needs.add("date");
      if (recurrenceWeekdays.length) needs.add("recurrence_range");
      if (!startTime) needs.add("start_time");
      const place = str(row.place, 160);
      if (!place) needs.add("place");
      return {
        name: str(row.name, 80),
        description: str(row.description, 280),
        date,
        startTime,
        endTime: time(row.end_time),
        place,
        capacity: /^\d{1,4}$/.test(str(row.capacity, 4)) ? str(row.capacity, 4) : "",
        needsConfirmation: [...needs],
        recurrenceWeekdays,
        recurrenceLabel: str(row.recurrence_label, 80),
      };
    });

    return { proposals: proposals.filter((p) => p.name.length > 1) };
  });
