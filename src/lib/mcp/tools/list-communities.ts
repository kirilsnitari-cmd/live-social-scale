import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_communities",
  title: "List communities",
  description: "List Live Social communities visible to the signed-in user, optionally by city.",
  inputSchema: {
    city: z.string().trim().min(1).optional().describe("Filter by city name."),
    limit: z.number().int().min(1).max(50).default(20),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ city, limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("communities")
      .select("id, name, description, category, city, member_count")
      .order("member_count", { ascending: false })
      .limit(limit ?? 20);
    if (city) query = query.ilike("city", city);
    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { communities: data ?? [] },
    };
  },
});
