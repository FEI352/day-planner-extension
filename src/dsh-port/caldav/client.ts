/**
 * Minimal CalDAV client for the extension (RFC 4791).
 *
 * Verbs: PROPFIND (discovery, Depth 0/1), REPORT (`calendar-query`, Depth 1),
 * GET/PUT/DELETE (single object). Auth: HTTP Basic.
 *
 * In an MV3 extension page these methods and the `Depth` header are allowed once
 * the CalDAV origin is granted via `chrome.permissions.request`; the browser does
 * not apply page CORS to extension-origin fetches.
 */
import type { IcsResource } from "./ics";

export interface CaldavCalendar {
  url: string;
  displayName: string;
}

export interface CaldavDiscoveryResult {
  ok: boolean;
  serverBase: string;
  collectionUrl?: string;
  calendars: CaldavCalendar[];
  attempts: string[];
  error?: string;
}

export interface CaldavConfig {
  enabled: boolean;
  url: string;
  username: string;
  password: string;
  calendarName: string;
  reverseReconcile: boolean;
  reconcileAllTodos: boolean;
  /** Resolved collection URL; skips discovery when present. */
  collectionUrl?: string;
  /** Optional explicit server base used during discovery. */
  serverBase?: string;
}

export interface CaldavFetchResult {
  collectionUrl: string;
  resources: IcsResource[];
}

export interface CaldavTestResult {
  ok: boolean;
  status?: number;
  latencyMs: number;
  collectionUrl?: string;
  eventCount?: number;
  todayCount?: number;
  calendars?: CaldavCalendar[];
  serverBase?: string;
  attempts?: string[];
  error?: string;
  permissionHint?: boolean;
}

const COLLECTION_TTL_MS = 10 * 60_000;
const REQUEST_TIMEOUT_MS = 12_000;

export interface CaldavHttpResult {
  status: number;
  text: string;
  url: string;
}

/**
 * CalDAV traffic goes through the MV3 service worker when available: the worker
 * holds the granted host permission and is not subject to page CORS/preflight
 * rules, which is what made PROPFIND hang inside the panel.
 */
export async function caldavHttp(
  url: string,
  init: { method: string; headers?: Record<string, string>; body?: string },
): Promise<CaldavHttpResult> {
  const headers = init.headers ?? {};
  let canUseWorker = false;
  try {
    canUseWorker = typeof chrome !== "undefined" && typeof chrome.runtime?.sendMessage === "function";
  } catch {
    canUseWorker = false;
  }
  if (canUseWorker) {
    try {
      const response = (await chrome.runtime.sendMessage({
        type: "CALDAV_FETCH",
        url,
        method: init.method,
        headers,
        body: init.body,
      })) as { ok?: boolean; status?: number; text?: string; url?: string; error?: string } | undefined;
      if (response?.ok && typeof response.status === "number") {
        return { status: response.status, text: response.text ?? "", url: response.url ?? url };
      }
      if (response?.error && !/Receiving end does not exist|Could not establish connection/i.test(response.error)) {
        throw new Error(response.error);
      }
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      // Only a channel-level failure falls back to a direct fetch; real errors
      // bubble up so the user sees the server's status code.
      if (!/Receiving end does not exist|Could not establish connection|message port closed/i.test(message)) {
        throw error;
      }
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, redirect: "follow" });
    return { status: response.status, text: await response.text(), url: response.url || url };
  } finally {
    clearTimeout(timer);
  }
}

/** Specific, actionable Chinese error carrying the attempted URLs + status. */
export function describeCaldavError(error: unknown, attempted: string[]): string {
  const raw = String((error as Error)?.message ?? error);
  const where = attempted.length > 0 ? `（尝试过：${attempted.join(" / ")}）` : "";
  if ((error as { name?: string })?.name === "AbortError" || /aborted|timed out|timeout/i.test(raw)) {
    return `服务器 20 秒内无响应${where}`;
  }
  if (/failed to fetch|networkerror|load failed|err_failed|err_network/i.test(raw)) {
    return `无法连接服务器，检查地址或先点「授予访问权限」${where}`;
  }
  if (/\b401\b/.test(raw)) return `账号或应用专用密码不正确（HTTP 401）${where}`;
  if (/\b403\b/.test(raw)) return `该账号没有日历权限（HTTP 403）${where}`;
  if (/\b404\b/.test(raw)) return `找不到日历集合，正在尝试自动发现${where}`;
  if (/\b405\b/.test(raw)) return `该地址不是日历集合（不支持 REPORT）${where}`;
  return `${raw}${where}`;
}
const collectionCache = new Map<string, { url: string; at: number }>();

