import { describe, expect, it } from "vitest";
import { parseEventJsonLd } from "../adapters/venue-calendars.server";

describe("venue calendar JSON-LD", () => {
  it("finds Event nodes inside arrays and @graph containers", () => {
    const html = `
      <script type="application/ld+json">
        {"@context":"https://schema.org","@graph":[
          {"@type":"Organization","name":"ETKO"},
          {"@type":"Event","name":"BEONIX","startDate":"2026-09-25T18:00:00+03:00"}
        ]}
      </script>
      <script type='application/ld+json'>
        [{"@type":["Thing","Event"],"name":"Workshop"}]
      </script>
    `;
    expect(parseEventJsonLd(html).map((event) => event.name)).toEqual(["BEONIX", "Workshop"]);
  });

  it("ignores malformed schema blocks without losing valid ones", () => {
    const html = `
      <script type="application/ld+json">{ broken }</script>
      <script type="application/ld+json">{"@type":"Event","name":"Concert"}</script>
    `;
    expect(parseEventJsonLd(html)).toHaveLength(1);
  });
});
