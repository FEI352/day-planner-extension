/**
 * Browser virtual backend for the ported Day Planner client.
 *
 * The real UI speaks to `/api/dsh-day-planner/*`. This module installs a scoped
 * `window.fetch` interceptor so the *unmodified* client works inside an MV3
 * side panel:
 *
 *   local            chrome.storage.local Markdown (zero setup, seeds a demo note)
 *   fastnotesync     real FastNoteSync REST (GET to read, POST to write) — never
 *                    seeds demo data, never hides auth/network errors
 *   day-planner-api  1:1 forward to <server>/api/dsh-day-planner/* so CalDAV,
 *                    vault link resolution and the STFangsong font keep working
 *
 * Single source of truth: the extension settings record (chrome.storage.local).
 * `GET/POST integrations` is a projection of that record, so the panel's Sync
 * card and the options page can never disagree again.
 */
import { getSettings, saveSettings } from "../shared/storage";
import { createEmbedResolver, type ResolvedText } from "./embed-resolver";
import type { Settings } from "../shared/types";
import {
  dirFromNotePath,
  maskToken,
  notePathFromDir,
  probeFastNoteSync,
  readFastNote,
  writeFastNote,
  type FnsConfig,
} from "./fns-client";
import {
  cleanCaldavUrl,
  countEventsForDate,
  getCaldavWindow,
  reconcileCaldav,
  testCaldavConnection,
  type CaldavConfig,
} from "./caldav";
import {
  applyAction,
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
const LEGACY_INTEGRATIONS_KEY = "dayPlanner.integrations.v1";
const NOTE_PREFIX = "dayPlanner.note.";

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

async function readNote(date: string): Promise<string | null> {
  const area = storage();
  if (!area) return null;
  const res = await area.get(`${NOTE_PREFIX}${date}`);
  const value = res?.[`${NOTE_PREFIX}${date}`];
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
        "- [x] 17:30 DONE 复盘今天的学习笔记 <sub>25m</sub>",
        "- [ ] 20:00 阅读 30 分钟 #study ^reading",
        "",
      ].join("\n");

function fnsConfigOf(settings: Settings): FnsConfig {
  return {
    baseUrl: settings.fnsBaseUrl,
    fallbackUrl: settings.fnsFallbackUrl,
    vault: settings.fnsVault || "obsidian",
    dir: dirFromNotePath(settings.fnsNotePath),
    token: settings.fnsToken,
  };
}

function notePathOf(settings: Settings, date: string): string {
  return notePathFromDir(dirFromNotePath(settings.fnsNotePath), date);
}

function caldavConfigOf(settings: Settings): CaldavConfig {
  return {
    enabled: settings.caldavEnabled,
    url: cleanCaldavUrl(settings.caldavCollectionUrl || settings.caldavUrl),
    username: settings.caldavUsername || settings.caldavEmail,
    password: settings.caldavPassword,
    calendarName: settings.caldavCalendarName,
    reverseReconcile: settings.caldavReverseReconcile,
    reconcileAllTodos: settings.caldavReconcileAllTodos,
    collectionUrl: cleanCaldavUrl(settings.caldavCollectionUrl) || undefined,
  };
}

function maskSecret(value: string): string {
  return maskToken(value);
}

function sourcePathOf(settings: Settings, date: string): string {
  return settings.mode === "local" ? `notes/dailynotes/${date}.md` : notePathOf(settings, date);
}

/** Host-level status bus: the panel shows a persistent banner on failures. */
export const bridgeEvents = new EventTarget();

export interface BridgeHandle {
  dispose: () => void;
}

let installed: BridgeHandle | null = null;

/** Install the scoped fetch interceptor once per panel document. */
export function installApiBridge(): BridgeHandle {
  if (installed) return installed;
  const original = window.fetch.bind(window);

  // Note ids are only meaningful for the config that produced them.
  const noteIds = new Map<string, string>();
  let configSignature = "";

  function syncConfigSignature(config: FnsConfig): void {
    const next = `${config.baseUrl}|${config.fallbackUrl ?? ""}|${config.vault}|${config.dir}|${config.token.length}`;
    if (next !== configSignature) {
      configSignature = next;
      noteIds.clear();
    }
  }

  async function settingsNow(): Promise<Settings> {
    const settings = await getSettings();
    syncConfigSignature(fnsConfigOf(settings));
    return settings;
  }

  async function remoteForward(rest: string, init: RequestInit | undefined, baseUrl: string, token: string): Promise<Response> {
    const base = baseUrl.trim().replace(/\/+$/, "");
    if (!base) return json({ ok: false, error: "Day Planner API base URL is not configured" }, 400);
    const headers = new Headers(init?.headers ?? {});
    if (token.trim() && !headers.has("authorization")) headers.set("authorization", `Bearer ${token.trim()}`);
    return original(`${base}/api/dsh-day-planner/${rest}`, { ...init, headers });
  }

  /**
   * Load one day. `null` means "there is genuinely no note" (local miss or FNS 404).
   * FNS auth/network failures throw, so the panel can show the real reason.
   */
  async function loadContent(date: string): Promise<string | null> {
    const settings = await settingsNow();
    if (settings.mode === "fastnotesync") {
      const config = fnsConfigOf(settings);
      const path = notePathOf(settings, date);
      const result = await readFastNote(config, path);
      if (result.content === null) return null;
      if (result.id) noteIds.set(`${config.baseUrl}|${config.vault}|${path}`, result.id);
      await writeNote(date, result.content);
      return result.content;
    }
    return readNote(date);
  }

  async function saveContent(date: string, content: string): Promise<void> {
    const settings = await settingsNow();
    if (settings.mode === "fastnotesync") {
      const config = fnsConfigOf(settings);
      const path = notePathOf(settings, date);
      const id = noteIds.get(`${config.baseUrl}|${config.vault}|${path}`);
      await writeFastNote(config, path, content, id);
    }
    await writeNote(date, content);
  }

  /** Resolve cross-file [[#^anchor]] embeds for every line before parsing. */
  async function resolveEmbeds(content: string | null, date: string): Promise<Map<number, ResolvedText>> {
    const map = new Map<number, ResolvedText>();
    if (!content) return map;
    if (!/!?\[\[[^\]]+\]\]/.test(content)) return map;
    const resolver = createEmbedResolver({ currentDate: date, loadNote: (target) => loadContent(target) });
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const resolved = await resolver.resolveLine(lines[i], date);
      if (resolved) map.set(i + 1, resolved);
    }
    return map;
  }

  async function buildPlan(dateInput?: string, knownHash = ""): Promise<PlanPayload> {
    const settings = await settingsNow();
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
    // Demo seed exists ONLY for the local data source. A real FastNoteSync
    // server must never receive generated tasks.
    if (content === null && settings.mode === "local") {
      content = SEED(settings.language);
      await writeNote(date, content);
    }

    const caldavConfig = caldavConfigOf(settings);
    let caldavWindow: Awaited<ReturnType<typeof getCaldavWindow>> | null = null;
    if (caldavConfig.enabled) {
      caldavWindow = await getCaldavWindow(caldavConfig, date, date);
      if (!caldavWindow.ok) {
        bridgeEvents.dispatchEvent(
          new CustomEvent("dp:warning", { detail: `CalDAV 同步失败：${caldavWindow.error ?? "unknown"}` }),
        );
      }
    }

    const resolvedText = await resolveEmbeds(content, date);
    const parsed = parseDay(content, date, parts, sourcePathOf(settings, date), caldavWindow ? { byDate: caldavWindow.byDate } : undefined, resolvedText);
    const contentHash = content === null ? "MISSING" : hash16(content);
    if (knownHash && contentHash === knownHash && content !== null) {
      return { ok: true, unchanged: true, contentHash, ...parsed } as PlanPayload;
    }
    return {
      ok: true,
      contentHash,
      calOneOffDates: caldavWindow?.calOneOffDates ?? [],
      ...parsed,
    } as PlanPayload;
  }

  async function buildRange(startDate: string, endDate: string): Promise<RangePayload> {
    const settings = await settingsNow();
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
    const caldavConfig = caldavConfigOf(settings);
    let caldavWindow: Awaited<ReturnType<typeof getCaldavWindow>> | null = null;
    if (caldavConfig.enabled && dates.length > 0) {
      caldavWindow = await getCaldavWindow(caldavConfig, dates[0], dates[dates.length - 1]);
      if (!caldavWindow.ok) {
        bridgeEvents.dispatchEvent(
          new CustomEvent("dp:warning", { detail: `CalDAV 同步失败：${caldavWindow.error ?? "unknown"}` }),
        );
      }
    }
    const days = [];
    for (const date of dates) {
      const content = await loadContent(date);
      const resolvedText = await resolveEmbeds(content, date);
      const parsed = parseDay(content, date, parts, sourcePathOf(settings, date), caldavWindow ? { byDate: caldavWindow.byDate } : undefined, resolvedText);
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
      caldavOk: caldavWindow ? caldavWindow.ok : false,
      caldavError: caldavWindow && !caldavWindow.ok ? caldavWindow.error ?? null : null,
      calOneOffDates: caldavWindow?.calOneOffDates ?? [],
      days,
    };
  }

  async function runAction(payload: ActionPayload): Promise<PlanPayload> {
    const settings = await settingsNow();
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

  async function handleIntegrationsGet(): Promise<Response> {
    const settings = await settingsNow();
    const token = settings.fnsToken.trim();
    const caldavPassword = settings.caldavPassword;
    return json({
      ok: true,
      config: {
        fastnotesync: {
          enabled: settings.mode === "fastnotesync",
          baseUrl: settings.fnsBaseUrl,
          fallbackUrl: settings.fnsFallbackUrl,
          vault: settings.fnsVault,
          dailyNoteDir: dirFromNotePath(settings.fnsNotePath),
          hasCustomToken: Boolean(token),
          hasEffectiveToken: Boolean(token),
          tokenHint: maskToken(token),
        },
        caldav: {
          enabled: settings.caldavEnabled,
          url: settings.caldavUrl,
          username: settings.caldavUsername || settings.caldavEmail,
          email: settings.caldavEmail,
          serverBase: settings.caldavServerBase,
          collectionUrl: settings.caldavCollectionUrl,
          calendarName: settings.caldavCalendarName,
          reverseReconcile: settings.caldavReverseReconcile,
          reconcileAllTodos: settings.caldavReconcileAllTodos,
          hasCustomPassword: Boolean(caldavPassword),
          hasEffectivePassword: Boolean(caldavPassword),
          passwordHint: maskSecret(caldavPassword),
        },
      },
    });
  }

  async function handleIntegrationsSave(body: Record<string, unknown>): Promise<Response> {
    const config = (body.config ?? {}) as Record<string, unknown>;
    const incoming = (config.fastnotesync ?? {}) as Record<string, unknown>;
    const caldavIn = (config.caldav ?? {}) as Record<string, unknown>;
    const settings = await settingsNow();
    const patch: Partial<Settings> = {};

    if (typeof incoming.baseUrl === "string") patch.fnsBaseUrl = incoming.baseUrl.trim();
    if (typeof incoming.fallbackUrl === "string") patch.fnsFallbackUrl = incoming.fallbackUrl.trim();
    if (typeof incoming.vault === "string") patch.fnsVault = incoming.vault.trim();
    if (incoming.calendarName === "default") {
      // "default" is the UI's "choose automatically" placeholder, not a name.
    }
    if (typeof incoming.dailyNoteDir === "string" && incoming.dailyNoteDir.trim()) {
      const dir = incoming.dailyNoteDir.trim().replace(/^\/+|\/+$/g, "");
      patch.fnsNotePath = `${dir}/{{YYYY-MM-DD}}.md`;
    }
    const tokenCandidate = incoming.token ?? incoming.authToken;
    if (typeof tokenCandidate === "string" && tokenCandidate.trim()) {
      patch.fnsToken = tokenCandidate.trim();
    }
    const effectiveBase = String(patch.fnsBaseUrl ?? settings.fnsBaseUrl).trim();
    const enabled = incoming.enabled !== false;
    patch.mode = enabled && effectiveBase ? "fastnotesync" : settings.mode === "fastnotesync" ? "local" : settings.mode;

    const next = await saveSettings(patch);
    syncConfigSignature(fnsConfigOf(next));

    if (caldavIn && typeof caldavIn === "object") {
      const caldavPatch: Partial<Settings> = {};
      if (typeof caldavIn.enabled === "boolean") caldavPatch.caldavEnabled = caldavIn.enabled;
      if (typeof caldavIn.url === "string") {
        const incomingUrl = cleanCaldavUrl(caldavIn.url);
        if (incomingUrl) {
          caldavPatch.caldavUrl = incomingUrl;
          caldavPatch.caldavCollectionUrl = incomingUrl;
        } else if (caldavIn.clearUrl === true) {
          caldavPatch.caldavUrl = "";
          caldavPatch.caldavCollectionUrl = "";
        }
      }
      if (typeof caldavIn.username === "string") caldavPatch.caldavUsername = caldavIn.username.trim();
      if (typeof caldavIn.email === "string") {
        caldavPatch.caldavEmail = caldavIn.email.trim();
        if (!caldavPatch.caldavUsername && caldavIn.email.trim()) caldavPatch.caldavUsername = caldavIn.email.trim();
      }
      if (typeof caldavIn.serverBase === "string") caldavPatch.caldavServerBase = caldavIn.serverBase.trim();
      if (typeof caldavIn.collectionUrl === "string") caldavPatch.caldavCollectionUrl = caldavIn.collectionUrl.trim();
      if (typeof caldavIn.calendarName === "string") caldavPatch.caldavCalendarName = caldavIn.calendarName.trim();
      if (typeof caldavIn.reverseReconcile === "boolean") caldavPatch.caldavReverseReconcile = caldavIn.reverseReconcile;
      if (typeof caldavIn.reconcileAllTodos === "boolean") caldavPatch.caldavReconcileAllTodos = caldavIn.reconcileAllTodos;
      const caldavPassword = caldavIn.password ?? caldavIn.passwordApp;
      if (typeof caldavPassword === "string" && caldavPassword.trim()) {
        caldavPatch.caldavPassword = caldavPassword.trim();
      }
      if (Object.keys(caldavPatch).length > 0) await saveSettings(caldavPatch);
    }

    // The panel writes integrations from its Sync tab; mirror it back so the
    // card immediately shows the persisted values (and the masked token).
    const response = await handleIntegrationsGet();
    return response;
  }

  async function handleTest(body: Record<string, unknown>): Promise<Response> {
    const settings = await settingsNow();
    const draft = (body.draft ?? {}) as Record<string, unknown>;
    const target = String(body.target ?? "");
    if (target === "caldav") {
      const draftUrl = typeof draft.url === "string" ? cleanCaldavUrl(draft.url) : "";
      const config: CaldavConfig = {
        enabled: true,
        url: draftUrl || cleanCaldavUrl(settings.caldavCollectionUrl || settings.caldavUrl),
        collectionUrl: draftUrl || cleanCaldavUrl(settings.caldavCollectionUrl) || undefined,
        username:
          (typeof draft.username === "string" && draft.username.trim()) || settings.caldavEmail || settings.caldavUsername,
        password:
          typeof draft.password === "string" && draft.password.trim() ? draft.password : settings.caldavPassword,
        calendarName: typeof draft.calendarName === "string" ? draft.calendarName : settings.caldavCalendarName,
        serverBase: typeof draft.serverBase === "string" ? draft.serverBase : settings.caldavServerBase,
        reverseReconcile: true,
        reconcileAllTodos: true,
      };
      const probe = await testCaldavConnection(config, nowParts().dateStr, countEventsForDate);
      if (probe.ok && probe.collectionUrl) {
        const patch: Partial<Settings> = { caldavCollectionUrl: probe.collectionUrl, caldavUrl: probe.collectionUrl };
        if (!settings.caldavUsername && config.username) patch.caldavUsername = config.username;
        if (!settings.caldavEmail && config.username.includes("@")) patch.caldavEmail = config.username;
        if (probe.serverBase) patch.caldavServerBase = probe.serverBase;
        const chosen = probe.calendars?.find((c) => c.url === probe.collectionUrl);
        if (!settings.caldavCalendarName && chosen?.displayName) patch.caldavCalendarName = chosen.displayName;
        await saveSettings(patch);
        bridgeEvents.dispatchEvent(new CustomEvent("dp:ok"));
      }
      return json({
        ...probe,
        // the panel shows this number as "events"; report today's count
        eventCount: probe.todayCount ?? probe.eventCount ?? 0,
        calendarName: probe.calendars?.find((c) => c.url === probe.collectionUrl)?.displayName ?? "",
      });
    }
    const config = {
      baseUrl: typeof draft.baseUrl === "string" ? draft.baseUrl : settings.fnsBaseUrl,
      fallbackUrl: typeof draft.fallbackUrl === "string" ? draft.fallbackUrl : settings.fnsFallbackUrl,
      vault: typeof draft.vault === "string" ? draft.vault : settings.fnsVault,
      dir:
        typeof draft.dailyNoteDir === "string" && draft.dailyNoteDir.trim()
          ? draft.dailyNoteDir
          : dirFromNotePath(settings.fnsNotePath),
      token:
        typeof draft.token === "string" && draft.token.trim()
          ? draft.token
          : typeof draft.authToken === "string" && draft.authToken.trim()
            ? draft.authToken
            : settings.fnsToken,
    };
    const probe = await probeFastNoteSync(config, nowParts().dateStr);
    return json({ ...probe, vault: probe.vault ?? config.vault, probePath: probe.probePath ?? notePathFromDir(config.dir, nowParts().dateStr) });
  }

  async function handleNotePreview(body: Record<string, unknown>): Promise<Response> {
    const settings = await settingsNow();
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
    if (!match) return json({ ...payload, error: "无法解析该链接目标" });
    const content = await loadContent(match[1]);
    if (content === null) {
      return json({ ...payload, error: settings.mode === "fastnotesync" ? "该日期在 FastNoteSync 中还没有日记" : "该日期还没有日记" });
    }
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

  async function handle(rest: string, init: RequestInit | undefined): Promise<Response> {
    const settings = await settingsNow();
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body && typeof init.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {};

    if (settings.mode === "day-planner-api" && settings.apiBaseUrl.trim()) {
      return remoteForward(rest, init, settings.apiBaseUrl, settings.apiToken);
    }

    if (rest === "plan" && method === "POST") {
      return json(await buildPlan(typeof body.date === "string" ? body.date : undefined, String(body.knownHash ?? "")));
    }
    if (rest === "range" && method === "POST") {
      return json(await buildRange(String(body.startDate ?? ""), String(body.endDate ?? "")));
    }
    if (rest === "action" && method === "POST") {
      return json(await runAction(body as unknown as ActionPayload));
    }
    if (rest === "note" && method === "POST") {
      return handleNotePreview(body);
    }
    if (rest === "integrations" && method === "GET") {
      return handleIntegrationsGet();
    }
    if (rest === "integrations" && method === "POST") {
      return handleIntegrationsSave(body);
    }
    if (rest === "integrations/test" && method === "POST") {
      return handleTest(body);
    }
    if (rest === "caldav/reconcile") {
      const settingsNow2 = await settingsNow();
      const date = validDateStr(body.date) ? body.date : nowParts().dateStr;
      const config = caldavConfigOf(settingsNow2);
      if (!config.enabled) return json({ ok: true, count: 0, muted: [], deleted: [], skipped: true, reason: "disabled" });
      const noteContent = (await loadContent(date)) ?? "";
      const doneKeys: string[] = [];
      for (const rawLine of noteContent.split(/\r?\n/)) {
        const line = rawLine.trim();
        const isDone = line.startsWith("- [x]") || line.startsWith("- [X]");
        const isCanceled = line.startsWith("- [-]");
        if (!isDone && !isCanceled) continue;
        if (!config.reconcileAllTodos && !/^\s*-\s*\[<\]/.test(line)) continue;
        doneKeys.push(line);
      }
      const result = await reconcileCaldav(config, { date, doneKeys });
      return json(result);
    }
    if (rest.startsWith("font/")) {
      return new Response(null, { status: 404 });
    }

    if (method === "GET") {
      return json({ ok: true, prefs: await readKey<LocalPrefs>(PREFS_KEY, {}) });
    }
    if (method === "POST") {
      const patch = (body.prefs ?? body) as LocalPrefs;
      const merged = { ...(await readKey<LocalPrefs>(PREFS_KEY, {})), ...patch };
      await writeKey(PREFS_KEY, merged);
      return json({ ok: true, prefs: merged });
    }
    return json({ ok: false, error: `unsupported endpoint: ${rest}` }, 404);
  }

  const patched: typeof window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const idx = url.indexOf(API_PREFIX);
    if (idx === -1) return original(input, init);
    const rest = url.slice(idx + API_PREFIX.length).split("?")[0];
    try {
      const response = await handle(rest, init);
      if (response.ok) bridgeEvents.dispatchEvent(new CustomEvent("dp:ok"));
      else {
        const clone = await response.clone().text();
        let message = `HTTP ${response.status}`;
        try {
          const parsed = JSON.parse(clone) as { error?: string };
          if (parsed?.error) message = parsed.error;
        } catch {
          /* keep status text */
        }
        bridgeEvents.dispatchEvent(new CustomEvent("dp:error", { detail: message }));
      }
      return response;
    } catch (error) {
      const message = String((error as Error)?.message || error);
      const permissionHint = Boolean((error as { permissionHint?: boolean })?.permissionHint);
      bridgeEvents.dispatchEvent(new CustomEvent("dp:error", { detail: message }));
      return json({ ok: false, error: message, permissionHint }, 502);
    }
  };

  window.fetch = patched;
  installed = {
    dispose: () => {
      if (window.fetch === patched) window.fetch = original;
      installed = null;
    },
  };

  void migrateLegacyIntegrations();
  return installed;
}