export function cleanCaldavUrl(raw: string): string {
  return String(raw ?? "").trim().replace(/\s+/g, "");
}

export function basicAuthHeader(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `Basic ${btoa(binary)}`;
}

export function decodeXmlEntities(value: string): string {
  return String(value ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#13;/g, "\r")
    .replace(/&#10;/g, "\n")
    .replace(/&amp;/g, "&");
}

export function splitXmlResponses(xml: string): string[] {
  const out: string[] = [];
  const re = /<(?:[a-z0-9_-]+:)?response\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?response>/gi;
  let m = re.exec(xml);
  while (m !== null) {
    out.push(m[1]);
    m = re.exec(xml);
  }
  return out;
}

export function resolveHref(baseUrl: string, href: string): string {
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

function extractFirstTagHref(xml: string, tagLocalName: string): string {
  const re = new RegExp(`<(?:[a-z0-9_-]+:)?${tagLocalName}\\b[^>]*>([\\s\\S]*?)</(?:[a-z0-9_-]+:)?${tagLocalName}>`, "i");
  const m = re.exec(xml);
  if (!m) return "";
  const hm = /<(?:[a-z0-9_-]+:)?href\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?href>/i.exec(m[1]);
  return hm ? decodeXmlEntities(hm[1].trim()) : "";
}

function isNetworkError(error: unknown): boolean {
  return /failed to fetch|networkerror|load failed|err_failed|err_network/i.test(
    String((error as Error)?.message ?? error),
  );
}

function permissionError(error: unknown): Error {
  const message = isNetworkError(error)
    ? "CalDAV 连接被浏览器拦截（Failed to fetch）。请先在设置页点「授予访问权限」放行该域名。"
    : String((error as Error)?.message || error);
  const wrapped = new Error(message);
  (wrapped as Error & { permissionHint?: boolean }).permissionHint = isNetworkError(error);
  return wrapped;
}

async function propfindXml(url: string, depth: number, body: string, password: string, username: string): Promise<{ status: number; text: string; url: string }> {
  try {
    return await caldavHttp(url, {
      method: "PROPFIND",
      headers: {
        Authorization: basicAuthHeader(username, password),
        Depth: String(depth),
        "Content-Type": "application/xml; charset=utf-8",
      },
      body,
    });
  } catch (error) {
    throw permissionError(error);
  }
}

async function propfind(url: string, depth: number, body: string, password: string, username: string): Promise<string> {
  const response = await propfindXml(url, depth, body, password, username);
  if (response.status === 401) throw new Error(`CalDAV 认证失败（HTTP 401），账号或应用专用密码不正确`);
  if (response.status === 403) throw new Error(`CalDAV 无权限（HTTP 403），该账号没有日历权限`);
  if (response.status === 404) throw new Error(`CalDAV 路径不存在（HTTP 404）`);
  if (response.status !== 207 && response.status !== 200) {
    throw new Error(`CalDAV PROPFIND 失败（HTTP ${response.status}）`);
  }
  return response.text;
}

/** Resolve the calendar collection URL (handles base URL = calendar, principal hop, home list). */
export async function discoverCaldavCollection(
  config: CaldavConfig,
  password = config.password,
): Promise<string> {
  if (config.collectionUrl && config.collectionUrl.trim()) return config.collectionUrl.trim();
  const baseUrl = cleanCaldavUrl(config.url);
  const username = String(config.username || "").trim();
  const calendarName = String(config.calendarName || "").trim().toLowerCase();
  if (!baseUrl || !username || !password) {
    throw new Error("CalDAV 地址、用户名或密码未填写");
  }
  const cacheKey = `${baseUrl}|${username}|${calendarName}`;
  const cached = collectionCache.get(cacheKey);
  if (cached && Date.now() - cached.at < COLLECTION_TTL_MS) return cached.url;

  const propfindXml = (inner: string): string =>
    `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>${inner}</d:prop></d:propfind>`;

  const p0 = await propfind(baseUrl, 0, propfindXml("<d:resourcetype/><d:current-user-principal/>"), password, username);
  if (/<(?:[a-z0-9_-]+:)?calendar\b/i.test(p0)) {
    collectionCache.set(cacheKey, { url: baseUrl, at: Date.now() });
    return baseUrl;
  }

  const principalHref = extractFirstTagHref(p0, "current-user-principal");
  const principalUrl = principalHref ? resolveHref(baseUrl, principalHref) : baseUrl;
  const p1 = await propfind(principalUrl, 0, propfindXml("<c:calendar-home-set/>"), password, username);
  const homeHref = extractFirstTagHref(p1, "calendar-home-set");
  const homeUrl = homeHref ? resolveHref(principalUrl, homeHref) : principalUrl;

  const p2 = await propfind(homeUrl, 1, propfindXml("<d:resourcetype/><d:displayname/>"), password, username);
  const candidates: Array<{ url: string; name: string }> = [];
  for (const block of splitXmlResponses(p2)) {
    if (!/<(?:[a-z0-9_-]+:)?calendar\b/i.test(block)) continue;
    if (/<(?:[a-z0-9_-]+:)?schedule-(?:inbox|outbox)\b/i.test(block)) continue;
    const hm = /<(?:[a-z0-9_-]+:)?href\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?href>/i.exec(block);
    const dm = /<(?:[a-z0-9_-]+:)?displayname\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?displayname>/i.exec(block);
    const href = hm ? decodeXmlEntities(hm[1].trim()) : "";
    const full = resolveHref(homeUrl, href);
    if (!full) continue;
    candidates.push({
      url: full.endsWith("/") ? full : `${full}/`,
      name: dm ? decodeXmlEntities(dm[1].trim()) : "",
    });
  }
  if (candidates.length === 0) {
    throw new Error("在 calendar-home-set 下没有找到任何日历集合");
  }
  let chosen = candidates[0];
  if (calendarName) {
    const exact = candidates.find(
      (c) => c.name.toLowerCase() === calendarName || c.url.toLowerCase().includes(`/${encodeURIComponent(calendarName)}/`),
    );
    if (exact) chosen = exact;
  }
  collectionCache.set(cacheKey, { url: chosen.url, at: Date.now() });
  return chosen.url;
}

/** REPORT calendar-query with Depth 1, returning href + calendar-data. */
export async function fetchCaldavResources(config: CaldavConfig): Promise<CaldavFetchResult> {
  const collectionUrl = await discoverCaldavCollection(config);
  if (!collectionUrl.endsWith("/")) throw new Error(`CalDAV 集合地址必须以 / 结尾：${collectionUrl}`);
  const reportBody = `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop>
    <d:getetag/>
    <c:calendar-data/>
  </d:prop>
  <c:filter>
    <c:comp-filter name="VCALENDAR">
      <c:comp-filter name="VEVENT"/>
    </c:comp-filter>
  </c:filter>
</c:calendar-query>`;
  const response = await caldavHttp(collectionUrl, {
    method: "REPORT",
    headers: {
      Authorization: basicAuthHeader(config.username, config.password),
      Depth: "1",
      "Content-Type": "application/xml; charset=utf-8",
    },
    body: reportBody,
  });
  if (response.status !== 207 && response.status !== 200) {
    throw new Error(
      response.status === 403
        ? `CalDAV REPORT 被拒绝（HTTP 403），该地址不是可读取的日历集合`
        : `CalDAV REPORT 失败（HTTP ${response.status}）`,
    );
  }
  const xml = response.text;
  const resources: IcsResource[] = [];
  for (const block of splitXmlResponses(xml)) {
    const hm = /<(?:[a-z0-9_-]+:)?href\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?href>/i.exec(block);
    const cd = /<(?:[a-z0-9_-]+:)?calendar-data\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?calendar-data>/i.exec(block);
    const em = /<(?:[a-z0-9_-]+:)?getetag\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?getetag>/i.exec(block);
    if (!hm || !cd) continue;
    const url = resolveHref(collectionUrl, decodeXmlEntities(hm[1].trim()));
    const ics = decodeXmlEntities(cd[1]).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
    if (url && ics.includes("BEGIN:VEVENT")) {
      resources.push({ url, etag: em ? decodeXmlEntities(em[1].trim()) : "", ics });
    }
  }
  return { collectionUrl, resources };
}

export async function putCalendarObject(url: string, ics: string, config: CaldavConfig): Promise<boolean> {
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: basicAuthHeader(config.username, config.password),
      "Content-Type": "text/calendar; charset=utf-8",
    },
    body: ics,
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok;
}

export async function deleteCalendarObject(url: string, config: CaldavConfig): Promise<boolean> {
  const response = await fetch(url, {
    method: "DELETE",
    headers: { Authorization: basicAuthHeader(config.username, config.password) },
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok || response.status === 404;
}

/** Real connection probe: discovery + REPORT + count for a given day. */
export async function testCaldavConnection(
  config: CaldavConfig,
  todayKey: string,
  countForDate: (resources: IcsResource[], date: string) => number,
): Promise<CaldavTestResult> {
  const started = Date.now();
  const username = String(config.username || "").trim();
  const explicit = cleanCaldavUrl(config.collectionUrl || config.url);
  if (!username) {
    return { ok: false, error: "请填写邮箱或 CalDAV 地址", latencyMs: Date.now() - started };
  }
  if (!config.password) {
    return { ok: false, error: "请填写应用专用密码", latencyMs: Date.now() - started };
  }

  // Blank URL + email → run the same discovery chain the options page uses.
  let target = explicit;
  let discovered: CaldavDiscoveryResult | null = null;
  if (!target) {
    if (!username.includes("@")) {
      return { ok: false, error: "未填写 CalDAV 地址时，请把邮箱填在账号里以便自动发现", latencyMs: Date.now() - started };
    }
    discovered = await discoverCalendars({ email: username, password: config.password, serverBase: config.serverBase });
    if (!discovered.ok || !discovered.collectionUrl) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: discovered.error,
        attempts: discovered.attempts,
        calendars: discovered.calendars,
        serverBase: discovered.serverBase,
      };
    }
    target = discovered.collectionUrl;
  }
  const effective: CaldavConfig = { ...config, url: target, collectionUrl: target };
  try {
    const { collectionUrl, resources } = await fetchCaldavResources(effective);
    const latencyMs = Date.now() - started;
    return {
      ok: true,
      status: 207,
      latencyMs,
      collectionUrl,
      eventCount: resources.length,
      todayCount: countForDate(resources, todayKey),
      calendars: discovered?.calendars,
      serverBase: discovered?.serverBase ?? undefined,
      attempts: discovered?.attempts,
    };
  } catch (error) {
    const hint = Boolean((error as { permissionHint?: boolean }).permissionHint);
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: describeCaldavError(error, discovered?.attempts ?? (target ? [target] : [])),
      permissionHint: hint,
    };
  }
}


// ---------------------------------------------------------------- discovery

function originOf(raw: string): string {
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.origin;
  } catch {
    return "";
  }
}

