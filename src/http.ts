import { GotifyError } from './errors.js';

type G = typeof globalThis;
/** AbortSignal from your runtime (DOM or Node types), or `unknown` when neither is loaded. */
export type AbortSignalLike = G extends { AbortSignal: { prototype: infer S } } ? S : unknown;

/** Headers as the client reads them from a response. */
export interface HeadersLike {
  get(name: string): string | null;
}

/** The parts of a fetch Response the client uses. A real Response satisfies it. */
export interface ResponseLike {
  readonly status: number;
  readonly ok: boolean;
  /** `"opaqueredirect"` for a redirect a browser won't show us. */
  readonly type?: string;
  readonly headers: HeadersLike;
  text(): Promise<string>;
}

/** What the client passes to `fetch`. */
export interface FetchInit {
  method: string;
  headers: Record<string, string>;
  /** A string, or bytes for an image upload. */
  body?: string | Uint8Array;
  signal?: AbortSignalLike;
  /**
   * Always `"manual"`: the client follows redirects itself, and only within the server's origin, so a
   * token never goes to another host. A custom fetch should return the 3xx response as it came.
   */
  redirect: 'manual';
}

/** Any fetch-compatible function: the global fetch, undici, a test double and so on. */
export type FetchLike = (input: string, init: FetchInit) => Promise<ResponseLike>;

/** @internal */
export interface ParsedURL {
  protocol: string;
  username: string;
  password: string;
  host: string;
  hostname: string;
  origin: string;
  pathname: string;
  search: string;
  hash: string;
  href: string;
}

/** @internal */
export const URLCtor = (globalThis as unknown as { URL: new (url: string, base?: string) => ParsedURL }).URL;

/** @internal */
export function parseBaseURL(input: string): string {
  if (typeof input !== 'string' || input.trim() === '') throw new TypeError('gotify: base URL is required');
  let u: ParsedURL;
  try {
    u = new URLCtor(input.trim());
  } catch {
    throw new TypeError('gotify: base URL is not a valid URL');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new TypeError(`gotify: base URL must be http or https, got ${u.protocol}`);
  if (u.username !== '' || u.password !== '') {
    throw new TypeError('gotify: base URL must not contain a user name or password; use the basicAuth option');
  }
  if (u.search !== '' || u.hash !== '') throw new TypeError('gotify: base URL must not have a query or fragment');
  return u.origin + u.pathname.replace(/\/+$/, '');
}

/** Query parameters; undefined values are left out. */
export type Query = Record<string, string | number | undefined>;

/** @internal */
export function buildURL(base: string, path: string, query?: Query): string {
  let url = base + path;
  if (query) {
    const parts: string[] = [];
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined) continue;
      parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    }
    if (parts.length) url += `?${parts.join('&')}`;
  }
  return url;
}

const MAX_REDIRECTS = 5;

/** @internal Sends a request and follows redirects only within the same origin. */
export async function fetchSameOrigin(fetch: FetchLike, url: string, init: FetchInit): Promise<ResponseLike> {
  let cur = url;
  let req = init;
  for (let hops = 0; ; hops++) {
    const res = await fetch(cur, req);
    if (res.type === 'opaqueredirect' || (res.status === 0 && !res.ok)) {
      throw new GotifyError(0, 'gotify: the server answered with a redirect the client cannot follow safely; check the base URL');
    }
    if (![301, 302, 303, 307, 308].includes(res.status)) return res;
    const loc = res.headers.get('location');
    if (loc === null) return res;
    await res.text().catch(() => undefined);
    if (hops >= MAX_REDIRECTS) throw new GotifyError(res.status, `gotify: stopped after ${MAX_REDIRECTS} redirects`);
    let next: ParsedURL;
    try {
      next = new URLCtor(loc, cur);
    } catch {
      throw new GotifyError(res.status, 'gotify: redirect has an invalid Location');
    }
    const from = new URLCtor(cur);
    if (next.origin !== from.origin) {
      const web = next.protocol === 'http:' || next.protocol === 'https:';
      const where = web ? `${next.protocol}//${next.host}` : next.protocol;
      if (from.protocol === 'http:' && next.protocol === 'https:' && next.hostname === from.hostname) {
        throw new GotifyError(res.status, `gotify: the server redirects to https (${where}); use that as the base URL`);
      }
      throw new GotifyError(res.status, `gotify: refusing redirect to another origin (${where})`);
    }
    if (next.username !== '' || next.password !== '') {
      throw new GotifyError(res.status, 'gotify: redirect Location carries a user name or password');
    }
    const method = req.method.toUpperCase();
    const toGet = (res.status === 303 && method !== 'GET' && method !== 'HEAD') || ((res.status === 301 || res.status === 302) && method === 'POST');
    if (toGet) {
      const headers = { ...req.headers };
      delete headers['content-type'];
      const { body: _drop, ...rest } = req;
      req = { ...rest, method: 'GET', headers };
    }
    next.hash = '';
    cur = next.href;
  }
}

/** @internal UTF-8 safe base64 for Basic auth. */
export function basicHeader(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const btoa = (globalThis as unknown as { btoa: (s: string) => string }).btoa;
  return `Basic ${btoa(bin)}`;
}

/** Image data for `uploadApplicationImage`: bytes, or a Blob/File. */
export type ImageData = Uint8Array | ArrayBuffer | { arrayBuffer(): Promise<ArrayBuffer> };

const IMAGE_TYPES: Record<string, string> = { png: 'image/png', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

/** @internal Builds a multipart/form-data body with one `file` field, without needing FormData. */
export async function multipartImage(data: ImageData, filename: string): Promise<{ body: Uint8Array; contentType: string }> {
  const bytes =
    data instanceof Uint8Array ? data : data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(await data.arrayBuffer());
  const ext = (filename.split('.').pop() ?? '').toLowerCase();
  const type = IMAGE_TYPES[ext] ?? 'application/octet-stream';
  const safeName = filename.replace(/["\r\n\\]/g, '_');
  let boundary = 'gotify-sdk-';
  for (let i = 0; i < 24; i++) boundary += Math.floor(Math.random() * 36).toString(36);
  const enc = new TextEncoder();
  const head = enc.encode(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safeName}"\r\nContent-Type: ${type}\r\n\r\n`,
  );
  const tail = enc.encode(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

/** @internal Resolves after ms, or rejects when the signal aborts. */
export function sleep(ms: number, signal?: AbortSignalLike): Promise<void> {
  const s = signal as { aborted?: boolean; addEventListener?: Function; removeEventListener?: Function } | undefined;
  return new Promise((resolve, reject) => {
    if (s?.aborted) return reject(abortError());
    const onAbort = () => {
      clearTimeout(t);
      reject(abortError());
    };
    const t = setTimeout(() => {
      s?.removeEventListener?.('abort', onAbort);
      resolve();
    }, ms);
    s?.addEventListener?.('abort', onAbort, { once: true });
  });
}

/** @internal */
export function abortError(): Error {
  const e = new Error('The operation was aborted');
  e.name = 'AbortError';
  return e;
}
