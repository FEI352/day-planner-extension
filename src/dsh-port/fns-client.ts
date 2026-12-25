/**
 * FastNoteSync REST client used by BOTH the side panel bridge and the options
 * page, so the two surfaces can never drift apart.
 *
 * Contract copied from the real plugin (`integrations.mjs` / `index.mjs`):
 *   GET  <endpoint>?vault=<vault>&path=<path>
 *        headers: token: <tok>, Authorization: Bearer <tok>
 *        200 { code: 1, data: { content, id } }  → note found
 *        200 { code: 308 }                       → token expired / invalid
 *        404                                      → note does not exist
 *        401/403                                  → auth failed
 *   POST <endpoint>  { id, vault, path, content, size }
 *        id = "skip" creates, otherwise updates that note id.
 */

export interface FnsConfig {
  baseUrl: string;
  fallbackUrl?: string;
  vault: string;
  /** Directory that holds the daily notes, e.g. notes/dailynotes */
  dir: string;
  token: string;
}

export interface FnsProbeResult {
  ok: boolean;
  status?: number;
  latencyMs: number;
  hasTodayNote?: boolean;
  endpoint?: string;
  vault?: string;
  probePath?: string;
  error?: string;
  /** Actionable hint when the browser blocked the request (host permission). */
  permissionHint?: boolean;
}

export interface FnsReadResult {
  status: number;
  content: string | null;
  id?: string;
  endpoint: string;
}

export class FnsError extends Error {
  readonly status: number;
  readonly permissionHint: boolean;

  constructor(message: string, status = 0, permissionHint = false) {
    super(message);
    this.name = "FnsError";
    this.status = status;
    this.permissionHint = permissionHint;
  }
}

export function trimUrl(value: string | undefined | null): string {
  return String(value ?? "").trim().replace(/\/+$/, "");
}

/** Turn a base URL into the `/api/note` endpoint (idempotent, like the plugin). */
export function toNoteEndpoint(baseUrl: string): string | null {
  const base = trimUrl(baseUrl);
  if (!base) return null;
  return /\/api\/note$/i.test(base) ? base : `${base}/api/note`;
}

export function buildFnsEndpoints(config: Pick<FnsConfig, "baseUrl" | "fallbackUrl">): string[] {
  const out: string[] = [];
  for (const raw of [config.baseUrl, config.fallbackUrl]) {
    const endpoint = toNoteEndpoint(raw ?? "");
    if (endpoint && !out.includes(endpoint)) out.push(endpoint);
  }
  return out;
}

/** `notes/dailynotes/{{YYYY-MM-DD}}.md` → `notes/dailynotes` */
export function dirFromNotePath(template: string): string {
  const raw = String(template ?? "").trim().replace(/^\/+/, "");
  if (!raw) return "notes/dailynotes";
  const resolved = raw.replace(/\{\{[^}]+\}\}/g, "X");
  const slash = resolved.lastIndexOf("/");
  if (slash > 0) return resolved.slice(0, slash).replace(/\/+$/, "");
  return "notes/dailynotes";
}

/** `notes/dailynotes` + date → `notes/dailynotes/2026-12-25.md` */
export function notePathFromDir(dir: string, date: string): string {
  const clean = String(dir ?? "").trim().replace(/^\/+|\/+$/g, "") || "notes/dailynotes";
  return `${clean}/${date}.md`;
}

export function maskToken(token: string): string {
  const value = String(token ?? "");
  if (!value) return "";
  if (value.length <= 4) return "…";
  return `…${value.slice(-4)}`;
}

function authHeaders(token: string): Record<string, string> {
  const headers: Record<string, string> = { accept: "application/json" };
  const trimmed = token.trim();
  if (trimmed) {
    headers.token = trimmed;
    headers.Authorization = `Bearer ${trimmed}`;
  }
  return headers;
}

function isNetworkError(error: unknown): boolean {
  const message = String((error as Error)?.message ?? error);
  return /failed to fetch|networkerror|load failed|err_failed|err_network/i.test(message);
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  try {
    return AbortSignal.timeout(ms);
  } catch {
    return undefined;
  }
}

