/** External checkout only. Opening a link never proves a payment. */
export const PAYMENT_HOSTS = [
  "revolut.me",
  "paypal.me",
  "www.paypal.com",
  "paypal.com",
  "buy.stripe.com",
  "checkout.revolut.com",
];

export function paymentLink(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !PAYMENT_HOSTS.includes(url.hostname)
    )
      return null;
    if (url.pathname === "/") return null;
    return url.href;
  } catch {
    return null;
  }
}

export function priceCents(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  return cents > 0 && cents <= 10000000 ? cents : null;
}

export function formatPrice(cents: number, locale: string) {
  return new Intl.NumberFormat(locale === "ru" ? "ru-RU" : "en-GB", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}
