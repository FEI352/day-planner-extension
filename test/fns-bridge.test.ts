// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installApiBridge, type BridgeHandle } from "../src/dsh-port/api-bridge";
import { fnsConfigWarnings } from "../src/dsh-port/fns-warnings";
import { getSettings, saveSettings } from "../src/shared/storage";

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

type Handler = (call: Call) => { status: number; body?: unknown };

let calls: Call[] = [];
let handler: Handler = () => ({ status: 404 });
let bridge: BridgeHandle | null = null;

function fakeFetch(): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const headers: Record<string, string> = {};
    new Headers(init?.headers ?? {}).forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const call: Call = {
      url,
      method: (init?.method ?? "GET").toUpperCase(),
      headers,
      body: typeof init?.body === "string" ? init.body : undefined,
    };
    calls.push(call);
    const out = handler(call);
    return new Response(out.body === undefined ? "" : JSON.stringify(out.body), {
      status: out.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

function post(path: string, body: unknown): Promise<Response> {
  return window.fetch(`api/dsh-day-planner/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const TODAY_ISO = (() => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
})();

beforeEach(async () => {
  calls = [];
  handler = () => ({ status: 404 });
  await saveSettings({
    mode: "local",
    fnsBaseUrl: "",
    fnsFallbackUrl: "",
    fnsToken: "",
    fnsVault: "",
    fnsNotePath: "notes/dailynotes/{{YYYY-MM-DD}}.md",
  });
  window.fetch = fakeFetch();
  bridge = installApiBridge();
});

afterEach(() => {
  bridge?.dispose();
  bridge = null;
});

describe("integrations <-> settings (single source of truth)", () => {
  it("saves the panel's FastNoteSync card into settings and switches mode", async () => {
    const res = await post("integrations", {
      config: {
        fastnotesync: {
          enabled: true,
          baseUrl: "https://fns.example.com",
          fallbackUrl: "https://fns-fallback.example.com",
          vault: "obsidian",
          dailyNoteDir: "notes/dailynotes",
          token: "fixture-token",
        },
      },
    });
    expect(res.status).toBe(200);

    const settings = await getSettings();
    expect(settings.mode).toBe("fastnotesync");
    expect(settings.fnsBaseUrl).toBe("https://fns.example.com");
    expect(settings.fnsFallbackUrl).toBe("https://fns-fallback.example.com");
    expect(settings.fnsVault).toBe("obsidian");
    expect(settings.fnsNotePath).toBe("notes/dailynotes/{{YYYY-MM-DD}}.md");
    expect(settings.fnsToken).toBe("fixture-token");
  });

  it("never returns the raw token and reports a masked hint", async () => {
    await post("integrations", {
      config: {
        fastnotesync: {
          enabled: true,
          baseUrl: "https://fns.example.com",
          vault: "obsidian",
          dailyNoteDir: "notes/dailynotes",
          token: "fixture-token",
        },
      },
    });
    const payload = (await (await window.fetch("api/dsh-day-planner/integrations")).json()) as {
      config: { fastnotesync: Record<string, unknown> };
    };
    expect(payload.config.fastnotesync.hasCustomToken).toBe(true);
    expect(payload.config.fastnotesync.hasEffectiveToken).toBe(true);
    expect(payload.config.fastnotesync.tokenHint).toBe("…oken");
    expect(JSON.stringify(payload)).not.toContain("fixture-token");
    expect(payload.config.fastnotesync.dailyNoteDir).toBe("notes/dailynotes");
  });

  it("keeps the stored token when a blank token is submitted", async () => {
    await saveSettings({ mode: "fastnotesync", fnsBaseUrl: "https://fns.example.com", fnsToken: "fixture-token-keep" });
    await post("integrations", {
      config: { fastnotesync: { enabled: true, baseUrl: "https://fns.example.com", vault: "obsidian", token: "" } },
    });
    expect((await getSettings()).fnsToken).toBe("fixture-token-keep");
  });

  it("switches back to local when FastNoteSync is disabled", async () => {
    await saveSettings({ mode: "fastnotesync", fnsBaseUrl: "https://fns.example.com" });
    await post("integrations", { config: { fastnotesync: { enabled: false, baseUrl: "https://fns.example.com" } } });
    expect((await getSettings()).mode).toBe("local");
  });
});

describe("fastnotesync plan reads", () => {
  beforeEach(async () => {
    await saveSettings({
      mode: "fastnotesync",
      fnsBaseUrl: "https://fns.example.com",
      fnsVault: "obsidian",
      fnsToken: "fixture-token",
      fnsNotePath: "notes/dailynotes/{{YYYY-MM-DD}}.md",
    });
  });

  it("performs a real GET /api/note with token headers and parses the note", async () => {
    handler = (call) =>
      call.url.includes("/api/note")
        ? { status: 200, body: { code: 1, data: { id: "note-1", content: "## Day Planner\n- [ ] 09:00 写周报 <sup>45m</sup>\n" } } }
        : { status: 500 };

    const res = await post("plan", { date: TODAY_ISO });
    const payload = (await res.json()) as { ok: boolean; items: Array<{ displayText: string }>; hasNote: boolean };

    expect(res.status).toBe(200);
    expect(payload.hasNote).toBe(true);
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0].displayText).toContain("写周报");

    const call = calls[0];
    expect(call.method).toBe("GET");
    expect(call.url).toContain("https://fns.example.com/api/note?");
    expect(call.url).toContain("vault=obsidian");
    expect(call.url).toContain(encodeURIComponent(`notes/dailynotes/${TODAY_ISO}.md`));
    expect(call.headers.token).toBe("fixture-token");
    expect(call.headers.authorization).toBe("Bearer fixture-token");
  });

  it("surfaces authentication failures instead of showing demo tasks", async () => {
    handler = () => ({ status: 401, body: { code: 401, message: "unauthorized" } });

    const res = await post("plan", { date: TODAY_ISO });
    expect(res.status).toBe(502);
    const payload = (await res.json()) as { ok: boolean; error: string };
    expect(payload.ok).toBe(false);
    expect(payload.error).toContain("认证失败");
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(0);
  });

  it("treats a final 404 as an empty day and never seeds or writes", async () => {
    handler = () => ({ status: 404 });

    const res = await post("plan", { date: TODAY_ISO });
    const payload = (await res.json()) as { ok: boolean; hasNote: boolean; items: unknown[]; contentHash: string };

    expect(res.status).toBe(200);
    expect(payload.hasNote).toBe(false);
    expect(payload.items).toHaveLength(0);
    expect(payload.contentHash).toBe("MISSING");
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(0);
  });

  it("detects an expired token envelope (code 308)", async () => {
    handler = () => ({ status: 200, body: { code: 308, message: "token expired" } });
    const res = await post("plan", { date: TODAY_ISO });
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).toContain("308");
  });
});

describe("integrations/test performs a real request", () => {
  it("hits GET /api/note and reports real latency / hasTodayNote", async () => {
    handler = () => ({ status: 200, body: { code: 1, data: { content: "## Day Planner\n- [ ] 09:00 A\n" } } });

    const res = await post("integrations/test", {
      target: "fastnotesync",
      draft: {
        enabled: true,
        baseUrl: "https://fns.example.com",
        vault: "obsidian",
        dailyNoteDir: "notes/dailynotes",
        token: "fixture-draft",
      },
    });
    const payload = (await res.json()) as {
      ok: boolean;
      hasTodayNote: boolean;
      latencyMs: number;
      endpoint: string;
      probePath: string;
    };

    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toContain("https://fns.example.com/api/note?");
    expect(calls[0].headers.authorization).toBe("Bearer fixture-draft");
    expect(payload.ok).toBe(true);
    expect(payload.hasTodayNote).toBe(true);
    expect(payload.probePath).toBe(`notes/dailynotes/${TODAY_ISO}.md`);
    expect(typeof payload.latencyMs).toBe("number");
  });

  it("reports a 404 as reachable with no note", async () => {
    handler = () => ({ status: 404 });
    const payload = (await (
      await post("integrations/test", { target: "fastnotesync", draft: { baseUrl: "https://fns.example.com", vault: "obsidian", token: "t" } })
    ).json()) as { ok: boolean; hasTodayNote: boolean };
    expect(payload.ok).toBe(true);
    expect(payload.hasTodayNote).toBe(false);
  });

  it("reports auth failures from the real response", async () => {
    handler = () => ({ status: 403 });
    const payload = (await (
      await post("integrations/test", { target: "fastnotesync", draft: { baseUrl: "https://fns.example.com", token: "t" } })
    ).json()) as { ok: boolean; status: number; error: string };
    expect(payload.ok).toBe(false);
    expect(payload.status).toBe(403);
    expect(payload.error).toContain("403");
  });

  it("never reports success without making a request", async () => {
    handler = () => ({ status: 200, body: { code: 1, data: { content: "" } } });
    await post("integrations/test", { target: "fastnotesync", draft: { baseUrl: "https://fns.example.com", token: "t" } });
    expect(calls.length).toBeGreaterThan(0);
  });
});

describe("fns config warnings", () => {
  it("flags a vault that looks like a folder path", () => {
    expect(fnsConfigWarnings({ vault: "notes/journal/dailynotes", notePath: "notes/dailynotes/{{YYYY-MM-DD}}.md" }))
      .toEqual({ vaultLooksLikePath: true, templateMissingDateToken: false });
  });

  it("flags a template without the date token", () => {
    expect(fnsConfigWarnings({ vault: "obsidian", notePath: "notes/dailynotes.md" }))
      .toEqual({ vaultLooksLikePath: false, templateMissingDateToken: true });
  });

  it("accepts a clean config", () => {
    expect(fnsConfigWarnings({ vault: "obsidian", notePath: "notes/dailynotes/{{YYYY-MM-DD}}.md" }))
      .toEqual({ vaultLooksLikePath: false, templateMissingDateToken: false });
  });
});
