import { buildStarterPlan } from "./markdown";
import type { BallState, NoteDocument, Settings } from "./types";

/**
 * chrome.storage.local wrapper.
 *
 * Every accessor degrades to an in-memory map when the chrome API is missing,
 * which keeps unit tests and local previews working without a browser.
 */

export const SETTINGS_KEY = "dayPlanner.settings.v1";
export const BALL_KEY = "dayPlanner.ball.v1";
export const PENDING_VIEW_KEY = "dayPlanner.pendingView";
export const NOTE_PREFIX = "dayPlanner.note.";

export const DEFAULT_SETTINGS: Settings = {
  mode: "local",
  language: "zh",
  theme: "dark",
  apiBaseUrl: "",
  apiToken: "",
  fnsBaseUrl: "",
  fnsFallbackUrl: "",
  fnsToken: "",
  fnsVault: "",
  fnsNotePath: "notes/dailynotes/{{YYYY-MM-DD}}.md",
  ball: {
    enabled: true,
    side: "right",
    size: 52,
    opacity: 0.92,
    hoverMenu: true,
    hideWhenPanelOpen: true,
    panelMode: "sidepanel",
    hiddenSites: [],
  },
  caldavEnabled: false,
  caldavEmail: "",
  caldavServerBase: "",
  caldavCollectionUrl: "",
  caldavUrl: "",
  caldavUsername: "",
  caldavPassword: "",
  caldavCalendarName: "",
  caldavReverseReconcile: true,
  caldavReconcileAllTodos: true,
  backupEnabled: true,
  backupPath: "notes/.day-planner/settings.json",
  backupIncludeToken: false,
  hideDone: false,
  autoRefreshSeconds: 60,
};

const memory = new Map<string, unknown>();

function area(): chrome.storage.StorageArea | null {
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      return chrome.storage.local;
    }
  } catch {
    /* extension APIs unavailable (tests, plain pages) */
  }
  return null;
}

async function readRaw<T>(key: string, fallback: T): Promise<T> {
  const store = area();
  if (!store) return (memory.has(key) ? (memory.get(key) as T) : fallback) ?? fallback;
  try {
    const result = await store.get(key);
    const value = result?.[key];
    return (value as T) ?? fallback;
  } catch {
    return fallback;
  }
}

async function writeRaw<T>(key: string, value: T): Promise<void> {
  const store = area();
  if (!store) {
    memory.set(key, value);
    return;
  }
  try {
    await store.set({ [key]: value });
  } catch {
    memory.set(key, value);
  }
}

async function removeRaw(key: string): Promise<void> {
  const store = area();
  memory.delete(key);
  if (!store) return;
  try {
    await store.remove(key);
  } catch {
    /* ignore */
  }
}

async function allKeys(): Promise<string[]> {
  const store = area();
  if (!store) return [...memory.keys()];
  try {
    const everything = await store.get(null);
    return Object.keys(everything ?? {});
  } catch {
    return [...memory.keys()];
  }
}