function domainOf(email: string): string {
  const at = email.lastIndexOf("@");
  return at >= 0 ? email.slice(at + 1).trim().toLowerCase() : "";
}

/** Candidate origins derived from the email address (server address optional). */
export function candidateOrigins(email: string, serverBase?: string): string[] {
  const explicit = originOf(String(serverBase ?? "").trim());
  const domain = domainOf(email);
  const derived = domain
    ? [`https://${domain}`, `https://mail.${domain}`, `https://dav.${domain}`, `https://caldav.${domain}`]
    : [];
  return [...new Set([...(explicit ? [explicit] : []), ...derived])];
}

const PROPFIND_DISCOVERY = `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:resourcetype/><d:current-user-principal/><c:calendar-home-set/></d:prop></d:propfind>`;
const PROPFIND_CHILDREN = `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:resourcetype/><d:displayname/><c:supported-calendar-component-set/></d:prop></d:propfind>`;

function parseCalendars(xml: string, baseUrl: string): CaldavCalendar[] {
  const out: CaldavCalendar[] = [];
  for (const block of splitXmlResponses(xml)) {
    const isCalendar = /<(?:[a-z0-9_-]+:)?calendar\b/i.test(block);
    const supportsVevent = /<[^>]*comp[^>]*name="VEVENT"/i.test(block);
    if (!isCalendar && !supportsVevent) continue;
    if (/<(?:[a-z0-9_-]+:)?schedule-(?:inbox|outbox)\b/i.test(block)) continue;
    const hm = /<(?:[a-z0-9_-]+:)?href\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?href>/i.exec(block);
    if (!hm) continue;
    const url = resolveHref(baseUrl, decodeXmlEntities(hm[1].trim()));
    if (!url) continue;
    const full = url.endsWith("/") ? url : `${url}/`;
    if (out.some((c) => c.url === full)) continue;
    const dm = /<(?:[a-z0-9_-]+:)?displayname\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?displayname>/i.exec(block);
    out.push({ url: full, displayName: dm ? decodeXmlEntities(dm[1].trim()) : "" });
  }
  return out;
}

