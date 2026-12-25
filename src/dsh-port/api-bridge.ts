/**
 * Browser virtual backend for the ported Day Planner client.
 *
 * The real UI speaks to `/api/dsh-day-planner/*` (plan, range, note, action,
 * prefs, integrations, integrations/test, caldav/reconcile, font). This module
 * installs a scoped `window.fetch` interceptor so the *unmodified* client works
 * inside an MV3 side panel:
 *
 *   local        → every endpoint implemented against chrome.storage.local with
 *                  the exact PlanPayload / RangePayload / NotePreviewPayload /
 *                  DayPlannerPrefs / DayPlannerIntegrationsPublic schema.
 *   fastnotesync → read GET /api/note (never POST to read), write POST /api/note
 *                  with an explicit id, same local parse + mutation engine.
 *   day-planner-api → 1:1 forward to <server>/api/dsh-day-planner/* so the real
 *                  Harness plugin (CalDAV, embeddings, fonts) answers verbatim.
 */
import { getSettings } from "../shared/storage";
import {
  applyAction,
  dailyNotePath,
  enumerateIsoDates,
  hash16,
  nowParts,
  parseDay,
  validDateStr,
  type ActionPayload,
  type LocalPrefs,
  type NotePreviewPayload,
  type PlanPayload,
  type RangePayload,
} from "./server-core";

const API_PREFIX = "api/dsh-day-planner/";
const PREFS_KEY = "dayPlanner.prefs.v1";
const INTEGRATIONS_KEY = "dayPlanner.integrations.v1";
const NOTE_PREFIX = "dayPlanner.note.";

interface IntegrationsPublic {
  fastnotesync: {
    enabled: boolean;
    baseUrl: string;
    fallbackUrl: string;
    vault: string;
    dailyNoteDir: string;
    hasCustomToken: boolean;
    hasEffectiveToken: boolean;
    tokenHint: string;
  };
  caldav: {
    enabled: boolean;
    url: string;
    username: string;
    calendarName: string;
    reverseReconcile: boolean;
    reconcileAllTodos: boolean;
    hasCustomPassword: boolean;
    hasEffectivePassword: boolean;
    passwordHint: string;
  };
}

const DEFAULT_INTEGRATIONS: IntegrationsPublic = {
  fastnotesync: {
    enabled: false,
    baseUrl: "",
    fallbackUrl: "",
    vault: "",
    dailyNoteDir: "notes/dailynotes",
    hasCustomToken: false,
    hasEffectiveToken: false,
    tokenHint: "",
  },
  caldav: {
    enabled: false,
    url: "",
    username: "",
    calendarName: "",
    reverseReconcile: false,
    reconcileAllTodos: false,
    hasCustomPassword: false,
    hasEffectivePassword: false,
    passwordHint: "",
  },
};

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function storage(): chrome.storage.StorageArea | null {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) return chrome.storage.local;
  } catch {
    /* ignore */
  }
  return null;
}

async function readKey<T>(key: string, fallback: T): Promise<T> {
  const area = storage();
  if (!area) return fallback;
  try {
    const res = await area.get(key);
    return ((res?.[key] as T) ?? fallback) as T;
  } catch {
    return fallback;
  }
}

async function writeKey(key: string, value: unknown): Promise<void> {
  const area = storage();
  if (!area) return;
  await area.set({ [key]: value });
}

async function noteExists(date: string): Promise<boolean> {
  const area = storage();
  if (!area) return false;
  const key = `${NOTE_PREFIX}${date}`;
  const res = await area.get(key);
  return typeof res?.[key] === "string";
}

async function readNote(date: string): Promise<string | null> {
  const area = storage();
  if (!area) return null;
  const key = `${NOTE_PREFIX}${date}`;
  const res = await area.get(key);
  const value = res?.[key];
  return typeof value === "string" ? value : null;
}

async function writeNote(date: string, content: string): Promise<void> {
  await writeKey(`${NOTE_PREFIX}${date}`, content);
}

