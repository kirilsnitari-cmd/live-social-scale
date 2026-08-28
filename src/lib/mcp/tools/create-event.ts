import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "create_event",
  title: "Create event",
  description:
    "Create a Live Social event hosted by the signed-in user. Requires a venue name, exact coordinates and start/end times in ISO 8601 (UTC).",
  inputSchema: {
    name: z.string().trim().min(2).describe("Event title."),
    place: z.string().trim().min(2).describe("Venue name or address."),
    lat: z.number().min(-90).max(90).describe("Venue latitude."),
    lng: z.number().min(-180).max(180).describe("Venue longitude."),
    starts_at: z.string().datetime().describe("Start time, ISO 8601 UTC."),
    ends_at: z.string().datetime().describe("End time, ISO 8601 UTC, after starts_at."),
    city: z.string().trim().min(1).optional().describe("City the event belongs to."),
    description: z.string().trim().max(2000).optional(),
    capacity: z.number().int().min(1).max(100000).optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    if (new Date(input.ends_at) <= new Date(input.starts_at))
      return {
        content: [{ type: "text", text: "ends_at must be after starts_at" }],
        isError: true,
      };

    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("events")
      .insert({ ...input, host_id: ctx.getUserId()!, visibility: "public" })
      .select("id, name, place, city, starts_at, ends_at")
      .maybeSingle();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [
        {
          type: "text",
          text: `Created event ${data?.name}: https://livesocial.app/event/${data?.id}`,
        },
      ],
      structuredContent: { event: data ?? null },
    };
  },
});
