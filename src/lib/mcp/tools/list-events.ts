import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_events",
  title: "List events",
  description:
    "List upcoming or live Live Social events visible to the signed-in user, optionally filtered by city.",
  inputSchema: {
    city: z.string().trim().min(1).optional().describe("Filter by city name, e.g. Limassol."),
    limit: z.number().int().min(1).max(50).default(20).describe("Maximum number of events."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ city, limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("events")
      .select("id, name, description, place, city, starts_at, ends_at, capacity, host_id")
      // City discovery excludes community-only events.
      .or("community_id.is.null,show_in_city.is.true")
      .gte("starts_at", new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString())
      .order("starts_at", { ascending: true })
      .limit(limit ?? 20);
    if (city) query = query.ilike("city", city);
    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { events: data ?? [] },
    };
  },
});