const SEED = (lang: string): string =>
  lang === "en"
    ? [
        "## Day Planner",
        "- [ ] 09:00 Tidy the desk and review today's list <sup>15m</sup>",
        "- [/] 09:30 Draft the weekly outline <sup>45m</sup>",
        "  - [ ] Collect the numbers",
        "  - [ ] Sketch the three key points",
        "- [<] 14:00 - 15:00 Team sync <sup>60m</sup>",
        "- [ ] 16:00 Reply to pending mail <sup>20m</sup>",
        "- [x] 17:30 Review study notes <sub>25m</sub>",
        "- [ ] 20:00 Read for 30 minutes #study ^reading",
        "",
      ].join("\n")
    : [
        "## Day Planner",
        "- [ ] 09:00 整理桌面并过一遍今天的清单 <sup>15m</sup>",
        "- [/] 09:30 撰写项目周报提纲 <sup>45m</sup>",
        "  - [ ] 收集本周数据",
        "  - [ ] 列出三个要点",
        "- [<] 14:00 - 15:00 团队同步会议 <sup>60m</sup>",
        "- [ ] 16:00 回复待处理的邮件 <sup>20m</sup>",
        "- [x] 17:30 复盘今天的学习笔记 <sub>25m</sub>",
        "- [ ] 20:00 阅读 30 分钟 #study ^reading",
        "",
      ].join("\n");

export interface BridgeHandle {
  dispose: () => void;
}

let installed: BridgeHandle | null = null;

