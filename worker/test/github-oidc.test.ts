// GitHub Actions OIDC checks for the changelog write endpoint. Tokens are built here from fixture claims and a
// throwaway RSA key made in the test; no live token, no network. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OIDC_AUDIENCE,
  OIDC_ISSUER,
  OIDC_REF,
  OIDC_REPOSITORY,
  OIDC_REPOSITORY_ID,
  OIDC_REPOSITORY_OWNER_ID,
  OIDC_WORKFLOW_REF,
  checkClaims,
  githubKeyProvider,
  verifyGithubToken,
  type Claims,
  type Jwk,
} from '../github-oidc.ts';

const NOW = 1_800_000_000;
const goodClaims = (): Claims => ({
  iss: OIDC_ISSUER,
  aud: OIDC_AUDIENCE,
  sub: `repo:${OIDC_REPOSITORY}:ref:${OIDC_REF}`,
  repository: OIDC_REPOSITORY,
  repository_owner: 'gkantsios',
  repository_id: OIDC_REPOSITORY_ID,
  repository_owner_id: OIDC_REPOSITORY_OWNER_ID,
  ref: OIDC_REF,
  ref_type: 'branch',
  job_workflow_ref: OIDC_WORKFLOW_REF,
  runner_environment: 'github-hosted',
  iat: NOW - 10,
  nbf: NOW - 10,
  exp: NOW + 290,
});

test('the fixture claims of the happli-coo changelog workflow on main pass', () => {
  assert.equal(checkClaims(goodClaims(), NOW), null);
  assert.equal(checkClaims({ ...goodClaims(), aud: [OIDC_AUDIENCE] }, NOW), null);
});

test('every wrong claim is refused, with the reason', () => {
  const cases: [string, Partial<Claims>][] = [
    ['issuer', { iss: 'https://evil.example' }],
    ['audience', { aud: 'https://gohappli.com' }],
    ['audience', { aud: [OIDC_AUDIENCE, 'https://other.example'] }],
    ['audience', { aud: undefined }],
    ['repository', { repository: 'gkantsios/happli-website' }],
    ['repository', { repository: 'attacker/happli-coo' }],
    ['repository_owner', { repository_owner: 'attacker' }],
    ['repository_id', { repository_id: '1' }],
    ['repository_id', { repository_id: 1266532829 }], // GitHub sends ids as strings
    ['repository_id', { repository_id: undefined }],
    ['repository_owner_id', { repository_owner_id: '2' }],
    ['repository_owner_id', { repository_owner_id: undefined }],
    ['ref', { ref: 'refs/heads/some-branch' }],
    ['ref', { ref: 'refs/pull/701/merge' }],
    ['ref', { ref: 'refs/tags/main' }],
    ['ref', { ref_type: 'tag' }],
    ['workflow', { job_workflow_ref: 'gkantsios/happli-coo/.github/workflows/other.yml@refs/heads/main' }],
    ['workflow', { job_workflow_ref: OIDC_WORKFLOW_REF.replace('refs/heads/main', 'refs/heads/branch') }],
    ['workflow', { job_workflow_ref: undefined }],
    ['runner', { runner_environment: 'self-hosted' }],
    ['times', { exp: undefined }],
    ['times', { iat: undefined }],
    ['expired', { exp: NOW - 120 }],
    ['issued_in_future', { iat: NOW + 600 }],
    ['too_old', { iat: NOW - 3600, exp: NOW + 100 }],
    ['not_yet_valid', { nbf: NOW + 600 }],
  ];
  for (const [reason, override] of cases) assert.equal(checkClaims({ ...goodClaims(), ...override }, NOW), reason, JSON.stringify(override));
});

