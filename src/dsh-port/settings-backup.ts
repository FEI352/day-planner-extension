/**
 * Settings snapshot: keeps a copy of the non-secret configuration inside the
 * user's own FastNoteSync vault, so moving to a new profile / machine / build
 * only requires the server URL + token, never retyping everything else.
 *
 * Security: the access token and the CalDAV password stay OUT of the snapshot
 * unless the user explicitly opts in, in which case they are written to the
 * vault in plain text (the UI says so in one sentence).
 */
import type { Settings } from "../shared/types";
import type { FnsConfig } from "./fns-client";
import { readFastNote, writeFastNote } from "./fns-client";

export const SNAPSHOT_SCHEMA = 1;
export const DEFAULT_SNAPSHOT_PATH = "notes/.day-planner/settings.json";

export interface SettingsSnapshot {
  schemaVersion: number;
  savedAt: string;
  tokenIncluded: boolean;
  settings: Partial<Settings>;
  prefs: Record<string, unknown>;
  hiddenSites: string[];
  notes?: Record<string, string>;
}

const SECRET_FIELDS: Array<keyof Settings> = ["fnsToken", "caldavPassword", "apiToken"];

export function redactSettings(settings: Settings, includeSecrets: boolean): Partial<Settings> {
  const copy: Partial<Settings> = { ...settings };
  if (!includeSecrets) {
    for (const field of SECRET_FIELDS) delete copy[field];
  }
  return copy;
}

export interface BuildSnapshotInput {
  settings: Settings;
  prefs: Record<string, unknown>;
  notes?: Record<string, string>;
  includeSecrets: boolean;
  savedAt?: string;
}

export function buildSnapshot(input: BuildSnapshotInput): SettingsSnapshot {
  const savedAt = input.savedAt ?? new Date().toISOString();
  return {
    schemaVersion: SNAPSHOT_SCHEMA,
    savedAt,
    tokenIncluded: input.includeSecrets,
    settings: redactSettings(input.settings, input.includeSecrets),
    prefs: { ...input.prefs },
    hiddenSites: [...input.settings.ball.hiddenSites],
    ...(input.notes ? { notes: input.notes } : {}),
  };
}

/** Merge a snapshot over the current settings without dropping unknown keys. */
export function mergeSnapshot(current: Settings, snapshot: SettingsSnapshot): Settings {
  const restored: Settings = {
    ...current,
    ...snapshot.settings,
    ball: {
      ...current.ball,
      ...(snapshot.settings.ball ?? {}),
      hiddenSites: snapshot.hiddenSites ?? snapshot.settings.ball?.hiddenSites ?? current.ball.hiddenSites,
    },
  };
  if (!snapshot.tokenIncluded) {
    restored.fnsToken = current.fnsToken;
    restored.caldavPassword = current.caldavPassword;
    restored.apiToken = current.apiToken;
  }
  return restored;
}

export type ConflictVerdict = "local-newer" | "snapshot-newer" | "equal";

/** Compare the local settings modification time with the snapshot's savedAt. */
export function compareSnapshots(localSavedAtMs: number, snapshot: SettingsSnapshot): ConflictVerdict {
  const snapshotMs = Date.parse(snapshot.savedAt);
  if (!Number.isFinite(snapshotMs)) return "snapshot-newer";
  if (localSavedAtMs > snapshotMs) return "local-newer";
  if (localSavedAtMs < snapshotMs) return "snapshot-newer";
  return "equal";
}

export interface BackupScheduler {
  queue: (snapshot: SettingsSnapshot) => void;
  flush: () => Promise<void>;
  cancel: () => void;
  pending: () => boolean;
}

/**
 * Coalesce rapid setting changes into one write. `write` returns true on
 * success; failures are reported but never throw into the settings path.
 */
export function createBackupScheduler(
  write: (snapshot: SettingsSnapshot) => Promise<boolean>,
  delayMs = 2_000,
  onResult?: (ok: boolean, error?: string) => void,
  timer: { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout } = { setTimeout, clearTimeout },
): BackupScheduler {
  let handle: ReturnType<typeof setTimeout> | null = null;
  let latest: SettingsSnapshot | null = null;
  let lastWritten = "";

  const run = async (snapshot: SettingsSnapshot): Promise<void> => {
    const serialized = JSON.stringify({ ...snapshot, savedAt: "" });
    if (serialized === lastWritten) {
      onResult?.(true);
      return;
    }
    try {
      const ok = await write(snapshot);
      if (ok) lastWritten = serialized;
      onResult?.(ok, ok ? undefined : "写入失败");
    } catch (error) {
      onResult?.(false, String((error as Error)?.message ?? error));
    }
  };

  return {
    queue(snapshot: SettingsSnapshot) {
      latest = snapshot;
      if (handle) timer.clearTimeout(handle);
      handle = timer.setTimeout(() => {
        handle = null;
        const pending = latest;
        latest = null;
        if (pending) void run(pending);
      }, delayMs);
    },
    async flush() {
      if (handle) {
        timer.clearTimeout(handle);
        handle = null;
      }
      const pending = latest;
      latest = null;
      if (pending) await run(pending);
    },
    cancel() {
      if (handle) timer.clearTimeout(handle);
      handle = null;
      latest = null;
    },
    pending() {
      return handle !== null;
    },
  };
}

export interface SnapshotIoConfig {
  baseUrl: string;
  fallbackUrl?: string;
  vault: string;
  token: string;
}

export function snapshotFnsConfig(config: SnapshotIoConfig, dirPath: string): FnsConfig {
  const slash = dirPath.lastIndexOf("/");
  return {
    baseUrl: config.baseUrl,
    fallbackUrl: config.fallbackUrl ?? "",
    vault: config.vault,
    dir: slash > 0 ? dirPath.slice(0, slash) : "notes",
    token: config.token,
  };
}

export interface ReadSnapshotResult {
  snapshot: SettingsSnapshot | null;
  error?: string;
}

export async function readSnapshot(config: SnapshotIoConfig, path: string): Promise<ReadSnapshotResult> {
  try {
    const result = await readFastNote(snapshotFnsConfig(config, path), path);
    if (result.content === null || !result.content.trim()) return { snapshot: null };
    const parsed = JSON.parse(result.content) as SettingsSnapshot;
    if (!parsed || typeof parsed !== "object" || !parsed.schemaVersion) {
      return { snapshot: null, error: "快照格式无法识别" };
    }
    return { snapshot: parsed };
  } catch (error) {
    return { snapshot: null, error: String((error as Error)?.message ?? error) };
  }
}

export async function writeSnapshot(
  config: SnapshotIoConfig,
  path: string,
  snapshot: SettingsSnapshot,
): Promise<boolean> {
  const content = `${JSON.stringify(snapshot, null, 2)}\n`;
  await writeFastNote(snapshotFnsConfig(config, path), path, content);
  return true;
}
