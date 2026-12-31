// The changelog's Worker routes (worker/changelog.ts): switched off by default, writes only with a valid GitHub
// Actions OIDC token, every line re-validated, images only image/webp up to 1 MB and only from our own path.
// KV and R2 are in-memory fakes; the OIDC key is a throwaway made in the test. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import worker from '../index.ts';
import { ENTRIES_KEY, INGEST_PATH, handleChangelog, type ChangelogEnv, type KvLike, type R2Like } from '../changelog.ts';
import { OIDC_AUDIENCE, OIDC_ISSUER, OIDC_REF, OIDC_REPOSITORY, OIDC_REPOSITORY_ID, OIDC_REPOSITORY_OWNER_ID, OIDC_WORKFLOW_REF, type Claims } from '../github-oidc.ts';

const NOW = 1_800_000_000_000;
const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const pair = (await crypto.subtle.generateKey(rsa, true, ['sign', 'verify'])) as CryptoKeyPair;
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
const keys = async (kid: string) => (kid === 'k1' ? jwk : null);

const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const claims = (): Claims => ({
  iss: OIDC_ISSUER, aud: OIDC_AUDIENCE, repository: OIDC_REPOSITORY, repository_owner: 'gkantsios', repository_id: OIDC_REPOSITORY_ID, repository_owner_id: OIDC_REPOSITORY_OWNER_ID, ref: OIDC_REF, ref_type: 'branch',
  job_workflow_ref: OIDC_WORKFLOW_REF, runner_environment: 'github-hosted', iat: NOW / 1000 - 5, exp: NOW / 1000 + 300,
});
async function token(c: Claims = claims()) {
  const head = `${b64url(JSON.stringify({ alg: 'RS256', kid: 'k1' }))}.${b64url(JSON.stringify(c))}`;
  return `${head}.${b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head)))}`;
}

function fakeEnv(enabled = 'true') {
  const kv = new Map<string, string>();
  const r2 = new Map<string, { bytes: ArrayBuffer; options: unknown }>();
  const KV: KvLike = { get: async (k) => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v) };
  const r2Calls: string[] = []; // which R2 methods ran, to prove HEAD never opens a body stream
  const R2: R2Like = {
    get: async (k) => {
      r2Calls.push('get');
      const o = r2.get(k);
      return o ? { body: new Response(o.bytes).body!, size: o.bytes.byteLength } : null;
    },
    head: async (k) => (r2Calls.push('head'), r2.has(k) ? { size: r2.get(k)!.bytes.byteLength } : null),
    put: async (k, bytes, options) => void r2.set(k, { bytes, options }),
  };
  const env: ChangelogEnv = { CHANGELOG_ENABLED: enabled, CHANGELOG_KV: KV, CHANGELOG_IMAGES: R2 };
  return { env, kv, r2, r2Calls };
}