// ---- signatures: a throwaway key stands in for GitHub's ----
const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
async function makeKey(kid: string) {
  const pair = (await crypto.subtle.generateKey(rsa, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid, use: 'sig' } as Jwk;
  return { priv: pair.privateKey, jwk };
}
async function sign(claims: Claims, key: CryptoKey, header: Record<string, unknown> = { alg: 'RS256', typ: 'JWT', kid: 'k1' }) {
  const head = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
  return `${head}.${b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head)))}`;
}

test('a correctly signed token with the right claims verifies', async () => {
  const k = await makeKey('k1');
  const res = await verifyGithubToken(await sign(goodClaims(), k.priv), async (kid) => (kid === 'k1' ? k.jwk : null), NOW);
  assert.equal(res.ok, true);
});

test('a token signed by another key, with a bad kid, alg, or shape is refused', async () => {
  const k = await makeKey('k1');
  const other = await makeKey('k1');
  const provider = async (kid: string) => (kid === 'k1' ? k.jwk : null);
  const token = await sign(goodClaims(), k.priv);
  const [h, p, s] = token.split('.');

  const forged = await verifyGithubToken(await sign(goodClaims(), other.priv), provider, NOW);
  assert.deepEqual(forged, { ok: false, reason: 'signature' });

  const tampered = await verifyGithubToken(`${h}.${b64url(JSON.stringify({ ...goodClaims(), repository: 'attacker/x' }))}.${s}`, provider, NOW);
  assert.deepEqual(tampered, { ok: false, reason: 'signature' });

  const unknownKid = await verifyGithubToken(await sign(goodClaims(), k.priv, { alg: 'RS256', kid: 'nope' }), provider, NOW);
  assert.deepEqual(unknownKid, { ok: false, reason: 'unknown_key' });

  for (const alg of ['none', 'HS256', 'RS512']) {
    const res = await verifyGithubToken(await sign(goodClaims(), k.priv, { alg, kid: 'k1' }), provider, NOW);
    assert.deepEqual(res, { ok: false, reason: 'algorithm' }, alg);
  }

  for (const bad of ['', 'abc', `${h}.${p}`, `${h}.${p}.${s}.x`, `${h}.!!.${s}`, 'a'.repeat(9000)]) {
    assert.equal((await verifyGithubToken(bad, provider, NOW)).ok, false, bad.slice(0, 20));
  }
});

test('a validly signed token with a wrong claim is still refused', async () => {
  const k = await makeKey('k1');
  const provider = async () => k.jwk;
  const res = await verifyGithubToken(await sign({ ...goodClaims(), ref: 'refs/heads/feature' }, k.priv), provider, NOW);
  assert.deepEqual(res, { ok: false, reason: 'ref' });
});

test('the key provider caches GitHub keys and refetches an unknown kid at most once a minute', async () => {
  const k = await makeKey('k1');
  let fetches = 0;
  let clock = 1_000_000;
  const provider = githubKeyProvider(async () => { fetches++; return [k.jwk]; }, () => clock);
  assert.equal((await provider('k1'))?.kid, 'k1');
  assert.equal((await provider('k1'))?.kid, 'k1');
  assert.equal(fetches, 1);
  assert.equal(await provider('x'), null); // 0s after the fetch: no refetch
  assert.equal(fetches, 1);
  clock += 61_000;
  assert.equal(await provider('x'), null); // a minute on: one refetch
  assert.equal(fetches, 2);
  assert.equal(await provider('y'), null);
  assert.equal(fetches, 2);
  clock += 61 * 60_000; // the cache is an hour old: refetched even for a known kid
  assert.equal((await provider('k1'))?.kid, 'k1');
  assert.equal(fetches, 3);
});

test('if GitHub cannot be reached the provider answers from what it has, or null', async () => {
  const k = await makeKey('k1');
  let up = true;
  let clock = 1_000_000;
  const provider = githubKeyProvider(async () => { if (!up) throw new Error('down'); return [k.jwk]; }, () => clock);
  assert.equal((await provider('k1'))?.kid, 'k1');
  up = false;
  clock += 2 * 60 * 60_000;
  assert.equal((await provider('k1'))?.kid, 'k1');
  assert.equal(await githubKeyProvider(async () => { throw new Error('down'); })('k1'), null);
});
