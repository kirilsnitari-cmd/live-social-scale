import { auth, defineMcp } from "@lovable.dev/mcp-js";

import createEventTool from "./tools/create-event";
import listCommunitiesTool from "./tools/list-communities";
import listEventsTool from "./tools/list-events";
import myAgendaTool from "./tools/my-agenda";
import whoamiTool from "./tools/whoami";

// The OAuth issuer must be the direct Supabase host; the project ref is the only
// value that survives publish unchanged and is inlined at build time.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "live-social-foundation",
  title: "Live Social Foundation",
  version: "0.1.0",
  instructions:
    "Tools for Live Social — a map of live intentions for meeting people offline. Use `whoami` for the signed-in profile, `list_events` / `list_communities` to explore what is happening in a city, `my_agenda` for the user's own meetings, and `create_event` to publish a new event (needs venue coordinates and ISO 8601 UTC start/end times).",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [whoamiTool, listEventsTool, listCommunitiesTool, myAgendaTool, createEventTool],
});
