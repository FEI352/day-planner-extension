import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  errorMessage,
  formatNotePath,
  hasHostPermission,
  requestHostPermission,
  testConnection,
} from "../shared/api";
import { t } from "../shared/i18n";
import { buildStarterPlan, nowLocalParts } from "../shared/markdown";
import {
  DEFAULT_SETTINGS,
  previewImportBundle,
  deleteLocalNote,
  exportLocalNotes,
  getSettings,
  importLocalNotes,
  isValidDate,
  listLocalNoteDates,
  peekLocalNote,
  removeHiddenSite,
  saveLocalNote,
  saveSettings,
  getSettingsSavedAt,
  exportSettingsBundle,
  importSettingsBundle,
} from "../shared/storage";
import type {
  ConnectionResult,
  DataSourceMode,
  Language,
  Settings,
  ThemeName,
} from "../shared/types";
import { countEventsForDate, discoverCalendars, testCaldavConnection } from "../dsh-port/caldav";
import { dirFromNotePath, probeFastNoteSync } from "../dsh-port/fns-client";
import { SecretField } from "../dsh-port/secret-input";
import { fnsConfigWarnings } from "../dsh-port/fns-warnings";
import { Icon } from "../sidepanel/icons";
import pkg from "../../package.json";

const REPO_URL = "https://github.com/FEI352/day-planner-extension";

/** Live manifest version, with the packaged version as a build-time fallback. */
const APP_VERSION = (() => {
  try {
    if (typeof chrome !== "undefined" && chrome.runtime?.getManifest) {
      const version = chrome.runtime.getManifest().version;
      if (version) return version;
    }
  } catch {
    /* not running as an extension (preview/tests) */
  }
  return String(pkg.version);
})();
const THEMES: ThemeName[] = ["dark", "light", "paper"];
const LANGUAGES: Language[] = ["zh", "en"];

function TextSetting({
  id,
  label,
  value,
  placeholder,
  type = "text",
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  type?: "text" | "password" | "url";
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className="op-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        className="op-input"
        value={draft}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== value) onChange(draft.trim());
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        }}
      />
    </div>
  );
}

