/**
 * Verify short-lived GitHub Actions OIDC tokens for the event-ingestion workflow.
 * This avoids copying a permanent ingestion secret into GitHub.
 */
const ISSUER = "https://token.actions.githubusercontent.com";
const AUDIENCE = "livesocial-event-ingestion";
const REPOSITORY = "kirilsnitari-cmd/live-social-scale";
const WORKFLOW_REF =
  "kirilsnitari-cmd/live-social-scale/.github/workflows/ingest-events.yml@refs/heads/main";
const JWKS_URL = `${ISSUER}/.well-known/jwks`;

type Claims = {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  repository?: string;
  ref?: string;
  event_name?: string;
  workflow_ref?: string;
};

type JwtHeader = { alg?: string; kid?: string };
type Jwk = JsonWebKey & { kid?: string; alg?: string };

let cachedKeys: { expiresAt: number; keys: Jwk[] } | null = null;

function decodePart<T>(part: string): T {
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as T;
}

function signatureBytes(part: string): Uint8Array {
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return new Uint8Array(Buffer.from(padded, "base64"));
}

async function githubKeys(): Promise<Jwk[]> {
  if (cachedKeys && cachedKeys.expiresAt > Date.now()) return cachedKeys.keys;
  const response = await fetch(JWKS_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("GitHub OIDC keys unavailable");
  const payload = (await response.json()) as { keys?: Jwk[] };
  const keys = payload.keys ?? [];
  if (!keys.length) throw new Error("GitHub OIDC returned no keys");
  cachedKeys = { keys, expiresAt: Date.now() + 60 * 60 * 1000 };
  return keys;
}

function audienceMatches(aud: Claims["aud"]) {
  return Array.isArray(aud) ? aud.includes(AUDIENCE) : aud === AUDIENCE;
}

export async function verifyGitHubIngestionToken(token: string): Promise<boolean> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const [encodedHeader, encodedClaims, encodedSignature] = parts;
    const header = decodePart<JwtHeader>(encodedHeader);
    const claims = decodePart<Claims>(encodedClaims);
    if (header.alg !== "RS256" || !header.kid) return false;

    const now = Math.floor(Date.now() / 1000);
    if (
      claims.iss !== ISSUER ||
      !audienceMatches(claims.aud) ||
      claims.repository !== REPOSITORY ||
      claims.ref !== "refs/heads/main" ||
      claims.workflow_ref !== WORKFLOW_REF ||
      !["schedule", "workflow_dispatch"].includes(claims.event_name ?? "") ||
      !claims.exp ||
      claims.exp < now - 30 ||
      (claims.nbf != null && claims.nbf > now + 30)
    ) {
      return false;
    }

    const jwk = (await githubKeys()).find((key) => key.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      new Uint8Array(signatureBytes(encodedSignature)).buffer,
      new TextEncoder().encode(`${encodedHeader}.${encodedClaims}`),
    );
  } catch (error) {
    console.error("[ingest] GitHub OIDC verification failed", error);
    return false;
  }
}
