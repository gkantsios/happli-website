// The public changelog's storage, behind the site's Worker. SWITCHED OFF by default: while CHANGELOG_ENABLED is not
// exactly "true" every function here returns null and the Worker behaves as if these routes did not exist.
//
//   POST /api/internal/changelog    write: only a valid GitHub Actions OIDC token from the happli-coo workflow
//                                   (worker/github-oidc.ts). multipart/form-data: `entries` (JSON list) and an
//                                   optional `image` (image/webp, at most 1 MB).
//   GET  /api/changelog/entries     read: the public entries as JSON. The site build reads this (public data only).
//   GET  /changelog/img/<hash>.webp read: an image from R2, with long cache headers, image content type only.
//
// Entries live in one Workers KV key and images in R2 (bindings CHANGELOG_KV and CHANGELOG_IMAGES, declared in
// wrangler.jsonc only once the resources exist; see README). Every entry is re-validated here with the text rules in
// src/lib/changelog-entry.ts, so a bad line is rejected even if the sender's own filter missed it.
import {
  IMAGE_SRC_RE,
  MAX_ENTRIES_PER_REQUEST,
  MAX_IMAGE_BYTES,
  byNewest,
  imageSrcFor,
  parseEntries,
  type ChangelogEntry,
} from '../src/lib/changelog-entry';
import { fetchGithubJwks, githubKeyProvider, verifyGithubToken, type KeyProvider } from './github-oidc';

export interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}
export interface R2ObjectLike {
  body: ReadableStream;
  size: number;
}
export interface R2Like {
  get(key: string): Promise<R2ObjectLike | null>;
  /** Metadata only: no body stream to open or cancel. */
  head(key: string): Promise<{ size: number } | null>;
  put(key: string, value: ArrayBuffer, options: { httpMetadata: { contentType: string; cacheControl: string } }): Promise<unknown>;
}
export interface ChangelogEnv {
  CHANGELOG_ENABLED?: string;
  CHANGELOG_KV?: KvLike;
  CHANGELOG_IMAGES?: R2Like;
}

export const ENTRIES_KEY = 'entries:v1';
export const INGEST_PATH = '/api/internal/changelog';
export const ENTRIES_PATH = '/api/changelog/entries';
const IMAGE_PATH_RE = /^\/changelog\/img\/([a-f0-9]{64})\.webp$/;
/** Entries kept in storage; the oldest drop off past this. */
const MAX_STORED_ENTRIES = 2000;
const MAX_FIELD_BYTES = 128 * 1024;
const MAX_BODY_BYTES = MAX_IMAGE_BYTES + MAX_FIELD_BYTES + 16 * 1024;

export const isChangelogEnabled = (env: ChangelogEnv) => env.CHANGELOG_ENABLED === 'true';

export type ChangelogDeps = { keys?: KeyProvider; now?: () => number };
const defaultKeys = githubKeyProvider(fetchGithubJwks);

const SAFE_HEADERS = { 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' };
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...SAFE_HEADERS, ...extra } });
const err = (status: number, code: string, message?: string) => json({ ok: false, code, ...(message ? { message } : {}) }, status);

/** Null when the request is not for the changelog, or the changelog is switched off. */
export async function handleChangelog(request: Request, env: ChangelogEnv, deps: ChangelogDeps = {}): Promise<Response | null> {
  if (!isChangelogEnabled(env)) return null;
  const { pathname } = new URL(request.url);
  if (pathname === INGEST_PATH) return ingest(request, env, deps);
  if (pathname === ENTRIES_PATH) return readEntries(request, env);
  if (IMAGE_PATH_RE.test(pathname)) return serveImage(request, env, IMAGE_PATH_RE.exec(pathname)![1]!);
  return null;
}

async function loadStored(kv: KvLike): Promise<ChangelogEntry[]> {
  const raw = await kv.get(ENTRIES_KEY);
  if (!raw) return [];
  const parsed = parseEntries(JSON.parse(raw));
  if (!parsed.ok) throw new Error(`stored entries are invalid: ${parsed.error}`);
  return parsed.value;
}

async function readEntries(request: Request, env: ChangelogEnv): Promise<Response> {
  if (request.method !== 'GET') return err(405, 'method_not_allowed');
  if (!env.CHANGELOG_KV) return err(503, 'not_configured');
  try {
    return json({ entries: (await loadStored(env.CHANGELOG_KV)).sort(byNewest) });
  } catch {
    return err(500, 'storage_error');
  }
}

/** What every changelog image is sent with, whichever store it comes from (R2 below, or the built static file). */
const IMAGE_HEADERS = {
  'content-type': 'image/webp',
  'cache-control': 'public, max-age=31536000, immutable',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; sandbox",
};

/**
 * The static-assets fallback (the backfill images built into dist/changelog/img/) gets the same strict headers as an
 * R2 one. Applied by worker/index.ts to what env.ASSETS answered, only while the changelog is on, only for a changelog
 * image path, and only for a 200 or 304 (a 404 is left as the site's own). public/_headers is not used for this: it would
 * also change the default build's dist/_headers, which must stay identical while the changelog is off. The assets'
 * own ETag is kept.
 */
