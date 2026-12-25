import type { PanelMode } from "../shared/types";

/**
 * MV3 service worker.
 *
 * Responsibilities:
 *  - open the side panel on toolbar click / keyboard command
 *  - answer content-script requests with a graceful fallback signal so the page
 *    can render the in-page drawer when `sidePanel.open` is unavailable
 *  - expose the panel mode so both surfaces stay in sync
 */

interface OpenPanelMessage {
  type: "OPEN_SIDE_PANEL";
  view?: string;
  mode?: PanelMode;
}

interface OptionsMessage {
  type: "OPEN_OPTIONS";
}

interface ContextMessage {
  type: "GET_CONTEXT";
}

type IncomingMessage = OpenPanelMessage | OptionsMessage | ContextMessage;

interface OpenPanelResponse {
  ok: boolean;
  target: "sidepanel" | "drawer" | "none";
  reason?: string;
}

const PANEL_PATH = "sidepanel.html";

async function currentWindowId(): Promise<number | undefined> {
  try {
    const window = await chrome.windows.getCurrent();
    return window.id;
  } catch {
    return undefined;
  }
}

async function openSidePanel(windowId?: number): Promise<boolean> {
  const sidePanel = chrome.sidePanel;
  if (!sidePanel || typeof sidePanel.open !== "function") return false;
  const targetWindow = windowId ?? (await currentWindowId());
  if (targetWindow === undefined) return false;
  try {
    await sidePanel.open({ windowId: targetWindow });
    return true;
  } catch {
    return false;
  }
}

async function askTabForDrawer(tabId?: number): Promise<boolean> {
  if (tabId === undefined) return false;
  try {
    await chrome.tabs.sendMessage(tabId, { type: "OPEN_DRAWER" });
    return true;
  } catch {
    return false;
  }
}

async function resolveOpen(request: { windowId?: number; tabId?: number }): Promise<OpenPanelResponse> {
  if (await openSidePanel(request.windowId)) {
    return { ok: true, target: "sidepanel" };
  }
  if (await askTabForDrawer(request.tabId)) {
    return { ok: true, target: "drawer" };
  }
  return {
    ok: false,
    target: "none",
    reason: "Neither the side panel nor the in-page drawer is available on this page.",
  };
}

chrome.runtime.onInstalled.addListener((details) => {
  void (async () => {
    try {
      await chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true });
    } catch {
      /* older browsers: the action click handler below still works */
    }
    if (details.reason === "install") {
      try {
        await chrome.tabs.create({ url: chrome.runtime.getURL("options.html?welcome=1") });
      } catch {
        /* ignore */
      }
    }
  })();
});

chrome.action.onClicked.addListener((tab) => {
  void resolveOpen({ windowId: tab.windowId, tabId: tab.id });
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== "toggle-side-panel") return;
  void (async () => {
    const windowId = await currentWindowId();
    const response = await resolveOpen({ windowId });
    if (!response.ok) {
      try {
        const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (active?.id !== undefined) await askTabForDrawer(active.id);
      } catch {
        /* ignore */
      }
    }
  })();
});

interface CaldavFetchMessage {
  type: "CALDAV_FETCH";
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  const incoming = message as IncomingMessage | CaldavFetchMessage | undefined;
  if (!incoming || typeof incoming !== "object") return false;

  if (incoming.type === "CALDAV_FETCH") {
    // Runs in the worker: host-permission fetch, no page CORS / preflight.
    void (async () => {
      try {
        const response = await fetch(incoming.url, {
          method: incoming.method,
          headers: incoming.headers,
          body: incoming.body,
          redirect: "follow",
        });
        const text = await response.text();
        sendResponse({ ok: true, status: response.status, text, url: response.url });
      } catch (error) {
        sendResponse({ ok: false, error: String((error as Error)?.message ?? error) });
      }
    })();
    return true;
  }

  if (incoming.type === "OPEN_SIDE_PANEL") {
    void (async () => {
      const response = await resolveOpen({ windowId: sender.tab?.windowId, tabId: sender.tab?.id });
      sendResponse(response);
    })();
    return true;
  }

  if (incoming.type === "OPEN_OPTIONS") {
    void chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }

  if (incoming.type === "GET_CONTEXT") {
    sendResponse({ ok: true, panelPath: PANEL_PATH });
    return false;
  }

  return false;
});