/**
 * Email + password discovery: derive candidate origins, follow
 * /.well-known/caldav -> current-user-principal -> calendar-home-set, enumerate
 * calendars and keep those that support VEVENT.
 */
export async function discoverCalendars(input: {
  email: string;
  password: string;
  serverBase?: string;
  onAttempt?: (url: string) => void;
}): Promise<CaldavDiscoveryResult> {
  const attempts: string[] = [];
  const username = input.email.trim();
  const password = input.password;
  const origins = candidateOrigins(username, input.serverBase);
  if (origins.length === 0) {
    return { ok: false, serverBase: "", calendars: [], attempts, error: "请填写邮箱地址（或手动指定服务器地址）" };
  }
  let authError = "";
  let lastError: unknown = null;

  for (const origin of origins) {
    const entries = [`${origin}/.well-known/caldav`, `${origin}/`];
    for (const entry of entries) {
      attempts.push(entry);
      input.onAttempt?.(entry);
      let entryXml: string;
      try {
        const res = await propfindXml(entry, 0, PROPFIND_DISCOVERY, password, username);
        if (res.status === 401) { authError = "账号或应用专用密码不正确（HTTP 401）"; continue; }
        if (res.status === 403) { authError = "该账号没有日历权限（HTTP 403）"; continue; }
        if (res.status !== 207 && res.status !== 200) continue;
        entryXml = res.text;
      } catch (error) {
        lastError = error;
        continue;
      }
      const entryBase = entry;

      let homeUrl = "";
      const homeHref = extractFirstTagHref(entryXml, "calendar-home-set");
      if (homeHref) homeUrl = resolveHref(entryBase, homeHref);
      if (!homeUrl) {
        const principalHref = extractFirstTagHref(entryXml, "current-user-principal");
        if (principalHref) {
          const principalUrl = resolveHref(entryBase, principalHref);
          try {
            const principalRes = await propfindXml(principalUrl, 0, PROPFIND_DISCOVERY, password, username);
            const ph = extractFirstTagHref(principalRes.text, "calendar-home-set");
            if (ph) homeUrl = resolveHref(principalUrl, ph);
          } catch {
            /* ignore */
          }
        }
      }

      for (const scope of [homeUrl, entryBase].filter(Boolean)) {
        if (attempts.length > 40) break;
        attempts.push(scope);
        try {
          const res = await propfindXml(scope, 1, PROPFIND_CHILDREN, password, username);
          const calendars = parseCalendars(res.text, scope);
          if (calendars.length > 0) {
            const preferred =
              calendars.find((c) => /default|calendar|日历/i.test(c.displayName + c.url)) ?? calendars[0];
            return { ok: true, serverBase: origin, collectionUrl: preferred.url, calendars, attempts };
          }
        } catch {
          /* try the next scope */
        }
      }
      // A bare origin that already answered as a collection can still be used.
      const direct = parseCalendars(entryXml, entryBase);
      if (direct.length > 0) {
        return { ok: true, serverBase: origin, collectionUrl: direct[0].url, calendars: direct, attempts };
      }
    }
  }

  return {
    ok: false,
    serverBase: "",
    calendars: [],
    attempts,
    error: authError || describeCaldavError(lastError ?? new Error("找不到日历集合，正在尝试自动发现"), attempts),
  };
}
