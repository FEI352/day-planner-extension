/**
 * RFC 5545 subset used by the Day Planner CalDAV integration.
 *
 * Ported line-for-line from the Harness plugin (`integrations.mjs`) so an event
 * lands on the same day, at the same HH:mm, with the same recurring flag and the
 * same EXDATE line as the server produces. Everything is pure and synchronous;
 * only `client.ts` talks HTTP.
 */

export interface IcsExdate {
  params: string;
  rawVal: string;
}

export interface VeventMeta {
  uid: string;
  summary: string;
  dtDate: string;
  dtTime: string;
  tzid: string;
  isUtc: boolean;
  hasRrule: boolean;
  rrule: string;
  exdates: IcsExdate[];
  recurrenceId: string;
}

export interface CaldavEvent {
  uid: string;
  summary: string;
  hhmm: string;
  durationMins: number;
  isRecurring: boolean;
  isAllDay: boolean;
  normKey?: string;
  startMins?: number;
}

export interface CaldavWindow {
  byDate: Record<string, CaldavEvent[]>;
  recurringSummaries: string[];
  oneOffDates: string[];
}

export const WEEKDAY_MAP: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const DAY_MS = 86_400_000;

export function unfoldIcs(raw: string): string {
  return String(raw || "").replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
}

export function unescapeIcsText(value: string): string {
  return String(value || "")
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

/** Parse the first VEVENT of an ICS payload. */
export function parseVeventMeta(rawIcs: string): VeventMeta | null {
  const unfolded = unfoldIcs(rawIcs);
  const vevM = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/i.exec(unfolded);
  if (!vevM) return null;
  const body = vevM[1];
  const uidM = /^UID:([^\r\n]+)$/im.exec(body);
  const sumM = /^SUMMARY(?:;(?:[^":\r\n]|"[^"]*")*)?:([^\r\n]+)$/im.exec(body);
  const dtM = /^DTSTART(?:;((?:[^":\r\n]|"[^"]*")*))?:(\d{8})(?:T(\d{6})(Z)?)?\r?$/im.exec(body);
  const rrM = /^RRULE:([^\r\n]+)$/im.exec(body);
  const recM = /^RECURRENCE-ID(?:;((?:[^":\r\n]|"[^"]*")*))?:(\d{8})(?:T(\d{6}))?/im.exec(body);
  if (!dtM) return null;
  const params = dtM[1] || "";
  const tzidM = /TZID=(?:"([^"]+)"|([^;]+))/i.exec(params);
  const tzid = tzidM ? (tzidM[1] || tzidM[2] || "").trim() : "";
  const exdates: IcsExdate[] = [];
  const exRe = /^EXDATE(?:;((?:[^":\r\n]|"[^"]*")*))?:([^\r\n]+)$/gim;
  let em = exRe.exec(body);
  while (em !== null) {
    exdates.push({ params: em[1] || "", rawVal: em[2].trim() });
    em = exRe.exec(body);
  }
  return {
    uid: uidM ? uidM[1].trim() : "",
    summary: sumM ? unescapeIcsText(sumM[1].trim()) : "",
    dtDate: dtM[2],
    dtTime: dtM[3] || "",
    tzid,
    isUtc: dtM[4] === "Z",
    hasRrule: Boolean(rrM),
    rrule: rrM ? rrM[1].trim() : "",
    exdates,
    recurrenceId: recM ? `${recM[2]}${recM[3] ? `T${recM[3]}` : ""}` : "",
  };
}

export function parseDurationMins(rawIcs: string, meta: VeventMeta): number {
  const unfolded = unfoldIcs(rawIcs);
  const vevM = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/i.exec(unfolded);
  if (!vevM) return 30;
  const body = vevM[1];
  const deM = /^DTEND(?:;(?:[^":\r\n]|"[^"]*")*)?:(\d{8})(?:T(\d{6})(Z)?)?\r?$/im.exec(body);
  if (deM && deM[2] && meta.dtTime) {
    const toMin = (ds: string, ts: string): number => {
      const base = Date.UTC(Number(ds.slice(0, 4)), Number(ds.slice(4, 6)) - 1, Number(ds.slice(6, 8)));
      return base / 60_000 + Number(ts.slice(0, 2)) * 60 + Number(ts.slice(2, 4));
    };
    const diff = Math.round(toMin(deM[1], deM[2]) - toMin(meta.dtDate, meta.dtTime));
    if (diff > 0 && diff <= 1440) return diff;
  }
  const durM = /^DURATION:PT(?:(\d+)H)?(?:(\d+)M)?/im.exec(body);
  if (durM) {
    const mins = Number(durM[1] || 0) * 60 + Number(durM[2] || 0);
    if (mins > 0) return mins;
  }
  return 30;
}

/** DTSTART converted to the Asia/Singapore calendar date (UTC+8). */
export function eventStartHktDate(meta: VeventMeta): string {
  const y = Number(meta.dtDate.slice(0, 4));
  const m = Number(meta.dtDate.slice(4, 6));
  const d = Number(meta.dtDate.slice(6, 8));
  if (meta.isUtc && meta.dtTime) {
    const hh = Number(meta.dtTime.slice(0, 2));
    const mm = Number(meta.dtTime.slice(2, 4));
    const ss = Number(meta.dtTime.slice(4, 6));
    const hkt = new Date(Date.UTC(y, m - 1, d, hh, mm, ss) + 8 * 3600_000);
    return `${hkt.getUTCFullYear()}-${String(hkt.getUTCMonth() + 1).padStart(2, "0")}-${String(hkt.getUTCDate()).padStart(2, "0")}`;
  }
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseIsoDayUtc(value: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fmtDayUtc(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function parseRruleParams(rruleStr: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(rruleStr || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim().toUpperCase()] = part.slice(idx + 1).trim();
  }
  return out;
}

function parseUntilHktDate(untilStr: string): string {
  if (!untilStr) return "";
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(untilStr.trim());
  if (!m) return "";
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (m[7] === "Z" && m[4]) {
    const hkt = new Date(Date.UTC(y, mo - 1, d, Number(m[4]), Number(m[5]), Number(m[6])) + 8 * 3600_000);
    return fmtDayUtc(Date.UTC(hkt.getUTCFullYear(), hkt.getUTCMonth(), hkt.getUTCDate()));
  }
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** Every occurrence date (YYYY-MM-DD, HKT) of one event inside the window. */
export function expandEventDatesInWindow(meta: VeventMeta, minDate: string, maxDate: string): string[] {
  const startDate = eventStartHktDate(meta);
  const startMs = parseIsoDayUtc(startDate);
  const winStartMs = parseIsoDayUtc(minDate);
  const winEndMs = parseIsoDayUtc(maxDate);
  if (!Number.isFinite(startMs) || !Number.isFinite(winStartMs) || !Number.isFinite(winEndMs)) return [];
  if (startMs > winEndMs) return [];

  if (!meta.hasRrule) {
    return startMs >= winStartMs && startMs <= winEndMs ? [startDate] : [];
  }

  const rp = parseRruleParams(meta.rrule);
  const freq = rp.FREQ || "";
  const interval = Math.max(1, Number.parseInt(rp.INTERVAL || "1", 10) || 1);
  const count = rp.COUNT ? Math.max(1, Number.parseInt(rp.COUNT, 10) || 0) : 0;
  const untilDate = parseUntilHktDate(rp.UNTIL || "");
  const effEndMs = untilDate ? Math.min(winEndMs, parseIsoDayUtc(untilDate)) : winEndMs;
  if (effEndMs < startMs || effEndMs < winStartMs) return [];

  const results: string[] = [];

  if (freq === "DAILY") {
    const stepDays = interval;
    const stepMs = stepDays * DAY_MS;
    if (count > 0) {
      const lastOccMs = startMs + (count - 1) * stepMs;
      const capMs = Math.min(effEndMs, lastOccMs);
      let cur = startMs;
      if (cur < winStartMs) cur += Math.ceil((winStartMs - cur) / stepMs) * stepMs;
      for (; cur <= capMs; cur += stepMs) results.push(fmtDayUtc(cur));
    } else {
      let cur = startMs;
      if (cur < winStartMs) cur += Math.ceil((winStartMs - cur) / stepMs) * stepMs;
      for (; cur <= effEndMs; cur += stepMs) results.push(fmtDayUtc(cur));
    }
  } else if (freq === "WEEKLY") {
    const startDow = new Date(startMs).getUTCDay();
    const byDays = rp.BYDAY
      ? rp.BYDAY.split(",")
          .map((x) => WEEKDAY_MAP[x.trim().slice(-2).toUpperCase()])
          .filter((n) => n !== undefined)
      : [startDow];
    const bySet = new Set(byDays.length ? byDays : [startDow]);
    const week0Sun = startMs - startDow * DAY_MS;
    let totalEmitted = 0;
    const scanStart = count > 0 ? startMs : Math.max(startMs, winStartMs);
    for (let cur = scanStart; cur <= effEndMs; cur += DAY_MS) {
      const dow = new Date(cur).getUTCDay();
      if (!bySet.has(dow)) continue;
      const weeksDiff = Math.floor((cur - week0Sun) / (7 * DAY_MS));
      if (weeksDiff < 0 || weeksDiff % interval !== 0) continue;
      totalEmitted += 1;
      if (count > 0 && totalEmitted > count) break;
      if (cur >= winStartMs) results.push(fmtDayUtc(cur));
    }
  } else if (freq === "MONTHLY") {
    const startD = new Date(startMs);
    const byMonthDays = rp.BYMONTHDAY
      ? rp.BYMONTHDAY.split(",").map((x) => Number.parseInt(x, 10)).filter((n) => n >= 1 && n <= 31)
      : [startD.getUTCDate()];
    let y = startD.getUTCFullYear();
    let mo = startD.getUTCMonth();
    let totalEmitted = 0;
    for (let guard = 0; guard < 2400; guard += 1) {
      const daysInMo = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
      for (const dom of byMonthDays) {
        if (dom > daysInMo) continue;
        const cur = Date.UTC(y, mo, dom);
        if (cur < startMs) continue;
        if (cur > effEndMs) return results;
        totalEmitted += 1;
        if (count > 0 && totalEmitted > count) return results;
        if (cur >= winStartMs) results.push(fmtDayUtc(cur));
      }
      mo += interval;
      y += Math.floor(mo / 12);
      mo %= 12;
      if (Date.UTC(y, mo, 1) > effEndMs) break;
    }
  } else if (freq === "YEARLY") {
    const startD = new Date(startMs);
    const sm = startD.getUTCMonth();
    const sd = startD.getUTCDate();
    let totalEmitted = 0;
    for (let y = startD.getUTCFullYear(); y <= new Date(effEndMs).getUTCFullYear(); y += interval) {
      const cur = Date.UTC(y, sm, sd);
      if (cur < startMs) continue;
      if (cur > effEndMs) break;
      totalEmitted += 1;
      if (count > 0 && totalEmitted > count) break;
      if (cur >= winStartMs) results.push(fmtDayUtc(cur));
    }
  }
  return results;
}

/** EXDATE values collapsed to HKT calendar dates. */
export function extractExdateHktDateSet(meta: VeventMeta): Set<string> {
  const set = new Set<string>();
  for (const ex of meta.exdates) {
    for (const part of ex.rawVal.split(",")) {
      const p = part.trim();
      if (!p) continue;
      if (p.endsWith("Z") && p.length >= 16) {
        const hkt = new Date(
          Date.UTC(
            Number(p.slice(0, 4)),
            Number(p.slice(4, 6)) - 1,
            Number(p.slice(6, 8)),
            Number(p.slice(9, 11)),
            Number(p.slice(11, 13)),
            Number(p.slice(13, 15)),
          ) + 8 * 3600_000,
        );
        set.add(fmtDayUtc(Date.UTC(hkt.getUTCFullYear(), hkt.getUTCMonth(), hkt.getUTCDate())));
      } else if (p.length >= 8) {
        set.add(`${p.slice(0, 4)}-${p.slice(4, 6)}-${p.slice(6, 8)}`);
      }
    }
  }
  return set;
}

/** The EXDATE line the server appends when muting one occurrence. */
export function hktOccurrenceForEvent(meta: VeventMeta, targetDateStr: string): { exdateLine: string; matchStamp?: string } {
  const [ty, tm, td] = targetDateStr.split("-").map(Number);
  if (!meta.dtTime) {
    return {
      exdateLine: `EXDATE;VALUE=DATE:${String(ty).padStart(4, "0")}${String(tm).padStart(2, "0")}${String(td).padStart(2, "0")}`,
    };
  }
  const hh = Number(meta.dtTime.slice(0, 2));
  const mm = Number(meta.dtTime.slice(2, 4));
  const ss = Number(meta.dtTime.slice(4, 6));
  if (meta.isUtc) {
    const hktMs = Date.UTC(ty, tm - 1, td, hh, mm, ss);
    const u = new Date(hktMs);
    const stamp =
      `${u.getUTCFullYear()}${String(u.getUTCMonth() + 1).padStart(2, "0")}${String(u.getUTCDate()).padStart(2, "0")}` +
      `T${String(u.getUTCHours()).padStart(2, "0")}${String(u.getUTCMinutes()).padStart(2, "0")}${String(u.getUTCSeconds()).padStart(2, "0")}Z`;
    return { exdateLine: `EXDATE:${stamp}`, matchStamp: stamp };
  }
  const stamp = `${String(ty).padStart(4, "0")}${String(tm).padStart(2, "0")}${String(td).padStart(2, "0")}T${meta.dtTime}`;
  if (meta.tzid) {
    const qTz = /[:;, ]/.test(meta.tzid) ? `"${meta.tzid}"` : meta.tzid;
    return { exdateLine: `EXDATE;TZID=${qTz}:${stamp}`, matchStamp: stamp };
  }
  return { exdateLine: `EXDATE:${stamp}`, matchStamp: stamp };
}

export function hasExdateForHktDate(meta: VeventMeta, targetDateStr: string, matchStamp?: string): boolean {
  const compactTarget = targetDateStr.replace(/-/g, "");
  for (const ex of meta.exdates) {
    for (const part of ex.rawVal.split(",")) {
      const p = part.trim();
      if (!p) continue;
      if (matchStamp && p === matchStamp) return true;
      if (p.endsWith("Z") && p.length >= 16) {
        const hkt = new Date(
          Date.UTC(
            Number(p.slice(0, 4)),
            Number(p.slice(4, 6)) - 1,
            Number(p.slice(6, 8)),
            Number(p.slice(9, 11)),
            Number(p.slice(11, 13)),
            Number(p.slice(13, 15)),
          ) + 8 * 3600_000,
        );
        const hktCompact = `${hkt.getUTCFullYear()}${String(hkt.getUTCMonth() + 1).padStart(2, "0")}${String(hkt.getUTCDate()).padStart(2, "0")}`;
        if (hktCompact === compactTarget) return true;
      } else if (p.startsWith(compactTarget)) {
        return true;
      }
    }
  }
  return false;
}

/** Append EXDATE + bump DTSTAMP/SEQUENCE exactly like the server. */
export function injectExdateAndBumpMeta(rawIcs: string, exdateLine: string): string {
  const eol = rawIcs.includes("\r\n") ? "\r\n" : "\n";
  const now = new Date();
  const dtstamp =
    `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}` +
    `T${String(now.getUTCHours()).padStart(2, "0")}${String(now.getUTCMinutes()).padStart(2, "0")}${String(now.getUTCSeconds()).padStart(2, "0")}Z`;
  let out = rawIcs;
  if (/^BEGIN:VALARM\r?$/im.test(out)) {
    out = out.replace(/^(BEGIN:VALARM\r?$)/im, `${exdateLine}${eol}$1`);
  } else {
    out = out.replace(/^(END:VEVENT\r?$)/im, `${exdateLine}${eol}$1`);
  }
  if (/^DTSTAMP:.*$/im.test(out)) {
    out = out.replace(/^DTSTAMP:.*$/im, `DTSTAMP:${dtstamp}`);
  } else {
    out = out.replace(/^(UID:.*$)/im, `$1${eol}DTSTAMP:${dtstamp}`);
  }
  if (/^SEQUENCE:\d+\r?$/im.test(out)) {
    const seqM = /^SEQUENCE:(\d+)\r?$/im.exec(out);
    const nextSeq = Number(seqM?.[1] || 0) + 1;
    out = out.replace(/^SEQUENCE:\d+(\r?)$/im, `SEQUENCE:${nextSeq}$1`);
  } else {
    out = out.replace(/^(DTSTAMP:.*$)/im, `$1${eol}SEQUENCE:1`);
  }
  return out;
}

export function cleanMatchKey(value: string): string {
  if (!value) return "";
  let text = String(value);
  text = text.replace(/<(?:sup|sub)[^>]*>[\s\S]*?<\/(?:sup|sub)>/gi, "");
  text = text.replace(/<\/?[a-zA-Z0-9]+[^>]*>/g, "");
  text = text.replace(/^\s*-\s*\[[^\]]*\]\s*/, "");
  text = text.replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*/, "");
  text = text.replace(/\b(?:DONE|TODO|DOING|CANCELLED)\b/g, "");
  text = text.replace(/^\d{4}\s+/, "");
  text = text.replace(/[（(][^）)]*\[\[[^\]]+\]\][^）)]*[）)]/g, "");
  text = text.replace(/!?\[\[[^\]]+\]\]/g, "");
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  text = text.replace(/[（(]上次[^）)]*[）)]/g, "");
  text = text.replace(/\^[a-zA-Z0-9_-]+/g, "");
  text = text.replace(/[\ufe00-\ufe0f]/g, "");
  text = text.replace(
    /[\u{10000}-\u{10ffff}\u2300-\u23ff\u2600-\u27bf\s()（）\-_—[\].,!?:：，。！·`~#*+^/]+/gu,
    "",
  );
  return text.toLowerCase();
}

export function matchDoneKeyToEventKey(doneKey: string, eventKey: string): boolean {
  if (!doneKey || !eventKey || doneKey.length < 2 || eventKey.length < 2) return false;
  if (doneKey === eventKey) return true;
  const mDone = /(\d+)$/.exec(doneKey);
  const mEvent = /(\d+)$/.exec(eventKey);
  if (mEvent && mEvent[1].length === 1 && (!mDone || mDone[1] !== mEvent[1])) return false;
  if (mDone && mDone[1].length === 1 && (!mEvent || mEvent[1] !== mDone[1])) return false;
  const minLen = Math.min(doneKey.length, eventKey.length);
  if (minLen >= 4 && (doneKey.includes(eventKey) || eventKey.includes(doneKey))) return true;
  return false;
}

export interface IcsResource {
  url: string;
  etag: string;
  ics: string;
}

/**
 * Expand every resource into per-day events inside [minDate, maxDate].
 * `RECURRENCE-ID` overrides (a moved single instance) suppress the master's
 * occurrence on that date instead of duplicating it.
 */
export function expandResources(resources: IcsResource[], minDate: string, maxDate: string): CaldavWindow {
  const byDate: Record<string, CaldavEvent[]> = {};
  const recurringSummaries: string[] = [];
  const overrides = new Map<string, Set<string>>();

  const metas = resources.map((resource) => ({
    resource,
    meta: parseVeventMeta(resource.ics),
    cancelled: /^STATUS:CANCELLED\r?$/im.test(unfoldIcs(resource.ics)),
  }));

  for (const entry of metas) {
    const meta = entry.meta;
    if (!meta || !meta.uid || !meta.recurrenceId) continue;
    if (!overrides.has(meta.uid)) overrides.set(meta.uid, new Set());
    overrides.get(meta.uid)?.add(meta.recurrenceId.slice(0, 8));
  }

  for (const entry of metas) {
    const { resource, meta, cancelled } = entry;
    if (cancelled || !meta || !meta.summary) continue;
    const isRec = meta.hasRrule && !meta.summary.includes("【循环例外】");
    if (isRec) recurringSummaries.push(meta.summary);
    const occDates = expandEventDatesInWindow(meta, minDate, maxDate);
    if (occDates.length === 0) continue;
    const exSet = extractExdateHktDateSet(meta);
    const overridden = meta.uid && !meta.recurrenceId ? overrides.get(meta.uid) : undefined;
    const isAllDay = !meta.dtTime;
    let hhmm = "09:00";
    if (!isAllDay) {
      let hh = Number(meta.dtTime.slice(0, 2));
      const mm = Number(meta.dtTime.slice(2, 4));
      if (meta.isUtc) hh = (hh + 8) % 24;
      hhmm = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
    const durationMins = parseDurationMins(resource.ics, meta);
    for (const day of occDates) {
      if (exSet.has(day)) continue;
      if (overridden && overridden.has(day.replace(/-/g, ""))) continue;
      if (!byDate[day]) byDate[day] = [];
      byDate[day].push({
        uid: meta.uid,
        summary: meta.summary,
        hhmm,
        durationMins,
        isRecurring: isRec,
        isAllDay,
        normKey: cleanMatchKey(meta.summary),
      });
    }
  }

  for (const key of Object.keys(byDate)) {
    byDate[key].sort((a, b) => a.hhmm.localeCompare(b.hhmm) || a.summary.localeCompare(b.summary));
  }

  const oneOffDates = Object.keys(byDate)
    .filter((day) => byDate[day].some((ev) => !ev.isRecurring))
    .sort();

  return { byDate, recurringSummaries, oneOffDates };
}