export function hardenStaticImage(request: Request, env: ChangelogEnv, response: Response): Response {
  if (!isChangelogEnabled(env)) return response;
  if (request.method !== 'GET' && request.method !== 'HEAD') return response;
  if (!IMAGE_PATH_RE.test(new URL(request.url).pathname)) return response;
  if (response.status !== 200 && response.status !== 304) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(IMAGE_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function serveImage(request: Request, env: ChangelogEnv, hash: string): Promise<Response | null> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return err(405, 'method_not_allowed');
  if (!env.CHANGELOG_IMAGES) return null;
  const headers = { ...IMAGE_HEADERS, etag: `"${hash}"` };
  if (request.headers.get('if-none-match') === `"${hash}"`) return new Response(null, { status: 304, headers });
  // HEAD reads the metadata only, so no R2 body stream is opened and left unread.
  if (request.method === 'HEAD') {
    const meta = await env.CHANGELOG_IMAGES.head(`img/${hash}.webp`);
    return meta ? new Response(null, { headers: { ...headers, 'content-length': String(meta.size) } }) : null;
  }
  const object = await env.CHANGELOG_IMAGES.get(`img/${hash}.webp`);
  if (!object) return null;
  return new Response(object.body, { headers: { ...headers, 'content-length': String(object.size) } });
}

/** The request body, or null if it is longer than max (stops reading as soon as it is). */
async function readLimited(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) return null;
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
// "RIFF" <size> "WEBP": a real WebP container, not just a file that claims the type.
const looksLikeWebp = (b: Uint8Array) =>
  b.byteLength > 12 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP';

async function ingest(request: Request, env: ChangelogEnv, deps: ChangelogDeps): Promise<Response> {
  if (request.method !== 'POST') return err(405, 'method_not_allowed');

  // 1. Who is calling. Nothing else is read until the token checks out.
  const bearer = /^Bearer ([A-Za-z0-9._-]+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const now = deps.now ?? Date.now;
  const verified = bearer ? await verifyGithubToken(bearer, deps.keys ?? defaultKeys, Math.floor(now() / 1000)) : null;
  if (!verified || !verified.ok) {
    // The reason goes to the log (never the token), not to the caller.
    console.warn('changelog ingest rejected:', verified ? verified.reason : 'no bearer token');
    return err(401, 'unauthorized');
  }
  if (!env.CHANGELOG_KV || !env.CHANGELOG_IMAGES) return err(503, 'not_configured');

  // 2. The payload.
  if (!/^multipart\/form-data;/i.test(request.headers.get('content-type') ?? '')) return err(415, 'unsupported_media_type');
  const body = await readLimited(request, MAX_BODY_BYTES);
  if (!body) return err(413, 'too_large');
  let form: FormData;
  try {
    form = await new Response(body, { headers: { 'content-type': request.headers.get('content-type')! } }).formData();
  } catch {
    return err(400, 'bad_request', 'could not read the form');
  }
  const rawEntries = form.get('entries');
  if (typeof rawEntries !== 'string' || rawEntries.length > MAX_FIELD_BYTES) return err(400, 'bad_request', 'entries is missing or too long');
  let entriesJson: unknown;
  try {
    entriesJson = JSON.parse(rawEntries);
  } catch {
    return err(400, 'bad_request', 'entries is not JSON');
  }
  const parsed = parseEntries(entriesJson, MAX_ENTRIES_PER_REQUEST);
  if (!parsed.ok) return err(422, 'invalid_entries', parsed.error);
  const incoming = parsed.value;

  // 3. The optional image: image/webp, at most 1 MB, a real WebP file. Its name is the SHA-256 of its bytes.
  let imageHash: string | null = null;
  let imageBytes: ArrayBuffer | null = null;
  const image = form.get('image');
  if (image !== null) {
    if (typeof image === 'string') return err(400, 'bad_request', 'image must be a file');
    if (image.type !== 'image/webp') return err(415, 'unsupported_image_type');
    if (image.size > MAX_IMAGE_BYTES) return err(413, 'image_too_large');
    imageBytes = await image.arrayBuffer();
    if (!looksLikeWebp(new Uint8Array(imageBytes))) return err(415, 'unsupported_image_type');
    imageHash = hex(await crypto.subtle.digest('SHA-256', imageBytes));
  }

  // 4. Every image an entry names is this upload, or one already stored. Nothing else can be linked.
  for (const entry of incoming) {
    if (!entry.image) continue;
    const hash = IMAGE_SRC_RE.exec(entry.image.src)![1]!;
    if (hash === imageHash) continue;
    if (!(await env.CHANGELOG_IMAGES.head(`img/${hash}.webp`))) return err(422, 'invalid_entries', 'entry image is not stored');
  }

  // 5. Store: the image first (so no entry ever points at a missing file), then the entries.
  try {
    if (imageHash && imageBytes) {
      await env.CHANGELOG_IMAGES.put(`img/${imageHash}.webp`, imageBytes, {
        httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
      });
    }
    const byId = new Map((await loadStored(env.CHANGELOG_KV)).map((e) => [e.id, e]));
    for (const entry of incoming) byId.set(entry.id, entry);
    const all = [...byId.values()].sort(byNewest).slice(0, MAX_STORED_ENTRIES);
    await env.CHANGELOG_KV.put(ENTRIES_KEY, JSON.stringify(all));
    return json({ ok: true, written: incoming.length, total: all.length, image: imageHash ? imageSrcFor(imageHash) : null });
  } catch {
    return err(500, 'storage_error');
  }
}
