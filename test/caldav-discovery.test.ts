import { afterEach, describe, expect, it, vi } from "vitest";
import {
  candidateOrigins,
  countEventsForDate,
  describeCaldavError,
  discoverCalendars,
  testCaldavConnection,
  type CaldavConfig,
} from "../src/dsh-port/caldav";

const HOME = "https://mail.example.com/dav/cal/user%40example.com/";
const COLLECTION = `${HOME}default/`;
const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "UID:one-1",
  "SUMMARY:晨会",
  "DTSTART;TZID=Asia/Shanghai:20261225T090000",
  "DTEND;TZID=Asia/Shanghai:20261225T093000",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

interface Call {
  url: string;
  method: string;
}

function stubServer(options: {
  onEntry?: "ok" | "401" | "404" | "network" | "timeout";
  calendars?: number;
} = {}) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({ url, method });
    if (options.onEntry === "network") throw new TypeError("Failed to fetch");
    if (options.onEntry === "timeout") {
      const error = new Error("signal timed out");
      error.name = "AbortError";
      throw error;
    }
    if (options.onEntry === "401" && method === "PROPFIND") return new Response("denied", { status: 401 });
    if (method === "PROPFIND") {
      if (url.includes("/.well-known/caldav") && !url.includes("mail.example.com")) return new Response("", { status: 404 });
      if (url === HOME) {
        const count = options.calendars ?? 1;
        const items = Array.from({ length: count }, (_, i) =>
          `<D:response><D:href>${HOME}${i === 0 ? "default" : `cal${i}`}/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/><A:calendar/></D:resourcetype><D:displayname>日历 ${i}</D:displayname><A:supported-calendar-component-set><A:comp name="VEVENT"/></A:supported-calendar-component-set></D:prop></D:propstat></D:response>`,
        ).join("");
        return new Response(`<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:A="urn:ietf:params:xml:ns:caldav">${items}</D:multistatus>`, {
          status: 207,
        });
      }
      if (url.endsWith("/dav/cal/") || (url.includes("mail.example.com") && (url.includes("/.well-known/caldav") || url.endsWith("/")))) {
        // entry answers but is not a calendar; principal + home live in the body
        return new Response(
          `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:A="urn:ietf:params:xml:ns:caldav"><D:response><D:href>/dav/cal/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype><D:current-user-principal><D:href>/dav/pal/user%40example.com/</D:href></D:current-user-principal><A:calendar-home-set><D:href>${HOME}</D:href></A:calendar-home-set></D:prop></D:propstat></D:response></D:multistatus>`,
          { status: 207 },
        );
      }
      return new Response("", { status: 404 });
    }
    if (method === "REPORT") {
      if (!url.startsWith(COLLECTION)) return new Response("", { status: 403 });
      return new Response(
        `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:response><D:href>${COLLECTION}e1.ics</D:href><D:propstat><D:prop><C:calendar-data>${ICS}</C:calendar-data></D:prop></D:propstat></D:response></D:multistatus>`,
        { status: 207 },
      );
    }
    return new Response("", { status: 404 });
  });
  return calls;
}

const bareConfig: CaldavConfig = {
  enabled: true,
  url: "",
  username: "user@example.com",
  password: "secret",
  calendarName: "default",
  reverseReconcile: false,
  reconcileAllTodos: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("email-only discovery", () => {
  it("derives candidates in the documented order", () => {
    expect(candidateOrigins("user@example.com")).toEqual([
      "https://example.com",
      "https://mail.example.com",
      "https://dav.example.com",
      "https://caldav.example.com",
    ]);
    expect(candidateOrigins("user@example.com", "https://cal.example.net/")[0]).toBe("https://cal.example.net");
  });

  it("resolves the collection from an empty URL", async () => {
    stubServer();
    const result = await testCaldavConnection(bareConfig, "2026-12-25", countEventsForDate);
    expect(result.ok).toBe(true);
    expect(result.collectionUrl).toBe(COLLECTION);
    expect(result.todayCount).toBe(1);
    expect(result.calendars?.length).toBe(1);
  });

  it("skips discovery once the collection URL is known", async () => {
    const calls = stubServer();
    await testCaldavConnection({ ...bareConfig, collectionUrl: COLLECTION, url: COLLECTION }, "2026-12-25", countEventsForDate);
    expect(calls.every((c) => c.method !== "PROPFIND")).toBe(true);
    expect(calls.some((c) => c.method === "REPORT")).toBe(true);
  });

  it("treats the calendar name 'default' as automatic", async () => {
    stubServer();
    const result = await testCaldavConnection(bareConfig, "2026-12-25", countEventsForDate);
    expect(result.collectionUrl).toBe(COLLECTION);
  });

  it("lists every VEVENT calendar when several exist", async () => {
    stubServer({ calendars: 3 });
    const result = await testCaldavConnection(bareConfig, "2026-12-25", countEventsForDate);
    expect(result.calendars).toHaveLength(3);
    expect(result.collectionUrl).toBe(COLLECTION);
  });
});

describe("error mapping (never 'CalDAV 地址为空')", () => {
  it("maps 401 to a credential message", async () => {
    stubServer({ onEntry: "401" });
    const result = await testCaldavConnection(bareConfig, "2026-12-25", countEventsForDate);
    expect(result.ok).toBe(false);
    expect(result.error).toContain("401");
    expect(result.error).not.toContain("地址为空");
  });

  it("maps a network failure to an actionable message", () => {
    expect(describeCaldavError(new TypeError("Failed to fetch"), ["https://example.com/.well-known/caldav"])).toContain(
      "无法连接服务器",
    );
  });

  it("maps a real timeout to the 20s message with the attempted URLs", () => {
    const error = new Error("aborted");
    error.name = "AbortError";
    const message = describeCaldavError(error, ["https://example.com/.well-known/caldav"]);
    expect(message).toContain("20 秒内无响应");
    expect(message).toContain("example.com");
  });

  it("maps 405 to 'not a calendar collection'", () => {
    expect(describeCaldavError(new Error("CalDAV REPORT 失败（HTTP 405）"), [])).toContain("不是日历集合");
  });

  it("reports the discovery failure with its attempts", async () => {
    stubServer({ onEntry: "network" });
    const result = await testCaldavConnection(bareConfig, "2026-12-25", countEventsForDate);
    expect(result.ok).toBe(false);
    expect(result.error).toContain("无法连接服务器");
    expect(result.attempts?.length).toBeGreaterThan(0);
  });
});

describe("discoverCalendars directly", () => {
  it("returns serverBase and the VEVENT calendar", async () => {
    stubServer();
    const result = await discoverCalendars({ email: "user@example.com", password: "secret" });
    expect(result.ok).toBe(true);
    expect(result.serverBase).toBe("https://mail.example.com");
    expect(result.calendars[0].url).toBe(COLLECTION);
  });
});
