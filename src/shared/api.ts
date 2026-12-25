import { getLocalNote, saveLocalNote } from "./storage";
import type {
  AddTaskInput,
  ConnectionResult,
  DataSourceMode,
  MutationHint,
  Settings,
} from "./types";

/**
 * Data source adapters.
 *
 * local            chrome.storage.local Markdown notes (zero setup, default)
 * day-planner-api  self-hosted HTTP planner: /plan for reads, /action (or /note) for writes
 * fastnotesync     FastNoteSync REST: GET /api/note to read, POST /api/note to write
 */

export interface ReadResult {
  content: string;
  id?: string;
}

export interface DataSourceAdapter {
  mode: DataSourceMode;
  writable: boolean;
  read(date: string): Promise<ReadResult>;
  write(date: string, content: string, hint?: MutationHint): Promise<void>;
  test(): Promise<ConnectionResult>;
}

const REQUEST_TIMEOUT_MS = 15000;

function normalizeBase(base: string): string {
  return base.trim().replace(/\/+$/, "");
}

function authHeaders(token: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const trimmed = token.trim();
  if (trimmed) headers.Authorization = `Bearer ${trimmed}`;
  return headers;
}

interface HttpResult {
  status: number;
  body: unknown;
  text: string;
}

async function request(url: string, init: RequestInit): Promise<HttpResult> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    : null;
  try {
    const response = await fetch(url, controller ? { ...init, signal: controller.signal } : init);
    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = text;
      }
    }
    return { status: response.status, body, text };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

function describeStatus(status: number, text: string): string {
  const snippet = text.trim().slice(0, 180);
  return snippet ? `HTTP ${status}: ${snippet}` : `HTTP ${status}`;
}

/** Dig the Markdown body out of whatever envelope the server used. */
export function extractMarkdown(payload: unknown, depth = 0): string | null {
  if (typeof payload === "string") return payload.trim() ? payload : null;
  if (!payload || typeof payload !== "object" || depth > 4) return null;
  const record = payload as Record<string, unknown>;
  for (const key of ["content", "markdown", "note", "body", "raw", "text"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim().length > 0) return value;
  }
  for (const key of ["data", "result", "response", "payload", "plan"]) {
    const nested = extractMarkdown(record[key], depth + 1);
    if (nested) return nested;
  }
  if (Array.isArray(record.tasks)) return tasksToMarkdown(record.tasks);
  return null;
}

export function tasksToMarkdown(tasks: unknown[]): string | null {
  const lines: string[] = [];
  for (const entry of tasks) {
    if (!entry || typeof entry !== "object") continue;
    const task = entry as Record<string, unknown>;
    const title =
      typeof task.title === "string"
        ? task.title
        : typeof task.text === "string"
          ? task.text
          : typeof task.name === "string"
            ? task.name
            : null;
    if (!title) continue;
    const status = typeof task.status === "string" ? task.status.toLowerCase() : "";
    const done = task.done === true || task.completed === true || status === "done";
    const doing = status === "doing" || status === "in-progress" || status === "in_progress";
    const marker = done ? "x" : doing ? "/" : " ";
    const rawTime =
      typeof task.time === "string"
        ? task.time
        : typeof task.startTime === "string"
          ? task.startTime
          : "";
    const time = /^\d{1,2}:\d{2}$/.test(rawTime) ? rawTime.padStart(5, "0") : "";
    const estimate =
      typeof task.estimateMinutes === "number" && task.estimateMinutes > 0
        ? ` <sup>${Math.round(task.estimateMinutes)}m</sup>`
        : "";
    lines.push(`- [${marker}]${time ? ` ${time}` : ""} ${title}${estimate}`.trimEnd());
  }
  return lines.length > 0 ? lines.join("\n") : null;
}

function extractRemoteId(payload: unknown, depth = 0): string | undefined {
  if (!payload || typeof payload !== "object" || depth > 4) return undefined;
  const record = payload as Record<string, unknown>;
  for (const key of ["id", "noteId", "note_id"]) {
    const value = record[key];
    if (typeof value === "string" && value.length > 0) return value;
    if (typeof value === "number") return String(value);
  }
  for (const key of ["data", "result", "note"]) {
    const nested = extractRemoteId(record[key], depth + 1);
    if (nested) return nested;
  }
  return undefined;
}