// A tiny but real WebP container header: "RIFF" <size> "WEBP" plus filler.
const webp = (size = 64): Uint8Array<ArrayBuffer> => {
  const b = new Uint8Array(size);
  b.set([0x52, 0x49, 0x46, 0x46, size - 8, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
  return b;
};
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const entry = (over: Record<string, unknown> = {}): Record<string, any> => ({ id: 'abc123ef', date: '2026-12-30T15:20:00Z', text: 'See exact cents for taxes, tips, balances and refunds.', ...over });

async function ingest(env: ChangelogEnv, entries: unknown, image?: { bytes: Uint8Array<ArrayBuffer>; type?: string }, opts: { auth?: string | null; method?: string } = {}) {
  const form = new FormData();
  form.set('entries', typeof entries === 'string' ? entries : JSON.stringify(entries));
  if (image) form.set('image', new File([image.bytes], 'shot.webp', { type: image.type ?? 'image/webp' }));
  const headers: Record<string, string> = {};
  const auth = opts.auth === undefined ? `Bearer ${await token()}` : opts.auth;
  if (auth) headers.authorization = auth;
  const req = new Request(`https://gohappli.com${INGEST_PATH}`, { method: opts.method ?? 'POST', body: opts.method === 'GET' ? undefined : form, headers });
  return (await handleChangelog(req, env, { keys, now: () => NOW }))!;
}

test('switched off (the default): every changelog route is unclaimed and the Worker answers as before', async () => {
  for (const value of [undefined, 'false', '', 'TRUE', '1']) {
    const { env } = fakeEnv(value);
    if (value === undefined) delete env.CHANGELOG_ENABLED;
    for (const path of [INGEST_PATH, '/api/changelog/entries', `/changelog/img/${'a'.repeat(64)}.webp`]) {
      assert.equal(await handleChangelog(new Request(`https://gohappli.com${path}`, { method: 'POST' }), env), null, `${value} ${path}`);
    }
  }
  const { env } = fakeEnv('false');
  const assets = { fetch: async () => new Response('site 404 page', { status: 404 }) };
  const post = await worker.fetch(new Request(`https://gohappli.com${INGEST_PATH}`, { method: 'POST' }), { ...env, ASSETS: assets } as never);
  assert.equal(post.status, 404);
  assert.deepEqual(await post.json(), { ok: false, code: 'not_found' });
  const img = await worker.fetch(new Request(`https://gohappli.com/changelog/img/${'a'.repeat(64)}.webp`), { ...env, ASSETS: assets } as never);
  assert.equal(await img.text(), 'site 404 page');
});

test('with the changelog on, an image R2 does not have (or no R2 yet) falls through to the static assets, where the built backfill images are', async () => {
  const hash = 'c'.repeat(64);
  const path = `/changelog/img/${hash}.webp`;
  const built = new Response('built image', { headers: { 'content-type': 'image/webp' } });
  const assets = { fetch: async (req: Request) => (new URL(req.url).pathname === path ? built.clone() : new Response('site 404 page', { status: 404 })) };
  // R2 bound but without this file
  const { env } = fakeEnv();
  assert.equal(await handleChangelog(new Request(`https://gohappli.com${path}`), env), null);
  assert.equal(await handleChangelog(new Request(`https://gohappli.com${path}`, { method: 'HEAD' }), env), null);
  assert.equal(await (await worker.fetch(new Request(`https://gohappli.com${path}`), { ...env, ASSETS: assets } as never)).text(), 'built image');
  // no R2 binding at all (before launch)
  const noR2: ChangelogEnv = { CHANGELOG_ENABLED: 'true' };
  assert.equal(await handleChangelog(new Request(`https://gohappli.com${path}`), noR2), null);
  assert.equal(await (await worker.fetch(new Request(`https://gohappli.com${path}`), { ...noR2, ASSETS: assets } as never)).text(), 'built image');
  // a file R2 does have is served from R2, not the assets
  const { env: withFile, r2 } = fakeEnv();
  r2.set(`img/${hash}.webp`, { bytes: webp(64).buffer, options: {} });
  assert.equal(await (await worker.fetch(new Request(`https://gohappli.com${path}`), { ...withFile, ASSETS: assets } as never)).arrayBuffer().then((b) => b.byteLength), 64);
  // an unknown hash is the site's own 404
  assert.equal((await worker.fetch(new Request(`https://gohappli.com/changelog/img/${'d'.repeat(64)}.webp`), { ...env, ASSETS: assets } as never)).status, 404);
});

test('a static-fallback image gets the same strict headers as an R2 one; nothing else is touched', async () => {
  const hash = 'e'.repeat(64);
  const path = `/changelog/img/${hash}.webp`;
  const loose = () => new Response('built image', { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=0, must-revalidate', etag: '"asset-etag"', 'content-security-policy': "default-src 'self'" } });
  const assets = { fetch: async (req: Request) => (new URL(req.url).pathname === path ? loose() : new Response('site 404 page', { status: 404, headers: { 'content-type': 'text/html' } })) };
  const noR2: ChangelogEnv = { CHANGELOG_ENABLED: 'true' };
  const strict = (r: Response) => {
    assert.equal(r.headers.get('content-security-policy'), "default-src 'none'; sandbox");
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('content-type'), 'image/webp');
    assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  };
  const fromStatic = await worker.fetch(new Request(`https://gohappli.com${path}`), { ...noR2, ASSETS: assets } as never);
  assert.equal(fromStatic.status, 200);
  assert.equal(await fromStatic.text(), 'built image');
  strict(fromStatic);
  assert.equal(fromStatic.headers.get('etag'), '"asset-etag"');
  strict(await worker.fetch(new Request(`https://gohappli.com${path}`, { method: 'HEAD' }), { ...noR2, ASSETS: assets } as never));
  // R2 bound but without the file: still the static file, still strict
  const { env } = fakeEnv();
  strict(await worker.fetch(new Request(`https://gohappli.com${path}`), { ...env, ASSETS: assets } as never));
  // the same headers come from R2
  const { env: withFile, r2 } = fakeEnv();
  r2.set(`img/${hash}.webp`, { bytes: webp(64).buffer, options: {} });
  strict(await worker.fetch(new Request(`https://gohappli.com${path}`), { ...withFile, ASSETS: assets } as never));
  // a 304 from the assets is hardened too
  const notModified = { fetch: async () => new Response(null, { status: 304, headers: { etag: '"asset-etag"' } }) };
  const nm = await worker.fetch(new Request(`https://gohappli.com${path}`), { ...noR2, ASSETS: notModified } as never);
  assert.equal(nm.status, 304);
  strict(nm);
  // a missing image stays the site's own 404, untouched
  const missing = await worker.fetch(new Request(`https://gohappli.com/changelog/img/${'f'.repeat(64)}.webp`), { ...noR2, ASSETS: assets } as never);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('content-type'), 'text/html');
  assert.equal(missing.headers.get('content-security-policy'), null);
  // other paths are untouched
  const page = await worker.fetch(new Request('https://gohappli.com/changelog/'), { ...noR2, ASSETS: { fetch: async () => loose() } } as never);
  assert.equal(page.headers.get('content-type'), 'application/octet-stream');
  assert.equal(page.headers.get('content-security-policy'), "default-src 'self'");
  // switched off: the assets' answer passes through exactly as it was
  for (const off of [undefined, 'false', 'TRUE']) {
    const e: ChangelogEnv = off === undefined ? {} : { CHANGELOG_ENABLED: off };
    const r = await worker.fetch(new Request(`https://gohappli.com${path}`), { ...e, ASSETS: assets } as never);
    assert.equal(r.headers.get('content-type'), 'application/octet-stream');
    assert.equal(r.headers.get('content-security-policy'), "default-src 'self'");
  }
});

test('write needs POST and a valid GitHub OIDC token; nothing is stored without one', async () => {
  const { env, kv } = fakeEnv();
  assert.equal((await ingest(env, [entry()], undefined, { method: 'GET' })).status, 405);
  for (const auth of [null, 'Basic abc', 'Bearer', 'Bearer not.a.token', `Bearer ${(await token()).slice(0, -4)}AAAA`]) {
    const res = await ingest(env, [entry()], undefined, { auth });
    assert.equal(res.status, 401, String(auth));
    assert.deepEqual(await res.json(), { ok: false, code: 'unauthorized' });
  }
  for (const bad of [{ repository: 'gkantsios/happli-website' }, { repository_id: '1' }, { repository_owner_id: '2' }, { ref: 'refs/heads/feature' }, { aud: 'https://gohappli.com' }, { job_workflow_ref: 'gkantsios/happli-coo/.github/workflows/x.yml@refs/heads/main' }, { exp: NOW / 1000 - 600 }]) {
    assert.equal((await ingest(env, [entry()], undefined, { auth: `Bearer ${await token({ ...claims(), ...bad })}` })).status, 401, JSON.stringify(bad));
  }
  assert.equal(kv.size, 0);
});

test('a valid write stores sanitized entries; they can be read back, newest first, and updated by id', async () => {
  const { env, kv } = fakeEnv();
  const res = await ingest(env, [entry(), entry({ id: 'older001', date: '2026-12-20T10:00:00Z', text: 'Send yourself a test of any automatic message first.' })]);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, written: 2, total: 2, image: null });
  assert.ok(kv.has(ENTRIES_KEY));

  await ingest(env, [entry({ text: 'See exact cents for taxes, tips and refunds everywhere.' })]); // same id: replaced
  const read = await handleChangelog(new Request('https://gohappli.com/api/changelog/entries'), env);
  const body = (await read!.json()) as { entries: { id: string; text: string }[] };
  assert.deepEqual(body.entries.map((e) => e.id), ['abc123ef', 'older001']);
  assert.equal(body.entries[0].text, 'See exact cents for taxes, tips and refunds everywhere.');
  assert.equal(read!.headers.get('cache-control'), 'no-store');
  assert.equal((await handleChangelog(new Request('https://gohappli.com/api/changelog/entries', { method: 'POST' }), env))!.status, 405);
});