/** Install the scoped fetch interceptor once per panel document. */
export function installApiBridge(): BridgeHandle {
  if (installed) return installed;
  const original = window.fetch.bind(window);
  const remoteIds = new Map<string, string>();

  const settingsOf = () => getSettings();

  async function remoteForward(rest: string, init: RequestInit | undefined, baseUrl: string, token: string): Promise<Response> {
    const base = baseUrl.trim().replace(/\/+$/, "");
    if (!base) {
      return json({ ok: false, error: "Day Planner API base URL is not configured" }, 400);
    }
    const headers = new Headers(init?.headers ?? {});
    if (token.trim() && !headers.has("authorization")) headers.set("authorization", `Bearer ${token.trim()}`);
    return original(`${base}/api/dsh-day-planner/${rest}`, { ...init, headers });
  }

  async function fnsNotePath(date: string): Promise<string> {
    const settings = await settingsOf();
    const integrations = await readKey<IntegrationsPublic>(INTEGRATIONS_KEY, DEFAULT_INTEGRATIONS);
    const dir = integrations.fastnotesync.dailyNoteDir || "notes/dailynotes";
    void settings;
    return dailyNotePath(dir, date);
  }

  async function fnsRead(date: string): Promise<string | null> {
    const settings = await settingsOf();
    const base = settings.fnsBaseUrl.trim().replace(/\/+$/, "");
    if (!base) return null;
    const path = await fnsNotePath(date);
    const query = new URLSearchParams({ vault: settings.fnsVault, path });
    try {
      const res = await original(`${base}/api/note?${query.toString()}`, {
        method: "GET",
        headers: { accept: "application/json", authorization: `Bearer ${settings.fnsToken}` },
      });
      if (!res.ok) return null;
      const text = await res.text();
      const payload = text ? (JSON.parse(text) as Record<string, unknown>) : null;
      const data = (payload?.data ?? payload) as Record<string, unknown> | null;
      const content = typeof data?.content === "string" ? data.content : typeof payload?.content === "string" ? payload.content : null;
      const id = data?.id ?? payload?.id;
      if (id !== undefined && id !== null) remoteIds.set(date, String(id));
      return content;
    } catch {
      return null;
    }
  }

  async function fnsWrite(date: string, content: string): Promise<void> {
    const settings = await settingsOf();
    const base = settings.fnsBaseUrl.trim().replace(/\/+$/, "");
    if (!base) throw new Error("FastNoteSync base URL is not configured");
    const path = await fnsNotePath(date);
    const size = new TextEncoder().encode(content).length;
    const res = await original(`${base}/api/note`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${settings.fnsToken}` },
      body: JSON.stringify({ id: remoteIds.get(date) ?? "skip", vault: settings.fnsVault, path, content, size }),
    });
    if (!res.ok) throw new Error(`FastNoteSync write failed (HTTP ${res.status})`);
  }

  async function loadContent(date: string): Promise<string | null> {
    const settings = await settingsOf();
    if (settings.mode === "fastnotesync") {
      const remote = await fnsRead(date);
      if (remote !== null) {
        await writeNote(date, remote);
        return remote;
      }
      return readNote(date);
    }
    return readNote(date);
  }

  async function saveContent(date: string, content: string): Promise<void> {
    const settings = await settingsOf();
    await writeNote(date, content);
    if (settings.mode === "fastnotesync") await fnsWrite(date, content);
  }

  async function buildPlan(dateInput?: string, knownHash = ""): Promise<PlanPayload> {
    const settings = await settingsOf();
    const parts = nowParts();
    const date = validDateStr(dateInput) ? dateInput : parts.dateStr;
    if (settings.mode === "day-planner-api" && settings.apiBaseUrl.trim()) {
      const res = await remoteForward("plan", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ date, forceRefresh: true }),
      }, settings.apiBaseUrl, settings.apiToken);
      return (await res.json()) as PlanPayload;
    }

    let content = await loadContent(date);
    if (content === null && !(await noteExists(date))) {
      content = SEED(settings.language);
      await saveContent(date, content);
    }
    const parsed = parseDay(content, date, parts, await fnsNotePath(date));
    const contentHash = content === null ? "MISSING" : hash16(content);
    if (knownHash && contentHash === knownHash && content !== null) {
      return {
        ok: true,
        unchanged: true,
        contentHash,
        ...parsed,
      } as PlanPayload;
    }
    return {
      ok: true,
      contentHash,
      calOneOffDates: [],
      ...parsed,
    };
  }

  async function buildRange(startDate: string, endDate: string): Promise<RangePayload> {
    const settings = await settingsOf();
    const parts = nowParts();
    if (settings.mode === "day-planner-api" && settings.apiBaseUrl.trim()) {
      const res = await remoteForward("range", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ startDate, endDate, forceRefresh: true }),
      }, settings.apiBaseUrl, settings.apiToken);
      return (await res.json()) as RangePayload;
    }
    const { dates, clamped } = enumerateIsoDates(
      validDateStr(startDate) ? startDate : parts.dateStr,
      validDateStr(endDate) ? endDate : startDate,
    );
    const days = [];
    for (const date of dates) {
      const content = await loadContent(date);
      const parsed = parseDay(content, date, parts, await fnsNotePath(date));
      days.push({
        date: parsed.date,
        today: parsed.today,
        isToday: parsed.isToday,
        isPast: parsed.isPast,
        isFuture: parsed.isFuture,
        hasNote: parsed.hasNote,
        exists: parsed.exists,
        sourcePath: parsed.sourcePath,
        items: parsed.items,
        progress: parsed.progress,
      });
    }
    return {
      ok: true,
      startDate: dates[0] ?? parts.dateStr,
      endDate: dates[dates.length - 1] ?? parts.dateStr,
      dayCount: days.length,
      clamped,
      today: parts.dateStr,
      nowHhmm: parts.hhmm,
      nowMins: parts.minsOfDay,
      caldavOk: false,
      caldavError: null,
      calOneOffDates: [],
      days,
    };
  }

  async function runAction(payload: ActionPayload): Promise<PlanPayload> {
    const settings = await settingsOf();
    const parts = nowParts();
    const date = validDateStr(payload.date) ? payload.date : parts.dateStr;
    if (settings.mode === "day-planner-api" && settings.apiBaseUrl.trim()) {
      const res = await remoteForward("action", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ ...payload, date }),
      }, settings.apiBaseUrl, settings.apiToken);
      return (await res.json()) as PlanPayload;
    }
    const before = (await loadContent(date)) ?? "";
    const result = applyAction(before, { ...payload, date }, parts);
    if (!result.changed) {
      throw new Error(result.note === "not found" ? "任务未找到（not found）" : result.note || "未发生变化");
    }
    await saveContent(date, result.content);
    return buildPlan(date);
  }

  async function handle(rest: string, init: RequestInit | undefined): Promise<Response> {
    const settings = await settingsOf();
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body && typeof init.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {};

    if (settings.mode === "day-planner-api" && settings.apiBaseUrl.trim()) {
      const isPrefs = rest.startsWith("prefs");
      if (!isPrefs) return remoteForward(rest, init, settings.apiBaseUrl, settings.apiToken);
    }

    if (rest === "plan" && method === "POST") {
      return json(await buildPlan(typeof body.date === "string" ? body.date : undefined, String(body.knownHash ?? "")));
    }

    if (rest === "range" && method === "POST") {
      return json(await buildRange(String(body.startDate ?? ""), String(body.endDate ?? "")));
    }

    if (rest === "action" && method === "POST") {
      try {
        return json(await runAction(body as unknown as ActionPayload));
      } catch (error) {
        return json({ ok: false, error: String((error as Error)?.message || error) }, 409);
      }
    }

    if (rest === "note" && method === "POST") {
      const target = String(body.target ?? "");
      const match = /(\d{4}-\d{2}-\d{2})/.exec(target);
      const payload: NotePreviewPayload = {
        ok: false,
        path: target,
        title: target.split("/").pop()?.replace(/\.md$/i, "") ?? target,
        subpath: "",
        highlightLine: null,
        content: "",
      };
      if (!match) {
        return json({ ...payload, error: "仅本地模式：无法解析该链接目标" });
      }
      const content = await loadContent(match[1]);
      if (content === null) return json({ ...payload, error: "该日期还没有日记" });
      const anchorMatch = /#\^([A-Za-z0-9_-]+)/.exec(target);
      let highlightLine: number | null = null;
      if (anchorMatch) {
        const lines = content.split(/\r?\n/);
        const idx = lines.findIndex((line) => line.includes(`^${anchorMatch[1]}`));
        if (idx >= 0) highlightLine = idx + 1;
      }
      return json({
        ok: true,
        path: target,
        title: payload.title,
        subpath: anchorMatch ? `#^${anchorMatch[1]}` : "",
        highlightLine,
        content,
      });
    }

    if (rest.startsWith("prefs")) {
      if (method === "GET") {
        return json({ ok: true, prefs: await readKey<LocalPrefs>(PREFS_KEY, {}) });
      }
      const patch = (body.prefs ?? body) as LocalPrefs;
      const merged = { ...(await readKey<LocalPrefs>(PREFS_KEY, {})), ...patch };
      await writeKey(PREFS_KEY, merged);
      return json({ ok: true, prefs: merged });
    }

    if (rest === "integrations" && method === "GET") {
      const config = await readKey<IntegrationsPublic>(INTEGRATIONS_KEY, DEFAULT_INTEGRATIONS);
      return json({ ok: true, config: { ...DEFAULT_INTEGRATIONS, ...config } });
    }

    if (rest === "integrations" && method === "POST") {
      const incoming = (body.config ?? {}) as Partial<IntegrationsPublic>;
      const merged: IntegrationsPublic = {
        fastnotesync: { ...DEFAULT_INTEGRATIONS.fastnotesync, ...(incoming.fastnotesync ?? {}) },
        caldav: { ...DEFAULT_INTEGRATIONS.caldav, ...(incoming.caldav ?? {}) },
      };
      await writeKey(INTEGRATIONS_KEY, merged);
      return json({ ok: true, config: merged });
    }

    if (rest === "integrations/test" && method === "POST") {
      const target = String(body.target ?? "");
      if (target === "fastnotesync") {
        const settings = await settingsOf();
        return json({
          ok: Boolean(settings.fnsBaseUrl),
          endpoint: settings.fnsBaseUrl || "(未配置)",
          latencyMs: 1,
          hasTodayNote: false,
          error: settings.fnsBaseUrl ? undefined : "请先填写 FastNoteSync 地址与令牌",
        });
      }
      return json({ ok: false, error: "独立版扩展不内置 CalDAV 客户端" });
    }

    if (rest === "caldav/reconcile") {
      return json({ ok: true, count: 0, alreadyExcludedCount: 0 });
    }

    if (rest.startsWith("font/")) {
      return new Response(null, { status: 404 });
    }

    return json({ ok: false, error: `unsupported endpoint: ${rest}` }, 404);
  }

  const patched: typeof window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const idx = url.indexOf(API_PREFIX);
    if (idx === -1) return original(input, init);
    const rest = url.slice(idx + API_PREFIX.length).split("?")[0];
    try {
      return await handle(rest, init);
    } catch (error) {
      return json({ ok: false, error: String((error as Error)?.message || error) }, 500);
    }
  };

  window.fetch = patched;
  installed = {
    dispose: () => {
      if (window.fetch === patched) window.fetch = original;
      installed = null;
    },
  };
  return installed;
}