function localAdapter(): DataSourceAdapter {
  return {
    mode: "local",
    writable: true,
    async read(date: string) {
      const note = await getLocalNote(date);
      return { content: note.content };
    },
    async write(date: string, content: string) {
      await saveLocalNote(date, content);
    },
    async test() {
      return { ok: true, message: "Local Markdown storage is ready." };
    },
  };
}

function actionFromHint(date: string, hint: MutationHint): Record<string, unknown> | null {
  const task = hint.task;
  const keyword = task?.displayTitle ?? "";
  const rawLine = task?.rawLine ?? "";
  const time = task?.startTime ?? "";
  switch (hint.kind) {
    case "toggle-done":
      return { action: hint.done ? "done" : "reopen", date, keyword, rawLine, time };
    case "doing":
      return { action: "doing", date, keyword, rawLine, time };
    case "postpone":
      return { action: "postpone", date, keyword, rawLine, time, notes: hint.reason ?? "" };
    case "add": {
      const input: AddTaskInput | undefined = hint.input;
      return {
        action: "add",
        date,
        title: input?.title ?? "",
        time: input?.time ?? "",
        duration: input?.durationMinutes ?? null,
        rawLine: input?.raw ?? "",
      };
    }
    case "sort-time":
      return { action: "sort", date, sortBy: "time" };
    case "sort-sup":
      return { action: "sort", date, sortBy: "sup" };
    default:
      return null;
  }
}

function apiAdapter(settings: Settings): DataSourceAdapter {
  const base = normalizeBase(settings.apiBaseUrl);
  const headers = authHeaders(settings.apiToken);

  return {
    mode: "day-planner-api",
    writable: true,
    async read(date: string) {
      if (!base) throw new Error("Day Planner API base URL is empty.");
      const response = await request(`${base}/api/dsh-day-planner/plan`, {
        method: "POST",
        headers,
        body: JSON.stringify({ date, forceRefresh: true }),
      });
      if (response.status >= 400) throw new Error(describeStatus(response.status, response.text));
      const markdown = extractMarkdown(response.body);
      if (!markdown) throw new Error("The planner API did not return any Markdown content.");
      return { content: markdown };
    },
    async write(date: string, content: string, hint?: MutationHint) {
      if (!base) throw new Error("Day Planner API base URL is empty.");
      const action = hint ? actionFromHint(date, hint) : null;
      if (action) {
        const response = await request(`${base}/api/dsh-day-planner/action`, {
          method: "POST",
          headers,
          body: JSON.stringify(action),
        });
        if (response.status < 400) return;
        if (response.status !== 404 && response.status !== 405) {
          throw new Error(describeStatus(response.status, response.text));
        }
      }
      const response = await request(`${base}/api/dsh-day-planner/note`, {
        method: "POST",
        headers,
        body: JSON.stringify({ date, content }),
      });
      if (response.status >= 400) throw new Error(describeStatus(response.status, response.text));
    },
    async test() {
      if (!base) return { ok: false, message: "Add the API base URL first." };
      try {
        const response = await request(`${base}/api/dsh-day-planner/plan`, {
          method: "POST",
          headers,
          body: JSON.stringify({ date: new Date().toISOString().slice(0, 10), forceRefresh: true }),
        });
        if (response.status >= 400) {
          return { ok: false, message: describeStatus(response.status, response.text) };
        }
        const markdown = extractMarkdown(response.body);
        return {
          ok: true,
          message: markdown ? "Planner API responded with Markdown." : "Planner API reachable.",
        };
      } catch (error) {
        return { ok: false, message: errorMessage(error) };
      }
    },
  };
}