interface Envelope {
  code?: number;
  message?: string;
  data?: { content?: string; id?: string | number };
}

async function requestNote(
  endpoint: string,
  vault: string,
  path: string,
  token: string,
  timeoutMs: number,
): Promise<{ status: number; envelope: Envelope | null; raw: string }> {
  const url = `${endpoint}?vault=${encodeURIComponent(vault)}&path=${encodeURIComponent(path)}`;
  const response = await fetch(url, {
    method: "GET",
    headers: authHeaders(token),
    cache: "no-store",
    signal: timeoutSignal(timeoutMs),
  });
  const raw = await response.text();
  let envelope: Envelope | null = null;
  if (raw.trim()) {
    try {
      envelope = JSON.parse(raw) as Envelope;
    } catch {
      envelope = null;
    }
  }
  return { status: response.status, envelope, raw };
}

function describeFailure(status: number, envelope: Envelope | null): FnsError {
  if (envelope?.code === 308) {
    return new FnsError("FastNoteSync 认证失败：令牌已过期或无效（code 308），请重新生成 Auth Token。", 308);
  }
  if (status === 401 || status === 403) {
    return new FnsError(`FastNoteSync 认证失败（HTTP ${status}）：请检查 Auth Token 是否正确。`, status);
  }
  const detail = envelope?.message ? ` · ${envelope.message}` : "";
  return new FnsError(`FastNoteSync 请求失败（HTTP ${status}）${detail}`, status);
}

/**
 * Read one note. Returns `content: null` for a genuine 404 so callers can show
 * an empty day instead of inventing data. Auth/network failures throw FnsError.
 */
export async function readFastNote(config: FnsConfig, path: string): Promise<FnsReadResult> {
  const endpoints = buildFnsEndpoints(config);
  if (endpoints.length === 0) throw new FnsError("FastNoteSync 地址为空，请先填写 Primary URL。", 0);
  if (!config.token.trim()) throw new FnsError("FastNoteSync Auth Token 为空，请先填写令牌。", 401);

  let lastError: unknown = null;
  for (const endpoint of endpoints) {
    try {
      const { status, envelope } = await requestNote(endpoint, config.vault || "obsidian", path, config.token, 12_000);
      if (envelope?.code === 308) throw describeFailure(status, envelope);
      if (status === 401 || status === 403) throw describeFailure(status, envelope);
      if (status === 404) return { status: 404, content: null, endpoint };
      if (status >= 500) {
        lastError = new Error(`FastNoteSync 服务异常（HTTP ${status}）`);
        continue;
      }
      if (status >= 400) throw describeFailure(status, envelope);
      if (envelope?.code === 1 && envelope.data) {
        const content = typeof envelope.data.content === "string" ? envelope.data.content : "";
        return { status: 200, content, id: envelope.data.id !== undefined ? String(envelope.data.id) : undefined, endpoint };
      }
      // HTTP 200 without `code: 1` means "no such note" in the FNS contract.
      return { status: 404, content: null, endpoint };
    } catch (error) {
      if (error instanceof FnsError) throw error;
      if (isNetworkError(error)) {
        lastError = new FnsError(
          `FastNoteSync 连接失败：${endpoint} 无法访问。请在扩展设置页点「授予访问权限」后重试。`,
          0,
          true,
        );
        continue;
      }
      lastError = error;
    }
  }
  if (lastError instanceof FnsError) throw lastError;
  throw new FnsError(
    `FastNoteSync 连接失败：${endpoints.join(" / ")}。请检查地址、网络与宿主权限。`,
    0,
    true,
  );
}