test('launch: bindings present but nothing stored yet (empty KV) reads as 200 with an empty list, so the first backfill-only build succeeds', async () => {
  const { env, kv } = fakeEnv();
  assert.equal(kv.has(ENTRIES_KEY), false);
  const direct = await handleChangelog(new Request('https://gohappli.com/api/changelog/entries'), env);
  assert.equal(direct!.status, 200);
  assert.deepEqual(await direct!.json(), { entries: [] });
  assert.equal(direct!.headers.get('cache-control'), 'no-store');
  // The same through the Worker's own entry point, as the build's loader calls it.
  const assets = { fetch: async () => new Response('assets', { status: 404 }) };
  const viaWorker = await worker.fetch(new Request('https://gohappli.com/api/changelog/entries'), { ...env, ASSETS: assets } as never);
  assert.equal(viaWorker.status, 200);
  assert.deepEqual(await viaWorker.json(), { entries: [] });
  // An empty-string value (a key that was emptied) is also just "nothing stored".
  kv.set(ENTRIES_KEY, '');
  assert.deepEqual(await (await handleChangelog(new Request('https://gohappli.com/api/changelog/entries'), env))!.json(), { entries: [] });
});

test('text is re-checked: URLs, emails, phones, markup, extra fields and duplicate ids are all refused', async () => {
  const { env, kv } = fakeEnv();
  for (const bad of [
    entry({ text: 'Read more at https://gohappli.com/changelog today.' }),
    entry({ text: 'Visit gohappli.com for the new booking page.' }),
    entry({ text: 'Email hello@gohappli.com about the new booking page.' }),
    entry({ text: 'Call 704-555-0142 about the new booking page please.' }),
    entry({ text: 'Book <script>alert(1)</script> faster than before today.' }),
    entry({ id: 'PR 701' }),
    entry({ date: 'soon' }),
    entry({ author: 'someone' }),
    entry({ link: { label: 'App Store', href: 'https://apps.apple.com/us/app/happli/id6839446516' } }), // links exist only in the checked-in backfill
    entry({ headline: true }),
    entry({ image: { src: 'https://evil.example/x.webp', alt: 'Sample appointment screen with demo data', width: 10, height: 10 } }),
  ]) {
    const res = await ingest(env, [bad]);
    assert.equal(res.status, 422, JSON.stringify(bad));
    const out = (await res.json()) as { code: string; message?: string };
    assert.equal(out.code, 'invalid_entries');
    assert.ok(!JSON.stringify(out).includes('hello@'), 'the rejected text is not echoed');
  }
  assert.equal((await ingest(env, [entry(), entry()])).status, 422);
  assert.equal((await ingest(env, 'not json')).status, 400);
  assert.equal((await ingest(env, { not: 'a list' })).status, 422);
  assert.equal((await ingest(env, Array.from({ length: 51 }, (_, i) => entry({ id: `id-${String(i).padStart(4, '0')}` })))).status, 422);
  assert.equal(kv.size, 0);
});

