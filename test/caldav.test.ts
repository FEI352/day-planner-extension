import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanMatchKey,
  expandEventDatesInWindow,
  expandResources,
  hasExdateForHktDate,
  hktOccurrenceForEvent,
  injectExdateAndBumpMeta,
  matchDoneKeyToEventKey,
  parseVeventMeta,
  parseDurationMins,
  type IcsResource,
} from "../src/dsh-port/caldav/ics";
import { countEventsForDate, reconcileCaldav, testCaldavConnection, type CaldavConfig } from "../src/dsh-port/caldav";
import { nowParts, parseDay } from "../src/dsh-port/server-core";

const ics = (lines: string[]): string => ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", ...lines, "END:VEVENT", "END:VCALENDAR"].join("\r\n");

const SINGLE = ics([
  "UID:single-1",
  "SUMMARY:团队同步会议",
  "DTSTART;TZID=Asia/Shanghai:20261225T140000",
  "DTEND;TZID=Asia/Shanghai:20261225T150000",
]);

const DAILY = ics(["UID:daily-1", "SUMMARY:每日站会", "DTSTART:20261220T010000Z", "DTEND:20261220T013000Z", "RRULE:FREQ=DAILY;COUNT=5"]);

const WEEKLY = ics([
  "UID:weekly-1",
  "SUMMARY:周复盘",
  "DTSTART;TZID=Asia/Shanghai:20261221T200000",
  "DURATION:PT45M",
  "RRULE:FREQ=WEEKLY;BYDAY=MO,TH;COUNT=4",
]);

const MONTHLY = ics(["UID:monthly-1", "SUMMARY:月度对账", "DTSTART;TZID=Asia/Shanghai:20261231T100000", "RRULE:FREQ=MONTHLY;BYMONTHDAY=31;UNTIL=20270131T235959Z"]);

const ALL_DAY = ics(["UID:allday-1", "SUMMARY:项目截止日", "DTSTART;VALUE=DATE:20261226", "DTEND;VALUE=DATE:20261227"]);

const EXDATED = ics([
  "UID:ex-1",
  "SUMMARY:每日复盘",
  "DTSTART;TZID=Asia/Shanghai:20261220T210000",
  "DTEND;TZID=Asia/Shanghai:20261220T211500",
  "RRULE:FREQ=DAILY;COUNT=10",
  "EXDATE;TZID=Asia/Shanghai:20261225T210000",
]);

const OVERRIDE_MASTER = ics([
  "UID:ov-1",
  "SUMMARY:循环会议",
  "DTSTART:20261220T060000Z",
  "DTEND:20261220T063000Z",
  "RRULE:FREQ=DAILY;COUNT=10",
]);
const OVERRIDE_CHILD = ics([
  "UID:ov-1",
  "RECURRENCE-ID:20261225T060000Z",
  "SUMMARY:循环会议（改期）",
  "DTSTART:20261225T090000Z",
  "DTEND:20261225T093000Z",
]);

function resource(icsText: string, name = "event.ics"): IcsResource {
  return { url: `https://cal.example.com/dav/calendars/u/default/${name}`, etag: '"1"', ics: icsText };
}

describe("ICS parsing", () => {
  it("parses a single TZID event with an explicit DTEND", () => {
    const meta = parseVeventMeta(SINGLE);
    expect(meta?.uid).toBe("single-1");
    expect(meta?.summary).toBe("团队同步会议");
    expect(meta?.dtDate).toBe("20261225");
    expect(meta?.dtTime).toBe("140000");
    expect(meta?.tzid).toBe("Asia/Shanghai");
    expect(parseDurationMins(SINGLE, meta!)).toBe(60);
  });

  it("falls back to DURATION when DTEND is absent", () => {
    const meta = parseVeventMeta(WEEKLY)!;
    expect(parseDurationMins(WEEKLY, meta)).toBe(45);
  });

  it("treats a date-only DTSTART as all-day", () => {
    const meta = parseVeventMeta(ALL_DAY)!;
    expect(meta.dtTime).toBe("");
    const window = expandResources([resource(ALL_DAY)], "2026-12-26", "2026-12-26");
    expect(window.byDate["2026-12-26"][0].isAllDay).toBe(true);
    expect(window.byDate["2026-12-26"][0].hhmm).toBe("09:00");
  });

  it("converts UTC DTSTART into the HKT calendar date", () => {
    const late = ics(["UID:utc-1", "SUMMARY:夜间任务", "DTSTART:20261224T170000Z", "DTEND:20261224T173000Z"]);
    const window = expandResources([resource(late)], "2026-12-25", "2026-12-25");
    expect(window.byDate["2026-12-25"][0].hhmm).toBe("01:00");
  });
});