/**
 * v0.2.0 stored the Sync card in `dayPlanner.integrations.v1`. Fold any saved
 * values into the settings record so upgrades keep working with one source.
 */
async function migrateLegacyIntegrations(): Promise<void> {
  const legacy = await readKey<Record<string, unknown> | null>(LEGACY_INTEGRATIONS_KEY, null);
  if (!legacy || typeof legacy !== "object") return;
  const fast = (legacy as { fastnotesync?: Record<string, unknown> }).fastnotesync;
  if (!fast || typeof fast !== "object") {
    await writeKey(LEGACY_INTEGRATIONS_KEY, null);
    return;
  }
  const current = await getSettings();
  const baseUrl = typeof fast.baseUrl === "string" ? fast.baseUrl.trim() : "";
  const vault = typeof fast.vault === "string" ? fast.vault.trim() : "";
  const dir = typeof fast.dailyNoteDir === "string" ? fast.dailyNoteDir.trim() : "";
  const token = typeof fast.token === "string" ? fast.token.trim() : "";
  const patch: Partial<Settings> = {};
  if (baseUrl && !current.fnsBaseUrl) patch.fnsBaseUrl = baseUrl;
  if (vault && (!current.fnsVault || current.fnsVault === "")) patch.fnsVault = vault;
  if (dir && dir !== dirFromNotePath(current.fnsNotePath)) patch.fnsNotePath = `${dir}/{{YYYY-MM-DD}}.md`;
  if (token && !current.fnsToken) patch.fnsToken = token;
  if (fast.enabled === true && (baseUrl || current.fnsBaseUrl)) patch.mode = "fastnotesync";
  if (Object.keys(patch).length > 0) await saveSettings(patch);
  await writeKey(LEGACY_INTEGRATIONS_KEY, null);
}
