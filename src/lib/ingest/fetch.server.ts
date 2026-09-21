/**
 * Bounded, allowlisted server-side fetching.
 *
 * Ingestion talks to public endpoints only, and one misbehaving host must never
 * hang or flood the worker: every request has a timeout, a response size cap
 * and a host allowlist. Nothing here ever runs in the browser.
 */

const ALLOWED_HOSTS = new Set([
  "www.limassol.org.cy",
  "www.visitcyprus.com",
  "www.agianapa.org.cy",
  "www.limassolmarina.com",
  "www.limassolagora.com",
  "www.keshlimassol.com",
  "app.ticketmaster.com",
  "api.mapbox.com",
  "etkocyprus.com",
  "www.cityofdreamsmed.com.cy",
  "www.pattihio.com.cy",
  "www.rialto.com.cy",
  "www.soldoutticketbox.com",
]);

const UA = "LiveSocialBot/1.0 (+https://livesocial.app; public event calendars)";
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 4 * 1024 * 1024;

export class FetchLimitError extends Error {}

function assertAllowed(url: string): URL {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new FetchLimitError(`Blocked protocol: ${parsed.protocol}`);
  if (!ALLOWED_HOSTS.has(parsed.hostname))
    throw new FetchLimitError(`Blocked host: ${parsed.hostname}`);
  return parsed;
}

/** Politeness spacing between requests to the same source. */
export function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchBounded(url: string, accept: string): Promise<string> {
  const parsed = assertAllowed(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(parsed.toString(), {
      signal: controller.signal,
      redirect: "follow",
      headers: { "user-agent": UA, accept },
    });
    if (!response.ok) throw new FetchLimitError(`HTTP ${response.status} for ${parsed.hostname}`);
    const length = Number(response.headers.get("content-length") ?? 0);
    if (length && length > MAX_BYTES) throw new FetchLimitError("Response too large");
    const text = await response.text();
    if (text.length > MAX_BYTES) throw new FetchLimitError("Response too large");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchText(url: string) {
  return fetchBounded(url, "application/xml, text/xml, text/html;q=0.9");
}

export async function fetchJson<T>(url: string): Promise<T> {
  const body = await fetchBounded(url, "application/json");
  return JSON.parse(body) as T;
}