export function formatNotePath(template: string, date: string): string {
  const [year = "", month = "", day = ""] = date.split("-");
  const fallback = `notes/dailynotes/${date}.md`;
  const source = template.trim() || fallback;
  return source
    .replace(/\{\{YYYY-MM-DD\}\}/g, date)
    .replace(/\{\{YYYY\}\}/g, year)
    .replace(/\{\{MM\}\}/g, month)
    .replace(/\{\{DD\}\}/g, day)
    .replace(/^\/+/, "");
}

function fastNoteSyncAdapter(settings: Settings): DataSourceAdapter {
  const base = normalizeBase(settings.fnsBaseUrl);
  const headers = authHeaders(settings.fnsToken);
  const ids = new Map<string, string>();

  function notePath(date: string): string {
    return formatNotePath(settings.fnsNotePath, date);
  }

  return {
    mode: "fastnotesync",
    writable: true,
    async read(date: string) {
      if (!base) throw new Error("FastNoteSync base URL is empty.");
      const path = notePath(date);
      const query = new URLSearchParams({ vault: settings.fnsVault, path });
      const response = await request(`${base}/api/note?${query.toString()}`, {
        method: "GET",
        headers,
      });
      if (response.status >= 400) throw new Error(describeStatus(response.status, response.text));
      const markdown = extractMarkdown(response.body);
      if (!markdown) throw new Error(`Note ${path} is empty or missing.`);
      const id = extractRemoteId(response.body);
      if (id) ids.set(date, id);
      return { content: markdown, id };
    },
    async write(date: string, content: string, hint?: MutationHint) {
      if (!base) throw new Error("FastNoteSync base URL is empty.");
      const path = notePath(date);
      const id = ids.get(date) ?? "skip";
      const size = new TextEncoder().encode(content).length;
      const response = await request(`${base}/api/note`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          id,
          vault: settings.fnsVault,
          path,
          content,
          size,
        }),
      });
      if (response.status >= 400) throw new Error(describeStatus(response.status, response.text));
      void hint;
    },
    async test() {
      if (!base) return { ok: false, message: "Add the FastNoteSync base URL first." };
      const path = notePath(new Date().toISOString().slice(0, 10));
      const query = new URLSearchParams({ vault: settings.fnsVault, path });
      try {
        const response = await request(`${base}/api/note?${query.toString()}`, {
          method: "GET",
          headers,
        });
        if (response.status === 404) {
          return { ok: true, message: `Server reachable, note ${path} does not exist yet.` };
        }
        if (response.status >= 400) {
          return { ok: false, message: describeStatus(response.status, response.text) };
        }
        const markdown = extractMarkdown(response.body);
        return {
          ok: true,
          message: markdown ? `Read ${path} successfully.` : `Server reachable (${path}).`,
        };
      } catch (error) {
        return { ok: false, message: errorMessage(error) };
      }
    },
  };
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError") return "Request timed out.";
    return error.message;
  }
  return String(error);
}

export function createAdapter(settings: Settings): DataSourceAdapter {
  switch (settings.mode) {
    case "day-planner-api":
      return apiAdapter(settings);
    case "fastnotesync":
      return fastNoteSyncAdapter(settings);
    default:
      return localAdapter();
  }
}

export async function testConnection(settings: Settings): Promise<ConnectionResult> {
  try {
    return await createAdapter(settings).test();
  } catch (error) {
    return { ok: false, message: errorMessage(error) };
  }
}

/** Ask for a runtime host permission for a user-supplied server origin. */
export async function requestHostPermission(baseUrl: string): Promise<boolean> {
  try {
    if (typeof chrome === "undefined" || !chrome.permissions) return false;
    const origin = new URL(baseUrl).origin;
    const origins = [`${origin}/*`];
    const granted = await chrome.permissions.request({ origins });
    return Boolean(granted);
  } catch {
    return false;
  }
}

export async function hasHostPermission(baseUrl: string): Promise<boolean> {
  try {
    if (typeof chrome === "undefined" || !chrome.permissions) return false;
    const origin = new URL(baseUrl).origin;
    return await chrome.permissions.contains({ origins: [`${origin}/*`] });
  } catch {
    return false;
  }
}
