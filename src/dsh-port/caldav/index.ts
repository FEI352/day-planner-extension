/**
 * CalDAV facade: window cache + reverse reconcile, matching the Harness server.
 */
import {
  cleanMatchKey,
  eventStartHktDate,
  expandEventDatesInWindow,
  expandResources,
  hasExdateForHktDate,
  hktOccurrenceForEvent,
  injectExdateAndBumpMeta,
  matchDoneKeyToEventKey,
  parseVeventMeta,
  type CaldavEvent,
  type IcsResource,
} from "./ics";
import {
  discoverCalendars,
  candidateOrigins,
  describeCaldavError,
  caldavHttp,
  cleanCaldavUrl,
  deleteCalendarObject,
  fetchCaldavResources,
  putCalendarObject,
  testCaldavConnection,
  type CaldavConfig,
} from "./client";
export type { CaldavConfig, CaldavCalendar, CaldavDiscoveryResult } from "./client";
export type { CaldavEvent, CaldavWindow } from "./ics";
export type { CaldavTestResult } from "./client";
export {
  testCaldavConnection,
  cleanCaldavUrl,
  fetchCaldavResources,
  putCalendarObject,
  deleteCalendarObject,
  discoverCalendars,
  candidateOrigins,
  describeCaldavError,
  caldavHttp,
};

export interface CaldavWindowResult {
  ok: boolean;
  byDate: Record<string, CaldavEvent[]>;
  recurringKeys: Set<string>;
  calOneOffDates: string[];
  error?: string;
  cached?: boolean;
}

const WINDOW_TTL_MS = 90_000;
let cache: { signature: string; minDate: string; maxDate: string; at: number; result: CaldavWindowResult } | null = null;
let inflight: Promise<CaldavWindowResult> | null = null;

function signatureOf(config: CaldavConfig): string {
  return `${cleanCaldavUrl(config.url)}|${config.username}|${config.calendarName}|${config.password.length}`;
}

