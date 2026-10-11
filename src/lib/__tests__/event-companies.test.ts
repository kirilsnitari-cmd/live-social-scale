import { beforeEach, describe, expect, it, vi } from "vitest";
const { query, builder, from, result } = vi.hoisted(() => {
  const result = { data: [] as unknown[], error: null as unknown };
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const method of ["select", "eq", "is", "gt", "order", "limit", "maybeSingle"]) {
    builder[method] = vi.fn(() => builder);
  }
  builder.then = vi.fn((resolve: (value: unknown) => unknown) =>
    Promise.resolve(result).then(resolve),
  );
  return {
    query: vi.fn((config) => config),
    builder,
    from: vi.fn(() => builder),
    result,
  };
});
vi.mock("@tanstack/react-query", () => ({ useQuery: query }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
import { useEventCompanies, eventCompaniesKey } from "../event-companies";

describe("company discovery access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    result.data = [];
    result.error = null;
  });
  it("uses existing events RLS and restricts the public list to approved active personal groups", async () => {
    useEventCompanies("source", "viewer");
    await query.mock.calls[0][0].queryFn();
    expect(from).toHaveBeenCalledWith("events");
    expect(builder.eq.mock.calls).toEqual([
      ["external_event_id", "source"],
      ["visibility", "public"],
      ["status", "active"],
      ["review_status", "approved"],
    ]);
    expect(builder.is).toHaveBeenCalledWith("community_id", null);
    expect(builder.gt).toHaveBeenCalledWith("ends_at", expect.any(String));
    expect(builder.limit).toHaveBeenCalledWith(20);
  });
  it("keeps guest and signed-in cached results separate", () => {
    expect(eventCompaniesKey("source", null)).not.toEqual(eventCompaniesKey("source", "viewer"));
  });
  it("surfaces errors instead of presenting an unavailable schema as an empty list", async () => {
    result.error = { code: "42703", message: "column does not exist" };
    useEventCompanies("source");
    await expect(query.mock.calls[0][0].queryFn()).rejects.toEqual(result.error);
  });
});