describe("RRULE expansion", () => {
  it("expands DAILY with COUNT", () => {
    const meta = parseVeventMeta(DAILY)!;
    expect(expandEventDatesInWindow(meta, "2026-12-20", "2026-12-31")).toEqual([
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
    ]);
  });

  it("expands WEEKLY with BYDAY", () => {
    const meta = parseVeventMeta(WEEKLY)!;
    expect(expandEventDatesInWindow(meta, "2026-12-20", "2026-12-31")).toEqual(["2026-12-21", "2026-12-24", "2026-12-28", "2026-12-31"]);
  });

  it("expands MONTHLY and honours UNTIL", () => {
    const meta = parseVeventMeta(MONTHLY)!;
    expect(expandEventDatesInWindow(meta, "2026-12-01", "2027-03-01")).toEqual(["2026-12-31", "2027-01-31"]);
  });
});

describe("EXDATE & overrides", () => {
  it("skips an occurrence listed in EXDATE", () => {
    const window = expandResources([resource(EXDATED)], "2026-12-20", "2026-12-30");
    expect(window.byDate["2026-12-25"]).toBeUndefined();
    expect(window.byDate["2026-12-24"]).toHaveLength(1);
  });

  it("suppresses the master occurrence when a RECURRENCE-ID override exists", () => {
    const window = expandResources([resource(OVERRIDE_MASTER, "a.ics"), resource(OVERRIDE_CHILD, "b.ics")], "2026-12-25", "2026-12-25");
    expect(window.byDate["2026-12-25"]).toHaveLength(1);
    expect(window.byDate["2026-12-25"][0].summary).toBe("循环会议（改期）");
    expect(window.byDate["2026-12-25"][0].hhmm).toBe("17:00");
  });

  it("marks recurring summaries and one-off dates", () => {
    const window = expandResources([resource(DAILY, "d.ics"), resource(SINGLE, "s.ics")], "2026-12-20", "2026-12-25");
    expect(window.recurringSummaries).toContain("每日站会");
    expect(window.oneOffDates).toEqual(["2026-12-25"]);
  });
});

describe("reverse reconcile (EXDATE injection)", () => {
  it("builds the exact EXDATE line for a TZID event", () => {
    const meta = parseVeventMeta(EXDATED)!;
    expect(hktOccurrenceForEvent(meta, "2026-12-26").exdateLine).toBe("EXDATE;TZID=Asia/Shanghai:20261226T210000");
  });

  it("builds the exact EXDATE line for a UTC event", () => {
    const meta = parseVeventMeta(DAILY)!;
    const occ = hktOccurrenceForEvent(meta, "2026-12-21");
    expect(occ.exdateLine).toBe("EXDATE:20261221T010000Z");
    expect(hasExdateForHktDate(meta, "2026-12-21", occ.matchStamp)).toBe(false);
  });

  it("inserts EXDATE before VALARM and bumps SEQUENCE", () => {
    const withAlarm = ics(["UID:a-1", "SUMMARY:x", "DTSTART:20261220T010000Z", "SEQUENCE:3", "BEGIN:VALARM", "ACTION:DISPLAY", "END:VALARM"]);
    const out = injectExdateAndBumpMeta(withAlarm, "EXDATE:20261221T010000Z");
    expect(out.indexOf("EXDATE:20261221T010000Z")).toBeLessThan(out.indexOf("BEGIN:VALARM"));
    expect(out).toContain("SEQUENCE:4");
  });

  it("matches done keys to event summaries with the server's rules", () => {
    expect(cleanMatchKey("- [x] 09:00 DONE 团队同步会议 <sub>15m</sub>")).toBe("团队同步会议");
    expect(matchDoneKeyToEventKey("团队同步会议", "团队同步会议")).toBe(true);
    expect(matchDoneKeyToEventKey("周复盘2", "周复盘")).toBe(false);
  });
});