export function shiftIsoDate(date: string, deltaDays: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const base = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, "0")}-${String(base.getUTCDate()).padStart(2, "0")}`;
}

export async function getCaldavWindow(
  config: CaldavConfig,
  minDate: string,
  maxDate: string,
  forceRefresh = false,
): Promise<CaldavWindowResult> {
  if (!config.enabled) {
    return { ok: true, byDate: {}, recurringKeys: new Set(), calOneOffDates: [], cached: false };
  }
  const signature = signatureOf(config);
  if (
    !forceRefresh &&
    cache &&
    cache.signature === signature &&
    Date.now() - cache.at < WINDOW_TTL_MS &&
    minDate >= cache.minDate &&
    maxDate <= cache.maxDate
  ) {
    return { ...cache.result, cached: true };
  }
  if (!forceRefresh && inflight) {
    try {
      return await inflight;
    } catch {
      /* fall through to a fresh fetch */
    }
  }
  const run = (async (): Promise<CaldavWindowResult> => {
    try {
      const { resources } = await fetchCaldavResources(config);
      const expanded = expandResources(resources, minDate, maxDate);
      const recurringKeys = new Set<string>();
      for (const summary of expanded.recurringSummaries) {
        const key = cleanMatchKey(summary);
        if (key) recurringKeys.add(key);
      }
      const result: CaldavWindowResult = {
        ok: true,
        byDate: expanded.byDate,
        recurringKeys,
        calOneOffDates: expanded.oneOffDates,
        cached: false,
      };
      cache = { signature, minDate, maxDate, at: Date.now(), result };
      return result;
    } catch (error) {
      return {
        ok: false,
        byDate: cache?.result.byDate ?? {},
        recurringKeys: cache?.result.recurringKeys ?? new Set(),
        calOneOffDates: cache?.result.calOneOffDates ?? [],
        error: String((error as Error)?.message || error),
      };
    }
  })();
  inflight = run;
  try {
    return await run;
  } finally {
    if (inflight === run) inflight = null;
  }
}

export interface ReconcileResult {
  ok: boolean;
  count: number;
  muted: Array<{ date: string; uid: string; summary: string; exdate?: string }>;
  deleted: Array<{ date: string; uid: string; summary: string }>;
  alreadyExcludedCount?: number;
  error?: string;
  skipped?: boolean;
  reason?: string;
}

/**
 * Reverse reconcile: a task marked `[x]`/`[-]` mutes one occurrence of a
 * recurring event (EXDATE) or deletes a one-off event. Mirrors the server.
 */
export async function reconcileCaldav(
  config: CaldavConfig,
  input: { date: string; doneKeys: string[]; crossDayByDate?: Record<string, string[]> },
): Promise<ReconcileResult> {
  if (!config.enabled || !config.reverseReconcile) {
    return { ok: true, count: 0, muted: [], deleted: [], skipped: true, reason: "disabled" };
  }
  if (!config.password) {
    return { ok: false, count: 0, muted: [], deleted: [], error: "CalDAV 密码未配置" };
  }
  let resources: IcsResource[];
  try {
    resources = (await fetchCaldavResources(config)).resources;
  } catch (error) {
    return { ok: false, count: 0, muted: [], deleted: [], error: String((error as Error)?.message || error) };
  }

  const dateMap = new Map<string, string[]>();
  const main = [...new Set(input.doneKeys.map(cleanMatchKey).filter((k) => k.length >= 2))];
  if (main.length > 0) dateMap.set(input.date, main);
  for (const [date, keys] of Object.entries(input.crossDayByDate ?? {})) {
    const normalized = [...new Set((keys ?? []).map(cleanMatchKey).filter((k) => k.length >= 2))];
    if (normalized.length === 0) continue;
    dateMap.set(date, [...new Set([...(dateMap.get(date) ?? []), ...normalized])]);
  }

  const muted: ReconcileResult["muted"] = [];
  const deleted: ReconcileResult["deleted"] = [];
  let alreadyExcludedCount = 0;

  for (const resource of resources) {
    const meta = parseVeventMeta(resource.ics);
    if (!meta || !meta.summary) continue;
    const eventKey = cleanMatchKey(meta.summary);
    if (!eventKey) continue;

    for (const [targetDate, keys] of dateMap.entries()) {
      if (!keys.some((doneKey) => matchDoneKeyToEventKey(doneKey, eventKey))) continue;

      if (!meta.hasRrule) {
        if (eventStartHktDate(meta) !== targetDate) continue;
        if (await deleteCalendarObject(resource.url, config)) {
          deleted.push({ date: targetDate, uid: meta.uid, summary: meta.summary });
        }
        break;
      }

      const occurrences = expandEventDatesInWindow(meta, targetDate, targetDate);
      if (!occurrences.includes(targetDate)) continue;
      const occurrence = hktOccurrenceForEvent(meta, targetDate);
      if (hasExdateForHktDate(meta, targetDate, occurrence.matchStamp)) {
        alreadyExcludedCount += 1;
        continue;
      }
      const updated = injectExdateAndBumpMeta(resource.ics, occurrence.exdateLine);
      if (await putCalendarObject(resource.url, updated, config)) {
        resource.ics = updated;
        meta.exdates.push({ params: "", rawVal: occurrence.matchStamp || targetDate.replace(/-/g, "") });
        muted.push({ date: targetDate, uid: meta.uid, summary: meta.summary, exdate: occurrence.exdateLine });
      }
    }
  }

  cache = null;
  return { ok: true, count: muted.length + deleted.length, muted, deleted, alreadyExcludedCount };
}

/** Number of events the report places on one day (used by the connection test). */
export function countEventsForDate(resources: IcsResource[], date: string): number {
  const expanded = expandResources(resources, date, date);
  return expanded.byDate[date]?.length ?? 0;
}
