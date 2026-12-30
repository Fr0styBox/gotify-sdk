# Changelog

## 0.1.0

First release. Written against Gotify 3.2.0.

- `GotifyClient` with app token, client token and Basic auth, sent in the `X-Gotify-Key` or
  `Authorization` header.
- Messages: send with extras, one page or an async iterator over all pages (works with Gotify 3's
  relative and Gotify 2's absolute `paging.next`), delete one, all or per application.
- `stream()`: the `/stream` WebSocket as an async iterator or callback, with reconnect and backoff,
  catch-up of missed messages, abort signal, and a stop on a rejected token.
- Applications, clients, users, plugins, health, version and server info.
- `rotateApplicationToken` and `elevateClient` for Gotify 3.
- `createUser` with no credentials for servers with registration on.
- `requestJSON` for endpoints not wrapped here, with a choice of credential.
- Typed errors: `GotifyError`, `UnauthorizedError`, `ForbiddenError`, `ElevationRequiredError`,
  `NotFoundError`.
- Redirects are followed only within the server's origin.