function mergeSettings(raw: Partial<Settings> | null | undefined): Settings {
  const merged: Settings = { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
  merged.ball = { ...DEFAULT_SETTINGS.ball, ...(raw?.ball ?? {}) };
  merged.ball.hiddenSites = Array.isArray(merged.ball.hiddenSites)
    ? merged.ball.hiddenSites.filter((site): site is string => typeof site === "string")
    : [];
  merged.ball.size = clampNumber(merged.ball.size, 40, 72, DEFAULT_SETTINGS.ball.size);
  merged.ball.opacity = clampNumber(merged.ball.opacity, 0.3, 1, DEFAULT_SETTINGS.ball.opacity);
  merged.ball.side = merged.ball.side === "left" ? "left" : "right";
  merged.ball.panelMode = merged.ball.panelMode === "drawer" ? "drawer" : "sidepanel";
  merged.autoRefreshSeconds = clampNumber(merged.autoRefreshSeconds, 0, 3600, 60);
  if (merged.mode !== "day-planner-api" && merged.mode !== "fastnotesync") merged.mode = "local";
  if (merged.theme !== "light" && merged.theme !== "paper") merged.theme = "dark";
  if (merged.language !== "en") merged.language = "zh";
  return merged;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

const SETTINGS_INIT_KEY = "dayPlanner.settings.initialised";
const SETTINGS_SAVED_AT_KEY = "dayPlanner.settings.savedAt";

/**
 * Read-time defaults only: an existing object is never rewritten, and the
 * "initialised" flag means a first render can never overwrite user data with
 * DEFAULT_SETTINGS.
 */
export async function getSettings(): Promise<Settings> {
  const raw = await readRaw<Partial<Settings> | null>(SETTINGS_KEY, null);
  if (raw === null) {
    await writeRaw(SETTINGS_INIT_KEY, true);
    return mergeSettings(null);
  }
  return mergeSettings(raw);
}

export async function isStorageInitialised(): Promise<boolean> {
  return (await readRaw<boolean>(SETTINGS_INIT_KEY, false)) === true;
}

export async function getSettingsSavedAt(): Promise<number> {
  return (await readRaw<number>(SETTINGS_SAVED_AT_KEY, 0)) ?? 0;
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const next = mergeSettings({ ...current, ...patch, ball: { ...current.ball, ...(patch.ball ?? {}) } });
  await writeRaw(SETTINGS_KEY, next);
  await writeRaw(SETTINGS_SAVED_AT_KEY, Date.now());
  return next;
}

export async function getBallState(): Promise<BallState> {
  const settings = await getSettings();
  const raw = await readRaw<Partial<BallState> | null>(BALL_KEY, null);
  return {
    side: raw?.side === "left" || raw?.side === "right" ? raw.side : settings.ball.side,
    topRatio:
      typeof raw?.topRatio === "number" && Number.isFinite(raw.topRatio)
        ? Math.min(Math.max(raw.topRatio, 0), 1)
        : 0.42,
  };
}

export async function saveBallState(state: BallState): Promise<void> {
  await writeRaw(BALL_KEY, {
    side: state.side,
    topRatio: Math.min(Math.max(state.topRatio, 0), 1),
  });
}

/** Host of `www.example.com` matches both `www.example.com` and `example.com`. */
export function isSiteHidden(hiddenSites: string[], hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  return hiddenSites.some((entry) => {
    const needle = entry.toLowerCase().replace(/^www\./, "").trim();
    if (!needle) return false;
    return host === needle || host.endsWith(`.${needle}`);
  });
}

export async function addHiddenSite(hostname: string): Promise<Settings> {
  const settings = await getSettings();
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (!host || settings.ball.hiddenSites.includes(host)) return settings;
  return saveSettings({ ball: { ...settings.ball, hiddenSites: [...settings.ball.hiddenSites, host] } });
}

export async function removeHiddenSite(hostname: string): Promise<Settings> {
  const settings = await getSettings();
  return saveSettings({
    ball: {
      ...settings.ball,
      hiddenSites: settings.ball.hiddenSites.filter((site) => site !== hostname),
    },
  });
}

/** Hand-off key used by the floating ball to preselect a panel tab. */
export async function setPendingView(view: string): Promise<void> {
  await writeRaw(PENDING_VIEW_KEY, view);
}

export async function takePendingView(): Promise<string | null> {
  const value = await readRaw<string | null>(PENDING_VIEW_KEY, null);
  if (value === null) return null;
  await removeRaw(PENDING_VIEW_KEY);
  return typeof value === "string" && value.length > 0 ? value : null;
}

function noteKey(date: string): string {
  return `${NOTE_PREFIX}${date}`;
}

export function isValidDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

export async function getLocalNote(date: string): Promise<NoteDocument> {
  const stored = await peekLocalNote(date);
  if (stored !== null && stored.length > 0) {
    return { date, content: stored, source: "local", updatedAt: 0 };
  }
  const seeded = buildStarterPlan(date);
  await writeRaw(noteKey(date), seeded);
  return { date, content: seeded, source: "local", updatedAt: Date.now() };
}

/** Read without seeding the sample plan (used by the options editor). */
export async function peekLocalNote(date: string): Promise<string | null> {
  const stored = await readRaw<string | null>(noteKey(date), null);
  return typeof stored === "string" ? stored : null;
}

export async function saveLocalNote(date: string, content: string): Promise<NoteDocument> {
  if (!isValidDate(date)) throw new Error("Invalid date");
  await writeRaw(noteKey(date), content);
  return { date, content, source: "local", updatedAt: Date.now() };
}

export async function deleteLocalNote(date: string): Promise<void> {
  await removeRaw(noteKey(date));
}

export async function listLocalNoteDates(): Promise<string[]> {
  const keys = await allKeys();
  return keys
    .filter((key) => key.startsWith(NOTE_PREFIX))
    .map((key) => key.slice(NOTE_PREFIX.length))
    .filter(isValidDate)
    .sort()
    .reverse();
}

export async function exportLocalNotes(): Promise<string> {
  const dates = await listLocalNoteDates();
  const notes: Record<string, string> = {};
  for (const date of dates) {
    notes[date] = await readRaw<string>(noteKey(date), "");
  }
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), notes }, null, 2);
}

