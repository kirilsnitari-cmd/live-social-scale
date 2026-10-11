import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/i18n", () => ({ getLocale: () => "en" }));
import { geocodeAddress } from "../geocode";

describe("company meeting point lookup", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("rejects a city-centre response even if it has coordinates", async () => {
    vi.stubEnv("VITE_LOVABLE_CONNECTOR_MAPBOX_PUBLIC_TOKEN", "test-public-token");
    const fetcher = vi.fn(async (_url: string) => ({
      ok: true,
      json: async () => ({
        features: [{ center: [33, 34], place_name: "Limassol", place_type: ["place"] }],
      }),
    }));
    vi.stubGlobal("fetch", fetcher);
    expect(await geocodeAddress("Limassol", null, { requireVenue: true })).toBeNull();
    const url = new URL(fetcher.mock.calls[0][0] as unknown as string);
    expect(url.searchParams.get("types")).toBe("address,poi");
  });
  it("accepts an explicit address and leaves ordinary event lookup compatible", async () => {
    vi.stubEnv("VITE_LOVABLE_CONNECTOR_MAPBOX_PUBLIC_TOKEN", "test-public-token");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          features: [
            {
              center: [33.1, 34.7],
              place_name: "10 Example Street",
              place_type: ["address"],
            },
          ],
        }),
      })),
    );
    expect(await geocodeAddress("10 Example Street", null, { requireVenue: true })).toEqual({
      lng: 33.1,
      lat: 34.7,
      label: "10 Example Street",
    });
    expect(await geocodeAddress("10 Example Street")).not.toBeNull();
  });
});