test('an image must be image/webp, a real WebP, and at most 1 MB; it is stored under its SHA-256', async () => {
  const { env, r2 } = fakeEnv();
  const bytes = webp(200);
  const hash = sha(bytes);
  const withImage = entry({ image: { src: `/changelog/img/${hash}.webp`, alt: 'Sample appointment screen with demo data', width: 1200, height: 750 } });

  assert.equal((await ingest(env, [withImage], { bytes, type: 'image/png' })).status, 415);
  assert.equal((await ingest(env, [withImage], { bytes, type: 'image/svg+xml' })).status, 415);
  assert.equal((await ingest(env, [withImage], { bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>') })).status, 415);
  assert.equal((await ingest(env, [withImage], { bytes: webp(1024 * 1024 + 1) })).status, 413);
  assert.equal(r2.size, 0);

  const ok = await ingest(env, [withImage], { bytes });
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { image: string }).image, `/changelog/img/${hash}.webp`);
  const stored = r2.get(`img/${hash}.webp`)!;
  assert.deepEqual(stored.options, { httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' } });

  assert.equal((await ingest(env, [entry({ id: 'exactly1mb', image: { ...withImage.image, src: `/changelog/img/${sha(webp(1024 * 1024))}.webp` } })], { bytes: webp(1024 * 1024) })).status, 200);
});

test('an entry can only point at the uploaded image or one already stored', async () => {
  const { env } = fakeEnv();
  const bytes = webp(100);
  const image = (hash: string) => ({ src: `/changelog/img/${hash}.webp`, alt: 'Sample appointment screen with demo data', width: 800, height: 500 });
  // names an image that was never stored
  assert.equal((await ingest(env, [entry({ image: image('b'.repeat(64)) })])).status, 422);
  // names a different image than the one uploaded
  assert.equal((await ingest(env, [entry({ image: image('b'.repeat(64)) })], { bytes })).status, 422);
  // upload once, reuse by a later entry without re-uploading
  assert.equal((await ingest(env, [entry({ image: image(sha(bytes)) })], { bytes })).status, 200);
  assert.equal((await ingest(env, [entry({ id: 'second01', image: image(sha(bytes)) })])).status, 200);
});

test('images are served from R2 with long cache headers and an image content type only', async () => {
  const { env, r2Calls } = fakeEnv();
  const bytes = webp(120);
  const hash = sha(bytes);
  await ingest(env, [entry({ image: { src: `/changelog/img/${hash}.webp`, alt: 'Sample appointment screen with demo data', width: 800, height: 500 } })], { bytes });

  const res = (await handleChangelog(new Request(`https://gohappli.com/changelog/img/${hash}.webp`), env))!;
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/webp');
  assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('content-security-policy')!, /default-src 'none'/);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), bytes);

  const cached = (await handleChangelog(new Request(`https://gohappli.com/changelog/img/${hash}.webp`, { headers: { 'if-none-match': `"${hash}"` } }), env))!;
  assert.equal(cached.status, 304);
  r2Calls.length = 0;
  const head = (await handleChangelog(new Request(`https://gohappli.com/changelog/img/${hash}.webp`, { method: 'HEAD' }), env))!;
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal(head.headers.get('content-length'), '120');
  assert.equal(head.headers.get('content-type'), 'image/webp');
  assert.equal(head.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.deepEqual(r2Calls, ['head'], 'HEAD uses head() only: get() would open a body stream that is never read');
  assert.equal(await handleChangelog(new Request(`https://gohappli.com/changelog/img/${'c'.repeat(64)}.webp`, { method: 'HEAD' }), env), null);

  // not found, bad names and other methods
  assert.equal(await handleChangelog(new Request(`https://gohappli.com/changelog/img/${'c'.repeat(64)}.webp`), env), null);
  for (const path of [`/changelog/img/${hash}.png`, `/changelog/img/${hash.toUpperCase()}.webp`, '/changelog/img/../../x.webp', `/changelog/img/${hash}.webp/x`, '/changelog/img/short.webp']) {
    assert.equal(await handleChangelog(new Request(`https://gohappli.com${path}`), env), null, path);
  }
  assert.equal((await handleChangelog(new Request(`https://gohappli.com/changelog/img/${hash}.webp`, { method: 'PUT' }), env))!.status, 405);
});

test('with the storage bindings missing the routes say "not configured" rather than failing', async () => {
  const { env } = fakeEnv();
  delete env.CHANGELOG_KV;
  delete env.CHANGELOG_IMAGES;
  assert.equal((await ingest(env, [entry()])).status, 503);
  assert.equal((await handleChangelog(new Request('https://gohappli.com/api/changelog/entries'), env))!.status, 503);
  assert.equal(await handleChangelog(new Request(`https://gohappli.com/changelog/img/${'a'.repeat(64)}.webp`), env), null);
});

test('an oversized or non-multipart body is refused after authentication', async () => {
  const { env } = fakeEnv();
  const auth = `Bearer ${await token()}`;
  const post = (init: RequestInit) => handleChangelog(new Request(`https://gohappli.com${INGEST_PATH}`, { method: 'POST', headers: { authorization: auth, ...(init.headers as object) }, body: init.body }), env, { keys, now: () => NOW });
  assert.equal((await post({ headers: { 'content-type': 'application/json' }, body: '{}' }))!.status, 415);
  assert.equal((await post({ headers: { 'content-type': 'multipart/form-data; boundary=x', 'content-length': String(5 * 1024 * 1024) }, body: 'x' }))!.status, 413);
});

test('a stored (KV) entry that carries a link or headline fails closed on the read path: no entries are served', async () => {
  for (const bad of [
    { ...entry(), link: { label: 'App Store', href: 'https://apps.apple.com/us/app/happli/id6839446516' } },
    { ...entry(), headline: true },
  ]) {
    const { env, kv } = fakeEnv();
    kv.set('entries:v1', JSON.stringify([entry({ id: 'okok0001' }), bad]));
    const res = (await handleChangelog(new Request('https://gohappli.com/api/changelog/entries'), env))!;
    assert.equal(res.status, 500);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.code, 'storage_error');
    assert.equal(body.entries, undefined, 'nothing is served from a store that holds a link');
    assert.doesNotMatch(JSON.stringify(body), /apps\.apple\.com/);
  }
});