export async function importLocalNotes(payload: string): Promise<number> {
  const parsed = JSON.parse(payload) as unknown;
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid backup file");
  const notes = (parsed as { notes?: unknown }).notes;
  if (!notes || typeof notes !== "object") throw new Error("Missing notes object");
  let imported = 0;
  for (const [date, content] of Object.entries(notes as Record<string, unknown>)) {
    if (!isValidDate(date) || typeof content !== "string") continue;
    await saveLocalNote(date, content);
    imported += 1;
  }
  return imported;
}

export interface SettingsBundle {
  version: 1;
  exportedAt: string;
  settings: Settings;
  prefs: Record<string, unknown>;
  notes: Record<string, string>;
  ballState: BallState | null;
}

export async function exportSettingsBundle(options: { includeSecrets?: boolean } = {}): Promise<string> {
  const settings = await getSettings();
  const exportedSettings: Settings = { ...settings };
  if (!options.includeSecrets) {
    exportedSettings.fnsToken = "";
    exportedSettings.caldavPassword = "";
    exportedSettings.apiToken = "";
  }
  const prefs = await readRaw<Record<string, unknown>>("dayPlanner.prefs.v1", {});
  const dates = await listLocalNoteDates();
  const notes: Record<string, string> = {};
  for (const date of dates) notes[date] = (await readRaw<string>(noteKey(date), "")) ?? "";
  const bundle: SettingsBundle = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: exportedSettings,
    prefs,
    notes,
    ballState: await readRaw<BallState | null>(BALL_KEY, null),
  };
  return JSON.stringify(bundle, null, 2);
}

export interface ImportPreview {
  version: number;
  settingsKeys: string[];
  notes: number;
  hasPrefs: boolean;
  hasBallState: boolean;
}

/** Validate a bundle and list what an import would change (no writes). */
export function previewImportBundle(payload: string): ImportPreview {
  const parsed = JSON.parse(payload) as Partial<SettingsBundle>;
  if (!parsed || typeof parsed !== "object") throw new Error("配置文件无法解析");
  if (parsed.version !== 1) throw new Error(`不支持的配置版本：${String(parsed.version ?? "未知")}`);
  const incoming = (parsed.settings ?? {}) as Record<string, unknown>;
  return {
    version: 1,
    settingsKeys: Object.keys(incoming).filter((key) => incoming[key] !== undefined),
    notes: Object.keys(parsed.notes ?? {}).filter(isValidDate).length,
    hasPrefs: Boolean(parsed.prefs && Object.keys(parsed.prefs).length > 0),
    hasBallState: Boolean(parsed.ballState),
  };
}

/** Merge a bundle: only keys present in the file are applied, everything else stays. */
export async function importSettingsBundle(payload: string): Promise<{ notes: number; settings: boolean }> {
  const parsed = JSON.parse(payload) as Partial<SettingsBundle>;
  if (!parsed || typeof parsed !== "object") throw new Error("配置文件无法解析");
  if (parsed.version !== 1) throw new Error(`不支持的配置版本：${String(parsed.version ?? "未知")}`);
  let settingsApplied = false;
  if (parsed.settings && typeof parsed.settings === "object") {
    await saveSettings(parsed.settings);
    settingsApplied = true;
  }
  if (parsed.prefs && typeof parsed.prefs === "object") {
    const existing = await readRaw<Record<string, unknown>>("dayPlanner.prefs.v1", {});
    await writeRaw("dayPlanner.prefs.v1", { ...existing, ...parsed.prefs });
  }
  if (parsed.ballState && typeof parsed.ballState === "object") {
    await saveBallState(parsed.ballState);
  }
  let imported = 0;
  for (const [date, content] of Object.entries(parsed.notes ?? {})) {
    if (!isValidDate(date) || typeof content !== "string") continue;
    await saveLocalNote(date, content);
    imported += 1;
  }
  return { notes: imported, settings: settingsApplied };
}
