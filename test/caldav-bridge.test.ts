// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installApiBridge, type BridgeHandle } from "../src/dsh-port/api-bridge";
import { getSettings, saveSettings } from "../src/shared/storage";

const HOME = "https://mail.example.com/dav/cal/user%40example.com/";
const COLLECTION = `${HOME}default/`;

let bridge: BridgeHandle | null = null;
let calls: Array<{ url: string; method: string }> = [];

function stubFetch(): void {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({ url, method });
    if (method === "PROPFIND") {
      if (url === HOME) {
        return new Response(
          `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:A="urn:ietf:params:xml:ns:caldav"><D:response><D:href>${COLLECTION}</D:href><D:propstat><D:prop><D:resourcetype><D:collection/><A:calendar/></D:resourcetype><D:displayname>Default</D:displayname><A:supported-calendar-component-set><A:comp name="VEVENT"/></A:supported-calendar-component-set></D:prop></D:propstat></D:response></D:multistatus>`,
          { status: 207 },
        );
      }
      if (url.includes("mail.example.com")) {
        return new Response(
          `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:A="urn:ietf:params:xml:ns:caldav"><D:response><D:href>/dav/cal/</D:href><D:propstat><D:prop><A:calendar-home-set><D:href>${HOME}</D:href></A:calendar-home-set><D:current-user-principal><D:href>/dav/pal/user%40example.com/</D:href></D:current-user-principal><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat></D:response></D:multistatus>`,
          { status: 207 },
        );
      }
      return new Response("", { status: 404 });
    }
    if (method === "REPORT") return new Response(`<?xml version="1.0"?><D:multistatus xmlns:D="DAV:"/>`, { status: 207 });
    return new Response("", { status: 404 });
  });
}

beforeEach(async () => {
  calls = [];
  await saveSettings({
    caldavEnabled: true,
    caldavEmail: "user@example.com",
    caldavUsername: "user@example.com",
    caldavPassword: "secret",
    caldavCollectionUrl: "",
    caldavUrl: "",
    caldavCalendarName: "default",
    caldavServerBase: "",
  });
  window.fetch = fetch.bind(globalThis);
  stubFetch();
  bridge = installApiBridge();
});

afterEach(() => {
  bridge?.dispose();
  bridge = null;
  vi.unstubAllGlobals();
});

describe("panel card: empty URL triggers discovery and persists the result", () => {
  it("accepts a draft with an empty URL and writes the resolved collection back", async () => {
    const res = await window.fetch("api/dsh-day-planner/integrations/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        target: "caldav",
        draft: {
          enabled: true,
          url: "",
          username: "user@example.com",
          calendarName: "default",
          password: "secret",
        },
      }),
    });
    const payload = (await res.json()) as { ok: boolean; collectionUrl?: string; error?: string };
    expect(payload.ok).toBe(true);
    expect(payload.collectionUrl).toBe(COLLECTION);
    expect(payload.error).toBeUndefined();

    const settings = await getSettings();
    expect(settings.caldavCollectionUrl).toBe(COLLECTION);
    expect(settings.caldavUrl).toBe(COLLECTION);
    expect(settings.caldavServerBase).toBe("https://mail.example.com");
  });

  it("exposes the same resolved value through GET integrations (options ↔ panel)", async () => {
    await window.fetch("api/dsh-day-planner/integrations/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ target: "caldav", draft: { url: "", username: "user@example.com", password: "secret" } }),
    });
    const meta = (await (await window.fetch("api/dsh-day-planner/integrations")).json()) as {
      config: { caldav: { collectionUrl: string; serverBase: string; hasCustomPassword: boolean } };
    };
    expect(meta.config.caldav.collectionUrl).toBe(COLLECTION);
    expect(meta.config.caldav.serverBase).toBe("https://mail.example.com");
    expect(meta.config.caldav.hasCustomPassword).toBe(true);
    expect(JSON.stringify(meta)).not.toContain("secret");
  });

  it("never answers 'CalDAV 地址为空' for an empty URL draft", async () => {
    await saveSettings({ caldavPassword: "" });
    const res = await window.fetch("api/dsh-day-planner/integrations/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ target: "caldav", draft: { url: "", username: "user@example.com", password: "" } }),
    });
    const payload = (await res.json()) as { ok: boolean; error?: string };
    expect(payload.ok).toBe(false);
    expect(payload.error).not.toContain("地址为空");
    expect(payload.error).toContain("应用专用密码");
  });
});
