/** `client::display`: how clients render the message. */
export interface DisplayExtras {
  contentType?: 'text/plain' | 'text/markdown';
}

/** `client::notification`: how the notification behaves on clients that support it. */
export interface NotificationExtras {
  click?: { url: string };
  bigImageUrl?: string;
}

/** One button under `client::action`. The web UI sends the request from the browser, so the target needs CORS. */
export interface ActionButton {
  label: string;
  http: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: string;
  };
}

/** `client::action`: buttons that send an HTTP request (web UI 3.2.0+). */
export interface ActionExtras {
  buttons: ActionButton[];
}

/** `android::action`: what the Android app does when the message arrives. */
export interface AndroidActionExtras {
  onReceive?: { intentUrl: string };
}

/** Message extras. The known namespaces are typed; any other `namespace::key` is allowed. */
export interface MessageExtras {
  'client::display'?: DisplayExtras;
  'client::notification'?: NotificationExtras;
  'client::action'?: ActionExtras;
  'android::action'?: AndroidActionExtras;
  [key: string]: unknown;
}

export interface Message {
  id: number;
  /** ID of the application that sent it. */
  appid: number;
  message: string;
  /** The application name when the sender left it empty. */
  title: string;
  priority: number;
  extras?: MessageExtras;
  /** RFC 3339 time. */
  date: string;
}

export interface SendMessage {
  message: string;
  title?: string;
  /** Defaults to the application's default priority. */
  priority?: number;
  extras?: MessageExtras;
  /**
   * Post as this application. Needed when sending with a client token or Basic auth (Gotify 3.0+);
   * ignored by the server when you send with an app token.
   */
  appid?: number;
}

export interface Paging {
  /**
   * Path of the next page. Relative (`/message?limit=..&since=..`) on Gotify 3, an absolute URL on
   * Gotify 2. Missing on the last page. The client pages with `since` and does not use it.
   */
  next?: string;
  size: number;
  /** Pass as `since` to get the next page. 0 on the last page. */
  since: number;
  limit: number;
}

export interface PagedMessages {
  paging: Paging;
  messages: Message[];
}

export interface Application {
  id: number;
  /**
   * Only on `createApplication`. Gotify 3 never returns tokens from list or update calls; use
   * `rotateApplicationToken` to get a new one.
   */
  token?: string;
  name: string;
  description: string;
  /** Built in apps (plugins). They can't be deleted (400); the server does allow rotating their token. */
  internal: boolean;
  /** Path relative to the server, e.g. `image/abc.png` or `static/defaultapp.png`. */
  image: string;
  defaultPriority: number;
  /** Gotify 3+ */
  createdAt?: string;
  /** Gotify 2.4+; null when never used. */
  lastUsed?: string | null;
  /** Gotify 3+: the order in the web UI. */
  sortKey?: string;
}

export interface ApplicationParams {
  name: string;
  description?: string;
  defaultPriority?: number;
  /** Gotify 3+ */
  sortKey?: string;
}

export interface Client {
  id: number;
  /** Only on `createClient`. Gotify 3 never returns client tokens from list or update calls. */
  token?: string;
  name: string;
  /** Gotify 3+ */
  createdAt?: string;
  lastUsed?: string | null;
  /** Set while the client is elevated (Gotify 3+). */
  elevatedUntil?: string;
  /** 0 means it never expires (Gotify 3+). */
  expiresAfterInactivitySeconds?: number;
  expiresAt?: string;
}

export interface ClientParams {
  name: string;
  /**
   * Delete the client after this many seconds without use. 0: never. On create, unset means never; on
   * update, unset keeps the current value (Gotify 3+).
   */
  expiresAfterInactivitySeconds?: number;
}

export interface User {
  id: number;
  name: string;
  admin: boolean;
  /** Gotify 3+ */
  createdAt?: string;
}

export interface CurrentUser extends User {
  /** The client behind the token you used, if any (Gotify 3+). */
  clientId?: number;
  /** Set while that client is elevated (Gotify 3+). */
  elevatedUntil?: string;
}

export interface CreateUser {
  name: string;
  pass: string;
  admin?: boolean;
}

export interface UpdateUser {
  name: string;
  admin?: boolean;
  /** Leave out to keep the current password. */
  pass?: string;
}

export interface Plugin {
  id: number;
  name: string;
  token: string;
  modulePath: string;
  author?: string;
  website?: string;
  license?: string;
  enabled: boolean;
  capabilities: string[];
  createdAt?: string;
}

export interface Health {
  health: 'green' | 'orange' | 'red' | (string & {});
  database: 'green' | 'orange' | 'red' | (string & {});
}

export interface VersionInfo {
  version: string;
  commit: string;
  buildDate: string;
}

/** `GET /gotifyinfo`, Gotify 3+. */
export interface ServerInfo {
  version: string;
  register: boolean;
  localAuth: boolean;
  oidc: boolean;
  oidcIdpName: string;
  oidcAutoRedirect: boolean;
}

/** The JSON error body Gotify sends. */
export interface ErrorBody {
  error: string;
  errorCode: number;
  errorDescription: string;
}
