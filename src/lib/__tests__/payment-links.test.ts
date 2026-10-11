import { describe, expect, it } from "vitest";
import { paymentLink, priceCents } from "../payment-links";

describe("external payment links", () => {
  it("accepts supported HTTPS checkout destinations", () => {
    expect(paymentLink(" https://revolut.me/anna ")).toBe("https://revolut.me/anna");
    expect(paymentLink("https://buy.stripe.com/test_123")).toBeTruthy();
    expect(paymentLink("https://paypal.me/anna/15")).toBeTruthy();
  });
  it.each([
    "javascript:alert(1)",
    "http://revolut.me/anna",
    "https://revolut.me.evil.com/anna",
    "https://revolut.me@evil.com/pay",
    "https://user:password@revolut.me/anna",
    "https://revolut.me:8443/anna",
    "https://127.0.0.1/pay",
    "https://revolut.me/",
  ])("rejects unsafe or unsupported link %s", (value) => {
    expect(paymentLink(value)).toBeNull();
  });
  it("converts decimal amounts into exact cents", () => {
    expect(priceCents("19.99")).toBe(1999);
    expect(priceCents("15,50")).toBe(1550);
    expect(priceCents("0.01")).toBe(1);
    expect(priceCents("100000")).toBe(10000000);
  });
  it.each(["0", "-10", "1e3", "NaN", "10.999", "", "100001", "1,000.00"])(
    "rejects invalid price %s",
    (value) => {
      expect(priceCents(value)).toBeNull();
    },
  );
});
