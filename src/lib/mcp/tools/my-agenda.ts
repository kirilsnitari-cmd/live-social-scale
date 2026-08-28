import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "my_agenda",
  title: "My agenda",
  description:
    "List events the signed-in user hosts or has joined, upcoming first. Their real-life meeting agenda.",
  inputSchema: {
    include_past: z.boolean().default(false).describe("Also include finished events."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ include_past }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    const userId = ctx.getUserId()!;

    const [joined, hosted] = await Promise.all([
      supabase
        .from("event_participants")
        .select("status, events(id, name, place, city, starts_at, ends_at, host_id)")
        .eq("user_id", userId),
      supabase
        .from("events")
        .select("id, name, place, city, starts_at, ends_at, host_id")
        .eq("host_id", userId),
    ]);
    if (joined.error)
      return { content: [{ type: "text", text: joined.error.message }], isError: true };
    if (hosted.error)
      return { content: [{ type: "text", text: hosted.error.message }], isError: true };

    const byId = new Map<string, Record<string, unknown>>();
    for (const row of hosted.data ?? []) byId.set(row.id, { ...row, role: "host" });
    for (const row of joined.data ?? []) {
      const rel = row.events as unknown;
      const event = (Array.isArray(rel) ? rel[0] : rel) as { id: string } | null | undefined;
      if (event && !byId.has(event.id))
        byId.set(event.id, { ...event, role: "participant", participation: row.status });
    }

    const now = Date.now();
    const items = [...byId.values()]
      .filter((e) => {
        const ends = e.ends_at ? new Date(e.ends_at as string).getTime() : null;
        return include_past || ends === null || ends >= now;
      })
      .sort(
        (a, b) =>
          new Date(a.starts_at as string).getTime() - new Date(b.starts_at as string).getTime(),
      );

    return {
      content: [{ type: "text", text: JSON.stringify(items, null, 2) }],
      structuredContent: { events: items },
    };
  },
});