export default function OptionsApp() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [dates, setDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState(() => nowLocalParts().date);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteLoaded, setNoteLoaded] = useState(false);
  const [noteDirty, setNoteDirty] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionResult | null>(null);
  const [granted, setGranted] = useState(false);
  const [siteDraft, setSiteDraft] = useState("");
  const [caldavBusy, setCaldavBusy] = useState(false);
  const [caldavProgress, setCaldavProgress] = useState("");
  const [caldavChoices, setCaldavChoices] = useState<Array<{ url: string; displayName: string }>>([]);
  const [includeSecrets, setIncludeSecrets] = useState(false);
  const [importPayload, setImportPayload] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<{ keys: string[]; notes: number } | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [firstRunHint, setFirstRunHint] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const toastTimer = useRef<number | null>(null);

  const lang = settings.language;
  const today = nowLocalParts().date;
  const remoteTarget =
    settings.mode === "day-planner-api"
      ? settings.apiBaseUrl
      : settings.mode === "fastnotesync"
        ? settings.fnsBaseUrl
        : settings.caldavEnabled
          ? settings.caldavUrl
          : "";

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 2600);
  }, []);

  const patch = useCallback(async (partial: Partial<Settings>) => {
    const next = await saveSettings(partial);
    setSettings(next);
  }, []);

  const patchBall = useCallback(
    (partial: Partial<Settings["ball"]>) => {
      const nextBall = { ...settings.ball, ...partial };
      setSettings({ ...settings, ball: nextBall });
      void saveSettings({ ball: nextBall });
    },
    [settings],
  );

  const refreshDates = useCallback(async () => {
    const list = await listLocalNoteDates();
    setDates(list);
  }, []);

  useEffect(() => {
    void (async () => {
      const loaded = await getSettings();
      setSettings(loaded);
      const savedAt = await getSettingsSavedAt();
      if (savedAt === 0) setFirstRunHint(true);
      await refreshDates();
    })();
  }, [refreshDates]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.style.colorScheme = settings.theme === "dark" ? "dark" : "light";
  }, [settings.theme]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!isValidDate(selectedDate)) return;
      const stored = await peekLocalNote(selectedDate);
      if (cancelled) return;
      setNoteDraft(stored ?? "");
      setNoteLoaded(stored !== null);
      setNoteDirty(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  useEffect(() => {
    if (!remoteTarget) {
      setGranted(false);
      return;
    }
    let cancelled = false;
    void hasHostPermission(remoteTarget).then((value) => {
      if (!cancelled) setGranted(value);
    });
    return () => {
      cancelled = true;
    };
  }, [remoteTarget]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const warnings = useMemo(
    () => fnsConfigWarnings({ vault: settings.fnsVault, notePath: settings.fnsNotePath }),
    [settings.fnsNotePath, settings.fnsVault],
  );

  const resolvedPath = useMemo(
    () => formatNotePath(settings.fnsNotePath, selectedDate),
    [settings.fnsNotePath, selectedDate],
  );

  const handleExportConfig = useCallback(async () => {
    const payload = await exportSettingsBundle({ includeSecrets });
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `day-planner-config-${stamp}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast(t("settings.migrate.exported", lang));
  }, [includeSecrets, lang, showToast]);

  const prepareImport = useCallback(
    (text: string) => {
      try {
        const preview = previewImportBundle(text);
        setImportPayload(text);
        setImportPreview({ keys: preview.settingsKeys, notes: preview.notes });
      } catch (error) {
        setImportPayload(null);
        setImportPreview(null);
        showToast(errorMessage(error));
      }
    },
    [showToast],
  );

  const applyImport = useCallback(async () => {
    if (!importPayload) return;
    try {
      const result = await importSettingsBundle(importPayload);
      const next = await getSettings();
      setSettings(next);
      await refreshDates();
      setImportPayload(null);
      setImportPreview(null);
      setPasteText("");
      setFirstRunHint(false);
      showToast(`${t("settings.migrate.imported", lang)} · ${result.notes}`);
    } catch (error) {
      showToast(errorMessage(error));
    }
  }, [importPayload, lang, refreshDates, showToast]);

  const handleTest = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    try {
      if (settings.mode === "fastnotesync") {
        // Real GET /api/note against the configured server (no fake latency).
        const probe = await probeFastNoteSync(
          {
            baseUrl: settings.fnsBaseUrl,
            fallbackUrl: settings.fnsFallbackUrl,
            vault: settings.fnsVault,
            dir: dirFromNotePath(settings.fnsNotePath),
            token: settings.fnsToken,
          },
          today,
        );
        const detail = probe.ok
          ? `HTTP ${probe.status ?? 200} · ${probe.latencyMs}ms · ${probe.endpoint ?? ""} · vault ${probe.vault ?? ""} · ${probe.probePath ?? ""}${probe.hasTodayNote ? " ✓" : " (404：今天还没有日记)"}`
          : `${probe.error ?? "unknown error"}${probe.permissionHint ? ` — ${t("settings.permissionNeeded", lang)}` : ""}`;
        setTestResult({ ok: probe.ok, message: detail });
      } else {
        setTestResult(await testConnection(settings));
      }
    } finally {
      setTesting(false);
    }
  }, [lang, settings, today]);

  const handleDiscover = useCallback(async () => {
    setCaldavBusy(true);
    setCaldavProgress("");
    setTestResult(null);
    try {
      const result = await discoverCalendars({
        email: settings.caldavEmail,
        password: settings.caldavPassword,
        serverBase: settings.caldavServerBase,
        onAttempt: (url) => setCaldavProgress(`正在探测 ${url.replace(/^https?:\/\//, "")}…`),
      });
      setCaldavChoices(result.calendars);
      if (!result.ok || !result.collectionUrl) {
        setTestResult({ ok: false, message: result.error ?? "自动发现失败" });
        return;
      }
      await patch({
        caldavEnabled: true,
        caldavServerBase: result.serverBase,
        caldavCollectionUrl: result.collectionUrl,
        caldavUrl: result.collectionUrl,
        caldavUsername: settings.caldavEmail || settings.caldavUsername,
        caldavCalendarName:
          result.calendars.find((c) => c.url === result.collectionUrl)?.displayName ?? settings.caldavCalendarName,
      });
      setTestResult({
        ok: true,
        message: `已连接 · ${result.calendars.length} 个日历 · ${result.collectionUrl}`,
      });
    } finally {
      setCaldavBusy(false);
      setCaldavProgress("");
    }
  }, [patch, settings]);

  const handleCaldavTest = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testCaldavConnection(
        {
          enabled: true,
          url: settings.caldavCollectionUrl || settings.caldavUrl,
          username: settings.caldavUsername || settings.caldavEmail,
          password: settings.caldavPassword,
          collectionUrl: settings.caldavCollectionUrl || undefined,
          calendarName: settings.caldavCalendarName,
          reverseReconcile: true,
          reconcileAllTodos: true,
        },
        today,
        countEventsForDate,
      );
      setTestResult(
        result.ok
          ? {
              ok: true,
              message: `HTTP ${result.status ?? 207} · ${result.latencyMs}ms · ${result.eventCount ?? 0} events · today ${result.todayCount ?? 0} · ${result.collectionUrl ?? ""}`,
            }
          : {
              ok: false,
              message: `${result.error ?? "unknown error"}${result.permissionHint ? ` — ${t("settings.permissionNeeded", lang)}` : ""}`,
            },
      );
    } finally {
      setTesting(false);
    }
  }, [lang, settings, today]);

  const handleGrant = useCallback(async () => {
    if (!remoteTarget) {
      showToast(t("settings.permissionHint", lang));
      return;
    }
    const ok = await requestHostPermission(remoteTarget);
    setGranted(ok);
    showToast(ok ? t("settings.connOk", lang) : t("settings.permissionHint", lang));
  }, [lang, remoteTarget, showToast]);

  const handleSaveNote = useCallback(async () => {
    if (!isValidDate(selectedDate)) return;
    setNoteSaving(true);
    try {
      await saveLocalNote(selectedDate, noteDraft);
      await refreshDates();
      setNoteLoaded(true);
      setNoteDirty(false);
      showToast(t("settings.saved", lang));
    } catch (cause) {
      showToast(errorMessage(cause));
    } finally {
      setNoteSaving(false);
    }
  }, [lang, noteDraft, refreshDates, selectedDate, showToast]);

  const handleDeleteNote = useCallback(async () => {
    if (!window.confirm(`${t("action.delete", lang)} ${selectedDate}?`)) return;
    await deleteLocalNote(selectedDate);
    await refreshDates();
    setNoteDraft("");
    setNoteLoaded(false);
    setNoteDirty(false);
    showToast(t("action.delete", lang));
  }, [lang, refreshDates, selectedDate, showToast]);

  const handleExport = useCallback(async () => {
    const payload = await exportLocalNotes();
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `day-planner-notes-${today}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [today]);

  const handleImport = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const bundle = await importSettingsBundle(text).catch(() => null);
        if (bundle) {
          const next = await getSettings();
          setSettings(next);
          await refreshDates();
          showToast(`${t("action.import", lang)} · ${bundle.notes}`);
          return;
        }
        const count = await importLocalNotes(text);
        await refreshDates();
        showToast(`${t("action.import", lang)} · ${count}`);
      } catch (cause) {
        showToast(errorMessage(cause));
      }
    },
    [lang, refreshDates, showToast],
  );

  const addSite = useCallback(() => {
    const host = siteDraft.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!host) return;
    if (settings.ball.hiddenSites.includes(host)) {
      setSiteDraft("");
      return;
    }
    void patchBall({ hiddenSites: [...settings.ball.hiddenSites, host] });
    setSiteDraft("");
  }, [patchBall, settings.ball.hiddenSites, siteDraft]);

  const modeOptions: Array<{ mode: DataSourceMode; title: string; hint: string }> = [
    { mode: "local", title: t("settings.mode.local", lang), hint: t("settings.modeHint.local", lang) },
    { mode: "day-planner-api", title: t("settings.mode.api", lang), hint: t("settings.modeHint.api", lang) },
    { mode: "fastnotesync", title: t("settings.mode.fns", lang), hint: t("settings.modeHint.fns", lang) },
  ];

  return (
    <div className="op-shell">
      <header className="op-header">
        <div className="op-brand">
          <span className="op-logo">
            <Icon name="calendar" size={18} />
          </span>
          <div className="op-brand-text">
            <h1>{t("app.title", lang)}</h1>
            <p>{t("app.subtitle", lang)}</p>
          </div>
        </div>
        <span className="op-version">v{APP_VERSION}</span>
      </header>

      <main className="op-main">
        <section className="op-card">
          <h2 className="op-card-title">
            <Icon name="download" size={14} />
            {t("settings.migrate.title", lang)}
          </h2>
          <p className="op-hint">{t("settings.migrate.hint", lang)}</p>
          {firstRunHint ? (
            <div className="op-note">
              <span>{t("settings.migrate.firstRun", lang)}</span>
              <button type="button" className="op-btn is-ghost" onClick={() => setFirstRunHint(false)}>
                {t("action.cancel", lang)}
              </button>
            </div>
          ) : null}
          <div className="op-actions">
            <button type="button" className="op-btn is-primary" onClick={() => void handleExportConfig()}>
              <Icon name="download" size={13} />
              {t("settings.migrate.export", lang)}
            </button>
            <button type="button" className="op-btn" onClick={() => importRef.current?.click()}>
              <Icon name="upload" size={13} />
              {t("settings.migrate.import", lang)}
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void file.text().then(prepareImport);
                event.target.value = "";
              }}
            />
          </div>
          <div className="op-toggle-row">
            <span>{t("settings.migrate.includeSecrets", lang)}</span>
            <button
              type="button"
              className={`op-switch ${includeSecrets ? "is-on" : ""}`}
              role="switch"
              aria-checked={includeSecrets}
              onClick={() => setIncludeSecrets((v) => !v)}
            />
          </div>
          <p className="op-hint is-warn">{t("settings.migrate.secretsWarning", lang)}</p>
          <div className="op-field">
            <label htmlFor="op-import-paste">{t("settings.migrate.paste", lang)}</label>
            <textarea
              id="op-import-paste"
              className="op-textarea"
              style={{ minHeight: 64 }}
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              placeholder='{"version":1,...}'
              spellCheck={false}
            />
          </div>
          <div className="op-actions">
            <button type="button" className="op-btn" onClick={() => prepareImport(pasteText)} disabled={!pasteText.trim()}>
              {t("settings.migrate.validate", lang)}
            </button>
          </div>
          {importPreview ? (
            <div className="op-note is-ok">
              <div>{t("settings.migrate.preview", lang).replace("{n}", String(importPreview.keys.length))}</div>
              <div className="op-hint" style={{ marginTop: 4 }}>
                {importPreview.keys.slice(0, 8).join(" · ")}
                {importPreview.keys.length > 8 ? " …" : ""}
                {importPreview.notes > 0 ? ` · ${importPreview.notes} notes` : ""}
              </div>
              <div className="op-actions">
                <button type="button" className="op-btn is-primary" onClick={() => void applyImport()}>
                  {t("settings.migrate.confirm", lang)}
                </button>
                <button type="button" className="op-btn" onClick={() => { setImportPayload(null); setImportPreview(null); }}>
                  {t("action.cancel", lang)}
                </button>
              </div>
            </div>
          ) : null}
        </section>

        <section className="op-card">
          <h2 className="op-card-title">
            <Icon name="settings" size={14} />
            {t("settings.dataSource", lang)}
          </h2>
          <div className="op-mode-grid">
            {modeOptions.map((option) => (
              <label key={option.mode} className={`op-mode ${settings.mode === option.mode ? "is-active" : ""}`}>
                <input
                  type="radio"
                  name="op-mode"
                  checked={settings.mode === option.mode}
                  onChange={() => {
                    void patch({ mode: option.mode });
                    setTestResult(null);
                  }}
                />
                <span className="op-mode-body">
                  <span className="op-mode-name">{option.title}</span>
                  <span className="op-mode-hint">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>

          {settings.mode === "day-planner-api" ? (
            <div className="op-fields">
              <TextSetting
                id="op-api-url"
                label={t("settings.apiBaseUrl", lang)}
                value={settings.apiBaseUrl}
                placeholder="https://example.com"
                type="url"
                onChange={(value) => void patch({ apiBaseUrl: value })}
              />
              <TextSetting
                id="op-api-token"
                label={t("settings.apiToken", lang)}
                value={settings.apiToken}
                placeholder="optional bearer token"
                type="password"
                onChange={(value) => void patch({ apiToken: value })}
              />
              <p className="op-hint">
                POST <code>/api/dsh-day-planner/plan</code> {t("settings.apiActionHint", lang)}
              </p>
            </div>
          ) : null}

          {settings.mode === "fastnotesync" ? (
            <div className="op-fields">
              <TextSetting
                id="op-fns-url"
                label={t("settings.fnsBaseUrl", lang)}
                value={settings.fnsBaseUrl}
                placeholder="https://notes.example.com"
                type="url"
                onChange={(value) => void patch({ fnsBaseUrl: value })}
              />
              <TextSetting
                id="op-fns-fallback"
                label={t("settings.fnsFallbackUrl", lang)}
                value={settings.fnsFallbackUrl}
                placeholder="https://fastnote-fallback.example.com"
                type="url"
                onChange={(value) => void patch({ fnsFallbackUrl: value })}
              />
              <SecretField
                id="op-fns-token"
                label={t("settings.fnsToken", lang)}
                value={settings.fnsToken}
                placeholder="API token"
                onChange={(value) => void patch({ fnsToken: value })}
              />
              <div className="op-field-row">
                <TextSetting
                  id="op-fns-vault"
                  label={t("settings.fnsVault", lang)}
                  value={settings.fnsVault}
                  placeholder="obsidian"
                  onChange={(value) => void patch({ fnsVault: value })}
                />
                <TextSetting
                  id="op-fns-path"
                  label={t("settings.fnsNotePath", lang)}
                  value={settings.fnsNotePath}
                  placeholder="notes/dailynotes/{{YYYY-MM-DD}}.md"
                  onChange={(value) => void patch({ fnsNotePath: value })}
                />
              </div>
              {warnings.vaultLooksLikePath ? (
                <p className="op-hint is-warn">{t("settings.vaultSlashHint", lang)}</p>
              ) : null}
              {warnings.templateMissingDateToken ? (
                <p className="op-hint is-warn">{t("settings.pathTokenHint", lang)}</p>
              ) : null}
              <p className="op-hint">
                GET <code>/api/note</code> · POST <code>/api/note</code> · {resolvedPath}
              </p>
            </div>
          ) : null}

          <div className="op-section-divider" />
          <div className="op-toggle-row">
            <span>{t("settings.caldav.enabled", lang)}</span>
            <button
              type="button"
              className={`op-switch ${settings.caldavEnabled ? "is-on" : ""}`}
              role="switch"
              aria-checked={settings.caldavEnabled}
              onClick={() => void patch({ caldavEnabled: !settings.caldavEnabled })}
            />
          </div>
          {settings.caldavEnabled ? (
            <div className="op-fields">
              <p className="op-hint">{t("settings.caldav.simpleHint", lang)}</p>
              <div className="op-field-row">
                <TextSetting
                  id="op-caldav-email"
                  label={t("settings.caldav.email", lang)}
                  value={settings.caldavEmail}
                  placeholder="you@example.com"
                  onChange={(value) => void patch({ caldavEmail: value, caldavUsername: value })}
                />
                <SecretField
                  id="op-caldav-pass"
                  label={t("settings.caldav.password", lang)}
                  value={settings.caldavPassword}
                  placeholder={t("settings.caldav.passwordHint", lang)}
                  onChange={(value) => void patch({ caldavPassword: value, caldavCollectionUrl: "" })}
                />
              </div>
              <div className="op-actions">
                <button type="button" className="op-btn is-primary" onClick={() => void handleDiscover()} disabled={caldavBusy}>
                  <Icon name="refresh" size={13} />
                  {caldavBusy ? t("settings.caldav.discovering", lang) : t("settings.caldav.discover", lang)}
                </button>
                {settings.caldavCollectionUrl ? (
                  <button
                    type="button"
                    className="op-btn"
                    onClick={() => void patch({ caldavCollectionUrl: "", caldavUrl: "" })}
                  >
                    {t("settings.caldav.forget", lang)}
                  </button>
                ) : null}
              </div>
              {caldavProgress ? <p className="op-hint">{caldavProgress}</p> : null}
              {settings.caldavCollectionUrl ? (
                <p className="op-hint is-ok-text">
                  {t("settings.caldav.remembered", lang).replace("{url}", settings.caldavCollectionUrl)}
                </p>
              ) : null}
              {caldavChoices.length > 0 ? (
                <div className="op-field">
                  <label htmlFor="op-caldav-choice">{t("settings.caldav.choose", lang)}</label>
                  <select
                    id="op-caldav-choice"
                    className="op-input"
                    value={settings.caldavCollectionUrl}
                    onChange={(event) => {
                      const url = event.target.value;
                      const chosen = caldavChoices.find((c) => c.url === url);
                      void patch({ caldavCollectionUrl: url, caldavUrl: url, caldavCalendarName: chosen?.displayName ?? "" });
                    }}
                  >
                    {caldavChoices.map((c) => (
                      <option key={c.url} value={c.url}>
                        {c.displayName || c.url} — {c.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <details className="op-advanced">
                <summary>{t("settings.caldav.advanced", lang)}</summary>
                <div className="op-fields">
                  <TextSetting
                    id="op-caldav-server"
                    label={t("settings.caldav.serverOptional", lang)}
                    value={settings.caldavServerBase}
                    placeholder="https://mail.example.com"
                    onChange={(value) => void patch({ caldavServerBase: value })}
                  />
                  <TextSetting
                    id="op-caldav-url"
                    label={t("settings.caldav.manualUrl", lang)}
                    value={settings.caldavCollectionUrl}
                    placeholder="https://mail.example.com/dav/cal/user/default/"
                    onChange={(value) => void patch({ caldavCollectionUrl: value, caldavUrl: value })}
                  />
                  <div className="op-toggle-row">
                    <span>{t("settings.caldav.reverseReconcile", lang)}</span>
                    <button
                      type="button"
                      className={`op-switch ${settings.caldavReverseReconcile ? "is-on" : ""}`}
                      role="switch"
                      aria-checked={settings.caldavReverseReconcile}
                      onClick={() => void patch({ caldavReverseReconcile: !settings.caldavReverseReconcile })}
                    />
                  </div>
                  <div className="op-toggle-row">
                    <span>{t("settings.caldav.reconcileAll", lang)}</span>
                    <button
                      type="button"
                      className={`op-switch ${settings.caldavReconcileAllTodos ? "is-on" : ""}`}
                      role="switch"
                      aria-checked={settings.caldavReconcileAllTodos}
                      onClick={() => void patch({ caldavReconcileAllTodos: !settings.caldavReconcileAllTodos })}
                    />
                  </div>
                  <p className="op-hint">{t("settings.caldav.hint", lang)}</p>
                  <div className="op-actions">
                    <button type="button" className="op-btn" onClick={() => void handleGrant()}>
                      <Icon name="external" size={13} />
                      {granted ? t("settings.connOk", lang) : t("action.grant", lang)}
                    </button>
                    <button type="button" className="op-btn" onClick={() => void handleCaldavTest()} disabled={testing}>
                      <Icon name="refresh" size={13} />
                      {testing ? t("settings.testing", lang) : t("settings.caldav.test", lang)}
                    </button>
                  </div>
                </div>
              </details>
            </div>
          ) : null}

          {settings.mode !== "local" ? (
            <div className="op-actions">
              <button type="button" className="op-btn" onClick={() => void handleGrant()}>
                <Icon name="external" size={13} />
                {granted ? t("settings.connOk", lang) : t("action.grant", lang)}
              </button>
              <button type="button" className="op-btn" onClick={() => void handleTest()} disabled={testing}>
                <Icon name="refresh" size={13} />
                {testing ? t("settings.testing", lang) : t("action.test", lang)}
              </button>
            </div>
          ) : (
            <p className="op-hint">{t("settings.modeHint.local", lang)}</p>
          )}

          {testResult ? (
            <div className={`op-note ${testResult.ok ? "is-ok" : "is-error"}`}>
              {testResult.ok ? t("settings.connOk", lang) : t("settings.connFail", lang)} · {testResult.message}
            </div>
          ) : null}
          {settings.mode !== "local" && !granted ? (
            <p className="op-hint">{t("settings.permissionHint", lang)}</p>
          ) : null}
        </section>

        <section className="op-card">
          <h2 className="op-card-title">
            <Icon name="eye" size={14} />
            {t("settings.ball.title", lang)}
          </h2>
          <div className="op-toggle-row">
            <span>{t("settings.ball.enabled", lang)}</span>
            <button
              type="button"
              className={`op-switch ${settings.ball.enabled ? "is-on" : ""}`}
              role="switch"
              aria-checked={settings.ball.enabled}
              onClick={() => patchBall({ enabled: !settings.ball.enabled })}
            />
          </div>
          <div className="op-toggle-row">
            <span>{t("settings.ball.hideWhenOpen", lang)}</span>
            <button
              type="button"
              className={`op-switch ${settings.ball.hideWhenPanelOpen ? "is-on" : ""}`}
              role="switch"
              aria-checked={settings.ball.hideWhenPanelOpen}
              onClick={() => patchBall({ hideWhenPanelOpen: !settings.ball.hideWhenPanelOpen })}
            />
          </div>
          <div className="op-toggle-row">
            <span>{t("settings.ball.hoverMenu", lang)}</span>
            <button
              type="button"
              className={`op-switch ${settings.ball.hoverMenu ? "is-on" : ""}`}
              role="switch"
              aria-checked={settings.ball.hoverMenu}
              onClick={() => patchBall({ hoverMenu: !settings.ball.hoverMenu })}
            />
          </div>
          <div className="op-field-row">
            <div className="op-field">
              <label htmlFor="op-ball-size">
                {t("settings.ball.size", lang)} · {settings.ball.size}px
              </label>
              <input
                id="op-ball-size"
                type="range"
                min={40}
                max={72}
                step={2}
                value={settings.ball.size}
                onChange={(event) => patchBall({ size: Number(event.target.value) })}
              />
            </div>
            <div className="op-field">
              <label htmlFor="op-ball-opacity">
                {t("settings.ball.opacity", lang)} · {Math.round(settings.ball.opacity * 100)}%
              </label>
              <input
                id="op-ball-opacity"
                type="range"
                min={40}
                max={100}
                step={2}
                value={Math.round(settings.ball.opacity * 100)}
                onChange={(event) => patchBall({ opacity: Number(event.target.value) / 100 })}
              />
            </div>
          </div>
          <div className="op-field">
            <label>{t("settings.ball.panelMode", lang)}</label>
            <div className="op-seg">
              <button
                type="button"
                className={settings.ball.panelMode === "sidepanel" ? "is-active" : ""}
                onClick={() => patchBall({ panelMode: "sidepanel" })}
              >
                {t("settings.ball.panelMode.sidepanel", lang)}
              </button>
              <button
                type="button"
                className={settings.ball.panelMode === "drawer" ? "is-active" : ""}
                onClick={() => patchBall({ panelMode: "drawer" })}
              >
                {t("settings.ball.panelMode.drawer", lang)}
              </button>
            </div>
          </div>
          <div className="op-field">
            <label>{t("settings.ball.hidden", lang)}</label>
            <div className="op-sites">
              {settings.ball.hiddenSites.length === 0 ? (
                <span className="op-hint">{t("settings.ball.hiddenEmpty", lang)}</span>
              ) : (
                settings.ball.hiddenSites.map((site) => (
                  <span key={site} className="op-site">
                    {site}
                    <button
                      type="button"
                      aria-label={`${t("action.delete", lang)} ${site}`}
                      onClick={async () => {
                        const next = await removeHiddenSite(site);
                        setSettings(next);
                      }}
                    >
                      <Icon name="close" size={10} />
                    </button>
                  </span>
                ))
              )}
            </div>
            <div className="op-inline">
              <input
                className="op-input"
                value={siteDraft}
                placeholder="example.com"
                onChange={(event) => setSiteDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addSite();
                  }
                }}
              />
              <button type="button" className="op-btn" onClick={addSite}>
                <Icon name="plus" size={13} />
                {t("action.add", lang)}
              </button>
            </div>
          </div>
        </section>

        <section className="op-card">
          <h2 className="op-card-title">
            <Icon name="timeline" size={14} />
            {t("settings.localNotes", lang)}
          </h2>
          <p className="op-hint">{t("settings.localNotesHint", lang)}</p>
          <div className="op-editor">
            <div className="op-dates">
              <input
                type="date"
                className="op-input"
                value={selectedDate}
                onChange={(event) => {
                  if (event.target.value) setSelectedDate(event.target.value);
                }}
              />
              {dates.slice(0, 14).map((date) => (
                <button
                  key={date}
                  type="button"
                  className={`op-date ${selectedDate === date ? "is-active" : ""}`}
                  onClick={() => setSelectedDate(date)}
                >
                  {date}
                </button>
              ))}
              {dates.length === 0 ? <span className="op-hint">{t("settings.noNotes", lang)}</span> : null}
            </div>
            <div className="op-editor-main">
              <textarea
                className="op-textarea"
                value={noteDraft}
                placeholder={noteLoaded ? "" : t("settings.localPlaceholder", lang)}
                onChange={(event) => {
                  setNoteDraft(event.target.value);
                  setNoteDirty(true);
                }}
                spellCheck={false}
              />
              <div className="op-actions">
                <button
                  type="button"
                  className="op-btn is-primary"
                  disabled={!noteDirty || noteSaving}
                  onClick={() => void handleSaveNote()}
                >
                  <Icon name="check" size={13} />
                  {noteSaving ? t("state.loading", lang) : t("action.save", lang)}
                </button>
                <button
                  type="button"
                  className="op-btn"
                  onClick={() => {
                    setNoteDraft(buildStarterPlan(selectedDate));
                    setNoteDirty(true);
                  }}
                >
                  <Icon name="sparkles" size={13} />
                  {t("settings.insertTemplate", lang)}
                </button>
                <button type="button" className="op-btn" onClick={() => void handleDeleteNote()}>
                  <Icon name="trash" size={13} />
                  {t("action.delete", lang)}
                </button>
              </div>
            </div>
          </div>
          <div className="op-actions">
            <button type="button" className="op-btn" onClick={() => void handleExport()}>
              <Icon name="download" size={13} />
              {t("action.export", lang)}
            </button>
            <button type="button" className="op-btn" onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size={13} />
              {t("action.import", lang)}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleImport(file);
                event.target.value = "";
              }}
            />
          </div>
        </section>

        <section className="op-card">
          <h2 className="op-card-title">
            <Icon name="palette" size={14} />
            {t("settings.appearance", lang)}
          </h2>
          <div className="op-field">
            <label>{t("settings.theme", lang)}</label>
            <div className="op-seg">
              {THEMES.map((theme) => (
                <button
                  key={theme}
                  type="button"
                  className={settings.theme === theme ? "is-active" : ""}
                  onClick={() => void patch({ theme })}
                >
                  {t(`settings.theme.${theme}`, lang)}
                </button>
              ))}
            </div>
          </div>
          <div className="op-field">
            <label>{t("settings.language", lang)}</label>
            <div className="op-seg">
              {LANGUAGES.map((language) => (
                <button
                  key={language}
                  type="button"
                  className={settings.language === language ? "is-active" : ""}
                  onClick={() => void patch({ language })}
                >
                  {language === "zh" ? "中文" : "English"}
                </button>
              ))}
            </div>
          </div>
          <div className="op-toggle-row">
            <span>{t("settings.hideDone", lang)}</span>
            <button
              type="button"
              className={`op-switch ${settings.hideDone ? "is-on" : ""}`}
              role="switch"
              aria-checked={settings.hideDone}
              onClick={() => void patch({ hideDone: !settings.hideDone })}
            />
          </div>
          <div className="op-field">
            <label htmlFor="op-refresh">{t("settings.autoRefresh", lang)}</label>
            <input
              id="op-refresh"
              type="number"
              min={0}
              step={15}
              className="op-input"
              value={settings.autoRefreshSeconds}
              onChange={(event) => void patch({ autoRefreshSeconds: Number(event.target.value) || 0 })}
            />
          </div>
        </section>

        <section className="op-card">
          <h2 className="op-card-title">
            <Icon name="calendar" size={14} />
            {t("settings.about", lang)}
          </h2>
          <p className="op-hint">{t("settings.aboutBody", lang)}</p>
          <p className="op-hint">{t("settings.privacyNote", lang)}</p>
          <div className="op-actions">
            <a className="op-btn" href={REPO_URL} target="_blank" rel="noreferrer">
              <Icon name="external" size={13} />
              GitHub
            </a>
            <span className="op-version">v{APP_VERSION} · MIT</span>
          </div>
        </section>
      </main>

      <div className={`op-toast ${toast ? "is-visible" : ""}`} role="status" aria-live="polite">
        {toast ?? ""}
      </div>
    </div>
  );
}
