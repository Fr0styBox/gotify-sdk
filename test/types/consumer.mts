import {
  GotifyClient,
  GotifyError,
  ElevationRequiredError,
  UnauthorizedError,
  isNotFound,
  type Application,
  type Client,
  type Message,
  type PagedMessages,
  type SendMessage,
  type GotifyStream,
} from 'gotify-sdk';

const sender = new GotifyClient('https://push.example.com', { appToken: 'A123' });
const msg: SendMessage = {
  message: 'Backup done',
  title: 'nas',
  priority: 5,
  extras: {
    'client::display': { contentType: 'text/markdown' },
    'client::notification': { click: { url: 'https://example.com' } },
    'client::action': { buttons: [{ label: 'Retry', http: { method: 'POST', url: 'https://example.com/retry' } }] },
    'myapp::custom': { anything: 1 },
  },
};
const sent: Message = await sender.sendMessage(msg, { signal: AbortSignal.timeout(5000) });

// @ts-expect-error contentType is a fixed set
const bad: SendMessage = { message: 'x', extras: { 'client::display': { contentType: 'text/html' } } };

const c = new GotifyClient('https://example.com/gotify/', { clientToken: 'C123', basicAuth: { username: 'admin', password: 'pw' }, streamHeaders: true });
const page: PagedMessages = await c.getMessages({ limit: 50 });
for await (const m of c.messages({ appId: 1 })) void m.priority;

const apps: Application[] = await c.applications();
const maybeToken: string | undefined = apps[0]?.token;
const created = await c.createApplication({ name: 'backup' });
const token: string = created.token;
const rotated: string = await c.rotateApplicationToken(created.id);
const cl: Client & { token: string } = await c.createClient({ name: 'phone', expiresAfterInactivitySeconds: 86400 });
await c.elevateClient(cl.id, 600);

const s: GotifyStream = c.stream({ reconnect: { maxAttempts: 5 }, onMessage: (m: Message) => void m.title });
for await (const m of s) {
  void m.id;
  break;
}
s.close();
await s.closed;

try {
  await c.deleteApplication(1);
} catch (e) {
  if (e instanceof ElevationRequiredError) console.log(e.status, e.description);
  if (e instanceof UnauthorizedError) console.log(e.body?.errorCode);
  if (e instanceof GotifyError && isNotFound(e)) console.log('gone');
}
// Options read from the environment may be undefined, even under exactOptionalPropertyTypes.
const envToken: string | undefined = undefined;
const fromEnv = new GotifyClient('https://push.example.com', { appToken: envToken, clientToken: envToken, headers: undefined });
const base: string = fromEnv.baseURL;
await c.deleteApplicationMessages(1);
const raw: unknown = await c.requestJSON('POST', '/client/1/elevate', { json: { durationSeconds: 60 }, auth: 'elevated' });
// @ts-expect-error error is read only
s.error = undefined;
void [sent, bad, page, maybeToken, token, rotated, base, raw];