/** Full-content write (the plugin's own actions go through the CLI, this is ours). */
export async function writeFastNote(
  config: FnsConfig,
  path: string,
  content: string,
  id?: string,
): Promise<void> {
  const endpoints = buildFnsEndpoints(config);
  if (endpoints.length === 0) throw new FnsError("FastNoteSync 地址为空。", 0);
  if (!config.token.trim()) throw new FnsError("FastNoteSync Auth Token 为空。", 401);
  const size = new TextEncoder().encode(content).length;
  let lastError: unknown = null;

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { ...authHeaders(config.token), "content-type": "application/json" },
        body: JSON.stringify({
          id: id && id.trim() ? id : "skip",
          vault: config.vault || "obsidian",
          path,
          content,
          size,
        }),
        signal: timeoutSignal(15_000),
      });
      const raw = await response.text();
      let envelope: Envelope | null = null;
      if (raw.trim()) {
        try {
          envelope = JSON.parse(raw) as Envelope;
        } catch {
          envelope = null;
        }
      }
      if (response.status >= 500) {
        lastError = new Error(`FastNoteSync 写入失败（HTTP ${response.status}）`);
        continue;
      }
      if (response.status >= 400) throw describeFailure(response.status, envelope);
      if (envelope && typeof envelope.code === "number" && envelope.code !== 1 && envelope.code !== 0) {
        throw new FnsError(
          `FastNoteSync 写入被拒绝（code ${envelope.code}）${envelope.message ? `：${envelope.message}` : ""}`,
          0,
        );
      }
      return;
    } catch (error) {
      if (error instanceof FnsError) throw error;
      if (isNetworkError(error)) {
        lastError = new FnsError(
          `FastNoteSync 写入失败：${endpoint} 无法访问。请先授予该域名访问权限。`,
          0,
          true,
        );
        continue;
      }
      lastError = error;
    }
  }
  if (lastError instanceof FnsError) throw lastError;
  throw new FnsError(String((lastError as Error)?.message || "FastNoteSync 写入失败"), 0, true);
}

/** Real connection probe: performs the same GET the panel uses, no fake latency. */
export async function probeFastNoteSync(
  config: Partial<FnsConfig>,
  date: string,
): Promise<FnsProbeResult> {
  const started = Date.now();
  const endpoints = buildFnsEndpoints({
    baseUrl: config.baseUrl ?? "",
    fallbackUrl: config.fallbackUrl ?? "",
  });
  if (endpoints.length === 0) {
    return { ok: false, error: "FastNoteSync 地址为空，请先填写 Primary URL。", latencyMs: Date.now() - started };
  }
  if (!String(config.token ?? "").trim()) {
    return { ok: false, error: "FastNoteSync Auth Token 为空，请先填写令牌。", latencyMs: Date.now() - started };
  }
  const vault = String(config.vault ?? "").trim() || "obsidian";
  const dir = String(config.dir ?? "notes/dailynotes");
  const probePath = notePathFromDir(dir, date);
  let lastError = "";

  for (const endpoint of endpoints) {
    try {
      const { status, envelope } = await requestNote(endpoint, vault, probePath, String(config.token), 8_000);
      const latencyMs = Date.now() - started;
      if (envelope?.code === 308) {
        return { ok: false, endpoint, status: 308, latencyMs, error: "令牌已过期或无效（code 308）", vault, probePath };
      }
      if (status === 401 || status === 403) {
        return { ok: false, endpoint, status, latencyMs, error: `认证失败（HTTP ${status}），请检查 Auth Token`, vault, probePath };
      }
      if (status === 404) {
        return { ok: true, endpoint, status, latencyMs, hasTodayNote: false, vault, probePath };
      }
      if (status >= 500) {
        lastError = `HTTP ${status} (${endpoint})`;
        continue;
      }
      if (status >= 400) {
        return { ok: false, endpoint, status, latencyMs, error: `HTTP ${status} (${endpoint})`, vault, probePath };
      }
      return {
        ok: true,
        endpoint,
        status,
        latencyMs,
        hasTodayNote: Boolean(envelope?.code === 1 && envelope.data),
        vault,
        probePath,
      };
    } catch (error) {
      if (isNetworkError(error)) {
        return {
          ok: false,
          endpoint,
          latencyMs: Date.now() - started,
          error: `无法连接 ${endpoint}（浏览器拦截或网络不可达）`,
          permissionHint: true,
          vault,
          probePath,
        };
      }
      lastError = `${String((error as Error)?.message || error)} (${endpoint})`;
    }
  }
  return {
    ok: false,
    latencyMs: Date.now() - started,
    error: lastError || "所有 FastNoteSync 端点均不可达",
    vault,
    probePath,
  };
}
