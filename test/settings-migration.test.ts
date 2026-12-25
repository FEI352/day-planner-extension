import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import {
  exportSettingsBundle,
  getSettings,
  getSettingsSavedAt,
  importSettingsBundle,
  previewImportBundle,
  saveLocalNote,
  saveSettings,
} from "../src/shared/storage";

beforeEach(async () => {
  await saveSettings({
    mode: "local",
    fnsBaseUrl: "",
    fnsToken: "",
    fnsVault: "",
    caldavPassword: "",
    caldavEmail: "",
    backupIncludeToken: false,
  });
  await saveLocalNote("2026-12-25", "## Day Planner\n- [ ] 09:00 写周报\n");
});

describe("settings export", () => {
  it("excludes tokens and passwords by default", async () => {
    await saveSettings({ fnsBaseUrl: "https://fns.example.com", fnsToken: "secret-token", caldavPassword: "secret-pass" });
    const parsed = JSON.parse(await exportSettingsBundle()) as {
      version: number;
      exportedAt: string;
      settings: Record<string, unknown>;
      notes: Record<string, string>;
    };
    expect(parsed.version).toBe(1);
    expect(parsed.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(parsed.settings.fnsToken).toBe("");
    expect(parsed.settings.caldavPassword).toBe("");
    expect(parsed.settings.fnsBaseUrl).toBe("https://fns.example.com");
    expect(parsed.notes["2026-12-25"]).toContain("写周报");
    expect(JSON.stringify(parsed)).not.toContain("secret-token");
    expect(JSON.stringify(parsed)).not.toContain("secret-pass");
  });

  it("includes secrets only when explicitly asked", async () => {
    await saveSettings({ fnsToken: "secret-token" });
    const parsed = JSON.parse(await exportSettingsBundle({ includeSecrets: true })) as {
      settings: Record<string, unknown>;
    };
    expect(parsed.settings.fnsToken).toBe("secret-token");
  });
});

describe("import", () => {
  const bundle = (settings: Record<string, unknown>) =>
    JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), settings, notes: {}, prefs: {} });

  it("previews the keys and rejects an unknown schema version", () => {
    const preview = previewImportBundle(bundle({ fnsVault: "obsidian", apiBaseUrl: "https://api.example.com" }));
    expect(preview.settingsKeys).toContain("fnsVault");
    expect(preview.settingsKeys).toContain("apiBaseUrl");
    expect(() => previewImportBundle(JSON.stringify({ version: 99, settings: {} }))).toThrow(/不支持的配置版本/);
  });

  it("merges instead of replacing, keeping keys the file omits", async () => {
    await saveSettings({ fnsVault: "keep-me", apiBaseUrl: "https://keep.example.com" });
    await importSettingsBundle(bundle({ fnsVault: "restored" }));
    const settings = await getSettings();
    expect(settings.fnsVault).toBe("restored");
    expect(settings.apiBaseUrl).toBe("https://keep.example.com");
  });

  it("restores notes from the bundle", async () => {
    const withNotes = JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: {},
      prefs: {},
      notes: { "2026-12-24": "## Day Planner\n- [ ] 08:00 恢复的日记\n" },
    });
    const result = await importSettingsBundle(withNotes);
    expect(result.notes).toBe(1);
  });
});

describe("first-run guard", () => {
  it("reading settings never mutates the stored object or its timestamp", async () => {
    const before = await getSettingsSavedAt();
    const first = await getSettings();
    const second = await getSettings();
    expect(await getSettingsSavedAt()).toBe(before);
    expect(second).toEqual(first);
    const bundle = JSON.parse(await exportSettingsBundle()) as { settings: { theme: string } };
    expect(bundle.settings.theme).toBeTruthy();
  });
});

describe("pinned extension key", () => {
  it("has a key whose derived ID is stable", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8")) as { key?: string };
    expect(typeof manifest.key).toBe("string");
    const der = Buffer.from(manifest.key as string, "base64");
    const hash = createHash("sha256").update(der).digest().subarray(0, 16);
    const id = [...hash]
      .map((byte) => String.fromCharCode(97 + (byte >> 4)) + String.fromCharCode(97 + (byte & 15)))
      .join("");
    expect(id).toMatch(/^[a-p]{32}$/);
    expect(id).toBe("ninbhkhmaolpdfndbbfaipekfnhmbljh");
  });
});
