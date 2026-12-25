import { applyHostTheme, mountDayPlanner } from "../dsh-port/mount";
import { getSettings, SETTINGS_KEY } from "../shared/storage";

/**
 * Side panel host.
 *
 * Nothing about the Day Planner UI is re-implemented here: this file only
 * mirrors the extension theme onto the switches the real client reads and
 * mounts the ported `DayPlannerBody` full-bleed.
 */
async function bootstrap(): Promise<void> {
  const container = document.getElementById("root");
  if (!container) return;
  container.classList.add("dp-shell-host");

  const settings = await getSettings();
  const params = new URLSearchParams(window.location.search);
  const themeOverride = params.get("theme");
  const dark = themeOverride ? themeOverride === "dark" : settings.theme === "dark";
  const langOverride = params.get("lang");
  const language = langOverride === "en" || langOverride === "zh" ? langOverride : settings.language;
  applyHostTheme(dark);

  const windowId = await (async () => {
    try {
      const win = await chrome.windows.getCurrent();
      return win.id;
    } catch {
      return undefined;
    }
  })();

  const tell = (type: "PANEL_HEARTBEAT" | "PANEL_CLOSED"): void => {
    try {
      void chrome.runtime.sendMessage({ type, windowId });
    } catch {
      /* ignore */
    }
  };

  tell("PANEL_HEARTBEAT");
  const heartbeat = window.setInterval(() => {
    if (document.visibilityState === "visible") tell("PANEL_HEARTBEAT");
  }, 4000);

  const teardown = (): void => {
    window.clearInterval(heartbeat);
    tell("PANEL_CLOSED");
  };
  window.addEventListener("pagehide", teardown);
  window.addEventListener("beforeunload", teardown);
  document.addEventListener("visibilitychange", () => {
    tell(document.visibilityState === "hidden" ? "PANEL_CLOSED" : "PANEL_HEARTBEAT");
  });

  mountDayPlanner(container, {
    language,
    dark,
    onError: (error) => console.error("[day-planner] host error", error),
  });

  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !changes[SETTINGS_KEY]) return;
      void getSettings().then((next) => {
        applyHostTheme(next.theme === "dark");
        if (next.language !== settings.language) window.location.reload();
      });
    });
  } catch {
    /* storage events unavailable */
  }
}

void bootstrap();
