import type { ErrorBody } from './types.js';

const BRAND = Symbol.for('gotify-sdk.error');

/** Any non-2xx answer from Gotify, or a response the client refused (a redirect off the server, bad JSON). */
export class GotifyError extends Error {
  override name = 'GotifyError';
  /** HTTP status, or 0 when there was no usable response. */
  readonly status: number;
  /** The parsed error body when Gotify sent one. */
  readonly body?: ErrorBody;
  /** `errorDescription` from the body, the most useful part. */
  readonly description?: string;
  readonly method?: string;
  /** Path relative to the base URL, without the query. */
  readonly path?: string;

  constructor(status: number, message: string, init: { body?: ErrorBody; method?: string; path?: string; cause?: unknown } = {}) {
    super(message, init.cause === undefined ? undefined : { cause: init.cause });
    Object.defineProperty(this, BRAND, { value: true });
    this.status = status;
    if (init.body !== undefined) {
      this.body = init.body;
      this.description = init.body.errorDescription;
    }
    if (init.method !== undefined) this.method = init.method;
    if (init.path !== undefined) this.path = init.path;
  }
}

/** 401: missing, wrong or expired token or password. */
export class UnauthorizedError extends GotifyError {
  override name = 'UnauthorizedError';
}

/** 403: the token is valid but not allowed to do this (wrong token type, not admin, local auth off). */
export class ForbiddenError extends GotifyError {
  override name = 'ForbiddenError';
}

/**
 * 403 because the client token isn't elevated (Gotify 3+). Deleting apps and clients, rotating app
 * tokens, changing your password and managing users need it. Use Basic auth for these, or elevate the
 * client first with `elevateClient` (which itself needs Basic auth or an elevated client).
 */
export class ElevationRequiredError extends ForbiddenError {
  override name = 'ElevationRequiredError';
}

/** 404 */
export class NotFoundError extends GotifyError {
  override name = 'NotFoundError';
}

/** @internal */
export function isErrorBody(v: unknown): v is ErrorBody {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as ErrorBody).error === 'string' &&
    typeof (v as ErrorBody).errorCode === 'number' &&
    typeof (v as ErrorBody).errorDescription === 'string'
  );
}

/** @internal */
export function errorFor(status: number, method: string, path: string, text: string): GotifyError {
  let body: ErrorBody | undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    if (isErrorBody(parsed)) body = parsed;
  } catch {
    // not JSON, e.g. a proxy's HTML page
  }
  const detail = body ? body.errorDescription || body.error : text.trim().slice(0, 200);
  const message = `gotify: ${method} ${path}: ${status}${detail ? ` ${detail}` : ''}`;
  const init = { method, path, ...(body ? { body } : {}) };
  if (status === 401) return new UnauthorizedError(status, message, init);
  if (status === 403) {
    if (body && /not elevated/i.test(body.errorDescription)) return new ElevationRequiredError(status, message, init);
    return new ForbiddenError(status, message, init);
  }
  if (status === 404) return new NotFoundError(status, message, init);
  return new GotifyError(status, message, init);
}

/**
 * True for a NotFoundError (or any GotifyError with status 404). Also works when the ESM and the
 * CommonJS copy of this package are both loaded, where `instanceof` doesn't.
 */
export function isNotFound(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const branded = err instanceof GotifyError || (err as Record<symbol, unknown>)[BRAND] === true;
  return branded && (err as { status?: unknown }).status === 404;
}
