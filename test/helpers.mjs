// Shared test doubles.

export const json = (v, status = 200, headers = {}) =>
  new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', ...headers } });

export const gotifyError = (status, description) =>
  json({ error: { 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found' }[status] ?? 'Bad Request', errorCode: status, errorDescription: description }, status);

// Routes "METHOD /path" to a handler. A handler may be a list, used up one answer at a time.
export function fake(routes = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    const u = new URL(url);
    calls.push({ url, path: u.pathname, query: Object.fromEntries(u.searchParams), init, headers: init.headers });
    let h = routes[`${init.method} ${u.pathname}`];
    if (Array.isArray(h)) h = h.length > 1 ? h.shift() : h[0];
    if (!h) return gotifyError(404, 'route not found');
    const r = typeof h === 'function' ? await h(u, init) : h.clone();
    return r instanceof Response ? r : json(r);
  };
  return { fetch, calls };
}

// A WebSocket double. Each instance is recorded; tests drive it with open(), send(), drop().
export function fakeWS() {
  const sockets = [];
  class WS {
    constructor(url, ...rest) {
      this.url = url;
      this.args = rest;
      this.onopen = this.onmessage = this.onerror = this.onclose = null;
      this.closedWith = undefined;
      sockets.push(this);
    }
    open() {
      this.onopen?.({});
    }
    send(obj) {
      this.onmessage?.({ data: typeof obj === 'string' || obj instanceof Uint8Array ? obj : JSON.stringify(obj) });
    }
    fail() {
      this.onerror?.({});
      this.onclose?.({ code: 1006 });
    }
    drop(code = 1006) {
      this.onclose?.({ code });
    }
    close(code) {
      this.closedWith = code ?? 1000;
      this.onclose?.({ code: this.closedWith });
    }
  }
  return { WS, sockets };
}

export const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

export async function until(cond, ms = 2000) {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await tick(2);
  }
}

export const msg = (id, extra = {}) => ({ id, appid: 1, message: `m${id}`, title: 't', priority: 5, date: '2026-12-01T00:00:00Z', ...extra });