describe("CalDAV merge into the day payload", () => {
  const parts = nowParts(new Date(2026, 11, 25, 10, 0));

  it("appends CalDAV events as [<] items with source caldav", () => {
    const window = expandResources([resource(SINGLE)], "2026-12-25", "2026-12-25");
    const day = parseDay("## Day Planner\n- [ ] 09:00 写周报 <sup>45m</sup>\n", "2026-12-25", parts, "notes/dailynotes/2026-12-25.md", {
      byDate: window.byDate,
    });
    expect(day.items).toHaveLength(2);
    const cal = day.items.find((item) => item.source === "caldav")!;
    expect(cal.displayText).toBe("团队同步会议");
    expect(cal.status).toBe("<");
    expect(cal.startMins).toBe(840);
    expect(cal.supMins).toBe(60);
  });

  it("does not duplicate an event already written into the note", () => {
    const window = expandResources([resource(SINGLE)], "2026-12-25", "2026-12-25");
    const note = "## Day Planner\n- [<] 14:00 团队同步会议 <sup>60m</sup>\n";
    const day = parseDay(note, "2026-12-25", parts, "notes/dailynotes/2026-12-25.md", { byDate: window.byDate });
    expect(day.items.filter((item) => item.source === "caldav")).toHaveLength(0);
  });
});

describe("CalDAV HTTP client against a mock server", () => {
  const config: CaldavConfig = {
    enabled: true,
    url: "https://cal.example.com/dav/calendars/u/default/",
    username: "u",
    password: "p",
    calendarName: "default",
    reverseReconcile: true,
    reconcileAllTodos: true,
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function stubServer(options: { reportIcs?: string; failAuth?: boolean } = {}) {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : String(input);
      calls.push({ url, method: (init?.method ?? "GET").toUpperCase(), body: typeof init?.body === "string" ? init.body : undefined });
      const auth = new Headers(init?.headers ?? {}).get("authorization");
      if (options.failAuth) return new Response("denied", { status: 401 });
      if (!auth?.startsWith("Basic ")) return new Response("no auth", { status: 401 });
      const method = (init?.method ?? "GET").toUpperCase();
      if (method === "PROPFIND") {
        return new Response(
          `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:response><d:href>/dav/calendars/u/default/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/><c:calendar/></d:resourcetype></d:prop></d:propstat></d:response></d:multistatus>`,
          { status: 207 },
        );
      }
      if (method === "REPORT") {
        return new Response(
          `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:response><d:href>/dav/calendars/u/default/e1.ics</d:href><d:propstat><d:prop><d:getetag>"1"</d:getetag><c:calendar-data>${(options.reportIcs ?? SINGLE).replace(/&/g, "&amp;")}</c:calendar-data></d:prop></d:propstat></d:response></d:multistatus>`,
          { status: 207 },
        );
      }
      if (method === "PUT") return new Response(null, { status: 204 });
      if (method === "DELETE") return new Response(null, { status: 204 });
      return new Response("not found", { status: 404 });
    });
    return calls;
  }

  it("discovers the collection, reports events and measures real latency", async () => {
    const calls = stubServer();
    const result = await testCaldavConnection(config, "2026-12-25", countEventsForDate);
    expect(result.ok).toBe(true);
    expect(result.collectionUrl).toBe("https://cal.example.com/dav/calendars/u/default/");
    expect(result.eventCount).toBe(1);
    expect(result.todayCount).toBe(1);
    expect(calls.some((c) => c.method === "PROPFIND")).toBe(true);
    expect(calls.some((c) => c.method === "REPORT")).toBe(true);
  });

  it("surfaces authentication failures", async () => {
    stubServer({ failAuth: true });
    const result = await testCaldavConnection(config, "2026-12-25", countEventsForDate);
    expect(result.ok).toBe(false);
    expect(result.error).toContain("401");
  });

  it("mutes a recurring occurrence with the exact EXDATE PUT", async () => {
    const calls = stubServer({ reportIcs: EXDATED });
    const result = await reconcileCaldav(config, { date: "2026-12-26", doneKeys: ["- [x] 21:00 DONE 每日复盘"] });
    expect(result.ok).toBe(true);
    expect(result.count).toBe(1);
    expect(result.muted[0].exdate).toBe("EXDATE;TZID=Asia/Shanghai:20261226T210000");
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.body).toContain("EXDATE;TZID=Asia/Shanghai:20261226T210000");
    expect(put.url).toContain("e1.ics");
  });

  it("skips reconciliation when reverse reconcile is disabled", async () => {
    const result = await reconcileCaldav({ ...config, reverseReconcile: false }, { date: "2026-12-26", doneKeys: ["每日复盘"] });
    expect(result.skipped).toBe(true);
    expect(result.count).toBe(0);
  });
});
