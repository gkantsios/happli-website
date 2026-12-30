// Verifies a GitHub Actions OIDC token (a JWT signed by GitHub) for the changelog write endpoint.
// Only a job of one specific workflow on the happli-coo main branch may write. Nothing here is a secret: the
// signing keys are GitHub's public JWKS. The claim checks (checkClaims) are pure and tested with fixtures.

export const OIDC_ISSUER = 'https://token.actions.githubusercontent.com';
export const OIDC_JWKS_URL = `${OIDC_ISSUER}/.well-known/jwks`;
/** The audience the workflow must request: `core.getIDToken('<this>')` / `?audience=<this>`. */
export const OIDC_AUDIENCE = 'https://gohappli.com/changelog-ingest';
export const OIDC_REPOSITORY = 'gkantsios/happli-coo';
export const OIDC_REPOSITORY_OWNER = 'gkantsios';
// GitHub's numeric ids for the repository and its owner (GitHub sends them as strings). Pinned as well as the names, so a
// repository later created under the same name, or a renamed or transferred one, cannot pass. Not secret.
export const OIDC_REPOSITORY_ID = '1266532829';
export const OIDC_REPOSITORY_OWNER_ID = '55145461';
export const OIDC_REF = 'refs/heads/main';
/** The workflow file (and ref) the token must come from: the `job_workflow_ref` claim, exactly. */
export const OIDC_WORKFLOW_REF = 'gkantsios/happli-coo/.github/workflows/changelog-publish.yml@refs/heads/main';

const MAX_TOKEN_LENGTH = 8192;
const CLOCK_SKEW_SECONDS = 60;
const MAX_TOKEN_AGE_SECONDS = 15 * 60;
const JWKS_MAX_AGE_MS = 60 * 60 * 1000;
const JWKS_MIN_REFETCH_MS = 60 * 1000;
const JWKS_FETCH_TIMEOUT_MS = 5000;

export type Claims = Record<string, unknown>;
export type Verified = { ok: true; claims: Claims } | { ok: false; reason: string };
export type Jwk = JsonWebKey & { kid?: string };
/** Returns the public key with this `kid`, or null. */
export type KeyProvider = (kid: string) => Promise<Jwk | null>;

/** Null when every claim is right; otherwise the first thing that is wrong (for the log, never for the caller). */
export function checkClaims(claims: Claims, nowSeconds: number): string | null {
  if (claims.iss !== OIDC_ISSUER) return 'issuer';
  const aud = claims.aud;
  if (!(aud === OIDC_AUDIENCE || (Array.isArray(aud) && aud.length === 1 && aud[0] === OIDC_AUDIENCE))) return 'audience';
  if (claims.repository !== OIDC_REPOSITORY) return 'repository';
  if (claims.repository_owner !== OIDC_REPOSITORY_OWNER) return 'repository_owner';
  if (claims.repository_id !== OIDC_REPOSITORY_ID) return 'repository_id';
  if (claims.repository_owner_id !== OIDC_REPOSITORY_OWNER_ID) return 'repository_owner_id';
  if (claims.ref !== OIDC_REF || claims.ref_type !== 'branch') return 'ref';
  if (claims.job_workflow_ref !== OIDC_WORKFLOW_REF) return 'workflow';
  if (claims.runner_environment !== 'github-hosted') return 'runner';
  const { exp, nbf, iat } = claims;
  if (typeof exp !== 'number' || typeof iat !== 'number') return 'times';
  if (exp < nowSeconds - CLOCK_SKEW_SECONDS) return 'expired';
  if (iat > nowSeconds + CLOCK_SKEW_SECONDS) return 'issued_in_future';
  if (nowSeconds - iat > MAX_TOKEN_AGE_SECONDS) return 'too_old';
  if (nbf !== undefined && (typeof nbf !== 'number' || nbf > nowSeconds + CLOCK_SKEW_SECONDS)) return 'not_yet_valid';
  return null;
}

function b64urlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function parseJson(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Checks the signature (RS256 only), then the claims. Never throws. */
export async function verifyGithubToken(token: string, getKey: KeyProvider, nowSeconds: number): Promise<Verified> {
  try {
    if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: 'format' };
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return { ok: false, reason: 'format' };
    const header = parseJson(b64urlToBytes(parts[0]!));
    const claims = parseJson(b64urlToBytes(parts[1]!));
    if (!header || !claims) return { ok: false, reason: 'format' };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return { ok: false, reason: 'algorithm' };
    const jwk = await getKey(header.kid);
    if (!jwk || jwk.kty !== 'RSA') return { ok: false, reason: 'unknown_key' };
    const key = await crypto.subtle.importKey('jwk', { ...jwk, alg: 'RS256', ext: true, key_ops: ['verify'] }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]!), signed);
    if (!valid) return { ok: false, reason: 'signature' };
    const problem = checkClaims(claims, nowSeconds);
    return problem ? { ok: false, reason: problem } : { ok: true, claims };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/**
 * GitHub's signing keys, cached for an hour per Worker instance. An unknown `kid` refetches at most once a minute,
 * so a caller sending random key ids cannot make this Worker hammer GitHub.
 */
export function githubKeyProvider(fetchJwks: () => Promise<Jwk[]>, now: () => number = Date.now): KeyProvider {
  let keys: Jwk[] = [];
  let fetchedAt = 0;
  return async (kid) => {
    const age = now() - fetchedAt;
    const hit = () => keys.find((k) => k.kid === kid) ?? null;
    if (fetchedAt > 0 && age < JWKS_MAX_AGE_MS && hit()) return hit();
    if (fetchedAt === 0 || age >= JWKS_MIN_REFETCH_MS) {
      try {
        keys = await fetchJwks();
        fetchedAt = now();
      } catch {
        return hit();
      }
    }
    return hit();
  };
}

export async function fetchGithubJwks(): Promise<Jwk[]> {
  const res = await fetch(OIDC_JWKS_URL, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(JWKS_FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`jwks ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  return Array.isArray(body.keys) ? body.keys : [];
}
