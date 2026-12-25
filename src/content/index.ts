import { t } from "../shared/i18n";
import { clampBallPosition, positionFromAnchor, snapSide } from "../shared/markdown";
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  addHiddenSite,
  getBallState,
  getSettings,
  isSiteHidden,
  saveBallState,
} from "../shared/storage";
import type { BallState, Settings } from "../shared/types";

/**
 * Immersive-Translate style floating ball.
 *
 *  - hugs the left/right edge, draggable along it, snaps on release
 *  - hover reveals a slim quick-action pill (quick add / hide site / settings)
 *  - click opens the browser side panel, or an in-page drawer as a fallback
 */

const HOST_ID = "day-planner-floating-ball-root";
const POSITION_MARGIN = 12;
const DRAG_THRESHOLD = 4;

const CALENDAR_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="m9 15 2 2 4-4"/></svg>`;
const PLUS_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;
const EYE_OFF_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 2l20 20"/><path d="M6.7 6.7A10.9 10.9 0 0 0 2 12s3.5 6.5 10 6.5a10.7 10.7 0 0 0 4.3-.9"/><path d="M9.9 5.7A10.6 10.6 0 0 1 12 5.5c6.5 0 10 6.5 10 6.5a18 18 0 0 1-3.1 4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`;
const GEAR_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a1.7 1.7 0 0 0-1.6-1H1.2a2 2 0 1 1 0-4h.2A1.7 1.7 0 0 0 3 9a1.7 1.7 0 0 0-.4-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 8 4.6h.1A1.7 1.7 0 0 0 9 3a1.7 1.7 0 0 0 0-.2 2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 19.4 9v.1a1.7 1.7 0 0 0 1.6 1h.2a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.6 1z"/></svg>`;
const CLOSE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;

const STYLES = `
:host { all: initial; }
* { box-sizing: border-box; }

.dp-wrap {
  position: fixed;
  z-index: 2147483000;
  width: var(--dp-size, 52px);
  height: var(--dp-size, 52px);
  top: 0;
  left: 0;
  will-change: transform;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
}

.dp-ball {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  border-radius: 32%;
  color: #f8fafc;
  background: linear-gradient(145deg, #2dd4bf 0%, #14b8a6 45%, #0f766e 100%);
  box-shadow: 0 6px 18px rgba(13, 148, 136, 0.36), 0 2px 6px rgba(15, 23, 42, 0.28);
  opacity: var(--dp-opacity, 0.92);
  cursor: grab;
  touch-action: none;
  transition: opacity 160ms ease, transform 160ms ease, box-shadow 160ms ease;
  -webkit-tap-highlight-color: transparent;
}

.dp-ball:focus-visible {
  outline: 2px solid #5eead4;
  outline-offset: 3px;
}

.dp-ball svg { width: 54%; height: 54%; }

.dp-wrap[data-side="right"] .dp-ball { border-top-right-radius: 12%; border-bottom-right-radius: 12%; }
.dp-wrap[data-side="left"] .dp-ball { border-top-left-radius: 12%; border-bottom-left-radius: 12%; }

.dp-wrap:hover .dp-ball,
.dp-wrap.is-dragging .dp-ball {
  opacity: 1;
  transform: scale(1.05);
  box-shadow: 0 10px 26px rgba(13, 148, 136, 0.46), 0 3px 8px rgba(15, 23, 42, 0.32);
}

.dp-wrap.is-dragging .dp-ball { cursor: grabbing; transform: scale(1.02); transition: none; }

.dp-quick {
  position: absolute;
  top: 50%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 5px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.92);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.35);
  opacity: 0;
  pointer-events: none;
  transform: translateY(-50%) translateX(0) scale(0.9);
  transition: opacity 150ms ease, transform 160ms ease;
}

.dp-wrap[data-side="right"] .dp-quick { right: calc(100% + 10px); }
.dp-wrap[data-side="left"] .dp-quick { left: calc(100% + 10px); }

.dp-wrap:hover .dp-quick,
.dp-wrap.is-menu-open .dp-quick {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(-50%) scale(1);
}

.dp-quick button {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: #cbd5f5;
  background: transparent;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.dp-quick button:hover { background: rgba(45, 212, 191, 0.18); color: #5eead4; }
.dp-quick button:focus-visible { outline: 2px solid #5eead4; outline-offset: 1px; }
.dp-quick button svg { width: 15px; height: 15px; }

.dp-toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%) translateY(8px);
  padding: 9px 16px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.94);
  color: #e2e8f0;
  font-size: 13px;
  line-height: 1.3;
  letter-spacing: 0.01em;
  box-shadow: 0 10px 30px rgba(15, 23, 42, 0.4);
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease, transform 180ms ease;
  white-space: nowrap;
}

.dp-toast.is-visible { opacity: 1; transform: translateX(-50%) translateY(0); }

.dp-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483001;
  display: flex;
  justify-content: flex-end;
  background: rgba(8, 12, 18, 0);
  visibility: hidden;
  transition: background 200ms ease, visibility 200ms step-end;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
}

.dp-overlay.is-open {
  background: rgba(8, 12, 18, 0.42);
  visibility: visible;
  transition: background 200ms ease, visibility 0ms;
}

.dp-drawer {
  position: relative;
  width: min(430px, 94vw);
  height: 100%;
  background: #0f1417;
  box-shadow: -18px 0 48px rgba(0, 0, 0, 0.42);
  transform: translateX(102%);
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.dp-overlay.is-open .dp-drawer { transform: translateX(0); }

.dp-frame {
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
  background: #0f1417;
}

.dp-drawer-close {
  position: absolute;
  top: 12px;
  left: -46px;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: #e2e8f0;
  background: rgba(15, 23, 42, 0.82);
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
}

.dp-drawer-close:hover { background: rgba(30, 41, 59, 0.95); }
.dp-drawer-close svg { width: 16px; height: 16px; }

@media (prefers-reduced-motion: reduce) {
  .dp-ball, .dp-quick, .dp-toast, .dp-overlay, .dp-drawer { transition: none !important; }
}
`;

let host: HTMLDivElement | null = null;
let shadow: ShadowRoot | null = null;
let ball: HTMLButtonElement | null = null;
let wrap: HTMLDivElement | null = null;
let overlay: HTMLDivElement | null = null;
let drawerFrame: HTMLIFrameElement | null = null;
let toastEl: HTMLDivElement | null = null;
let toastTimer: number | null = null;

let current: Settings = DEFAULT_SETTINGS;
let ballState: BallState = { side: "right", topRatio: 0.42 };
let label = { open: "", add: "", hideSite: "", settings: "", hidden: "" };

let panelOpen = false;
let dragging = false;
let moved = false;
let activePointer: number | null = null;
let pointerOrigin = { x: 0, y: 0 };
let dragOrigin = { x: 0, y: 0 };
let position = { x: 0, y: 0 };

function viewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function ballSize(): number {
  const size = current.ball.size;
  if (!Number.isFinite(size)) return 52;
  return Math.min(Math.max(size, 40), 72);
}

function refreshLabels(): void {
  const lang = current.language;
  label = {
    open: t("ball.open", lang),
    add: t("ball.add", lang),
    hideSite: t("ball.hideSite", lang),
    settings: t("ball.settings", lang),
    hidden: t("ball.hiddenToast", lang),
  };
}

function ensureStyles(root: ShadowRoot): void {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  } catch {
    const style = document.createElement("style");
    style.textContent = STYLES;
    root.append(style);
  }
}

function applyBallVisibility(): void {
  if (!wrap) return;
  const hide = panelOpen && current.ball.hideWhenPanelOpen;
  wrap.style.display = hide ? "none" : "";
  if (hide) wrap.classList.remove("is-menu-open");
}

function applyPosition(): void {
  if (!wrap) return;
  const size = ballSize();
  position = positionFromAnchor(ballState.side, ballState.topRatio, viewport(), size, POSITION_MARGIN);
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;
  wrap.dataset.side = ballState.side;
  wrap.style.transform = `translate3d(${Math.round(position.x)}px, ${Math.round(position.y)}px, 0)`;
}

function showToast(message: string): void {
  if (!shadow) return;
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.className = "dp-toast";
    shadow.append(toastEl);
  }
  toastEl.textContent = message;
  requestAnimationFrame(() => toastEl?.classList.add("is-visible"));
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl?.classList.remove("is-visible");
    toastTimer = null;
  }, 2400);
}

async function openPanel(view?: "add" | "settings"): Promise<void> {
  if (view) {
    try {
      await chrome.storage.local.set({ "dayPlanner.pendingView": view });
    } catch {
      /* ignore */
    }
  }
  if (current.ball.panelMode === "drawer") {
    openDrawer();
    return;
  }
  try {
    const response = (await chrome.runtime.sendMessage({
      type: "OPEN_SIDE_PANEL",
      view,
    })) as { ok?: boolean } | undefined;
    if (response?.ok) return;
  } catch {
    /* service worker asleep or API unavailable */
  }
  openDrawer();
}

function ensureDrawer(): void {
  if (overlay || !shadow) return;
  overlay = document.createElement("div");
  overlay.className = "dp-overlay";

  const drawer = document.createElement("div");
  drawer.className = "dp-drawer";

  drawerFrame = document.createElement("iframe");
  drawerFrame.className = "dp-frame";
  drawerFrame.title = t("drawer.title", current.language);
  drawerFrame.src = chrome.runtime.getURL("sidepanel.html?embedded=1");

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "dp-drawer-close";
  closeButton.setAttribute("aria-label", t("action.close", current.language));
  closeButton.innerHTML = CLOSE_ICON;
  closeButton.addEventListener("click", () => closeDrawer());

  drawer.append(drawerFrame, closeButton);
  overlay.append(drawer);
  overlay.addEventListener("mousedown", (event) => {
    if (event.target === overlay) closeDrawer();
  });
  shadow.append(overlay);
}

function openDrawer(): void {
  ensureDrawer();
  if (!overlay) return;
  document.addEventListener("keydown", handleKeydown, true);
  requestAnimationFrame(() => overlay?.classList.add("is-open"));
}

function closeDrawer(): void {
  if (!overlay) return;
  overlay.classList.remove("is-open");
  document.removeEventListener("keydown", handleKeydown, true);
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") closeDrawer();
}

async function hideCurrentSite(): Promise<void> {
  await addHiddenSite(location.hostname);
  showToast(label.hidden);
  unmount();
}

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0 || !ball) return;
  dragging = true;
  moved = false;
  activePointer = event.pointerId;
  pointerOrigin = { x: event.clientX, y: event.clientY };
  dragOrigin = { ...position };
  wrap?.classList.add("is-dragging");
  try {
    ball.setPointerCapture(event.pointerId);
  } catch {
    /* ignore */
  }
  event.preventDefault();
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging || event.pointerId !== activePointer) return;
  const dx = event.clientX - pointerOrigin.x;
  const dy = event.clientY - pointerOrigin.y;
  if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
  moved = true;
  const size = ballSize();
  position = clampBallPosition(
    { x: dragOrigin.x + dx, y: dragOrigin.y + dy },
    viewport(),
    size,
    POSITION_MARGIN,
  );
  if (wrap) wrap.style.transform = `translate3d(${Math.round(position.x)}px, ${Math.round(position.y)}px, 0)`;
}

function onPointerUp(event: PointerEvent): void {
  if (!dragging || event.pointerId !== activePointer) return;
  dragging = false;
  activePointer = null;
  wrap?.classList.remove("is-dragging");
  if (ball) {
    try {
      ball.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  }
  if (!moved) {
    void openPanel();
    return;
  }
  const size = ballSize();
  const side = snapSide(position.x, window.innerWidth, size);
  const topRatio = (position.y + size / 2) / Math.max(window.innerHeight, 1);
  ballState = { side, topRatio: Math.min(Math.max(topRatio, 0), 1) };
  applyPosition();
  void saveBallState(ballState);
}

function mount(): void {
  if (host) return;
  host = document.createElement("div");
  host.id = HOST_ID;
  host.style.setProperty("all", "initial");
  shadow = host.attachShadow({ mode: "open" });
  ensureStyles(shadow);

  wrap = document.createElement("div");
  wrap.className = "dp-wrap";

  ball = document.createElement("button");
  ball.type = "button";
  ball.className = "dp-ball";
  ball.innerHTML = CALENDAR_ICON;
  ball.addEventListener("pointerdown", onPointerDown);
  ball.addEventListener("pointermove", onPointerMove);
  ball.addEventListener("pointerup", onPointerUp);
  ball.addEventListener("pointercancel", () => {
    dragging = false;
    activePointer = null;
    wrap?.classList.remove("is-dragging");
  });
  ball.addEventListener("contextmenu", (event) => event.preventDefault());

  const quick = document.createElement("div");
  quick.className = "dp-quick";
  const actions: Array<{ key: "add" | "hide" | "settings"; icon: string; handler: () => void }> = [
    { key: "add", icon: PLUS_ICON, handler: () => void openPanel("add") },
    { key: "hide", icon: EYE_OFF_ICON, handler: () => void hideCurrentSite() },
    {
      key: "settings",
      icon: GEAR_ICON,
      handler: () => {
        void chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" });
      },
    },
  ];
  for (const action of actions) {
    const button = document.createElement("button");
    button.type = "button";
    button.innerHTML = action.icon;
    button.dataset.action = action.key;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      action.handler();
    });
    quick.append(button);
  }

  wrap.append(ball, quick);
  shadow.append(wrap);
  refreshLabels();
  applyPosition();
  ball.setAttribute("aria-label", label.open);
  quick.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
    const key = button.dataset.action;
    button.title = key === "add" ? label.add : key === "hide" ? label.hideSite : label.settings;
    button.setAttribute("aria-label", button.title);
  });

  try {
    document.documentElement.append(host);
  } catch {
    document.body.append(host);
  }

  window.addEventListener("resize", applyPosition, { passive: true });
}

function unmount(): void {
  window.removeEventListener("resize", applyPosition);
  closeDrawer();
  host?.remove();
  host = null;
  shadow = null;
  ball = null;
  wrap = null;
  overlay = null;
  drawerFrame = null;
  toastEl = null;
}

async function refreshSettings(): Promise<void> {
  current = await getSettings();
  refreshLabels();
  const hidden = isSiteHidden(current.ball.hiddenSites, location.hostname);
  if (!current.ball.enabled || hidden) {
    unmount();
    return;
  }
  if (!host) mount();
  ballState = await getBallState();
  applyPosition();
  applyBallVisibility();
  if (ball) ball.setAttribute("aria-label", label.open);
}

async function boot(): Promise<void> {
  current = await getSettings();
  const hidden = isSiteHidden(current.ball.hiddenSites, location.hostname);
  if (!current.ball.enabled || hidden) return;
  ballState = await getBallState();
  refreshLabels();
  mount();

  try {
    const state = (await chrome.runtime.sendMessage({ type: "GET_PANEL_STATE" })) as { open?: boolean } | undefined;
    panelOpen = state?.open === true;
    applyBallVisibility();
  } catch {
    /* background asleep */
  }

  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const data = message as { type?: string } | undefined;
    if (data?.type === "OPEN_DRAWER") {
      openDrawer();
      sendResponse({ ok: true });
    }
    if (data?.type === "PANEL_STATE") {
      panelOpen = Boolean((data as { open?: boolean }).open);
      applyBallVisibility();
      sendResponse({ ok: true });
    }
    return false;
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[SETTINGS_KEY]) return;
    void refreshSettings();
  });
}

window.addEventListener("message", (event) => {
  if (!drawerFrame || event.source !== drawerFrame.contentWindow) return;
  const data = event.data as { type?: string } | null;
  if (!data) return;
  if (data.type === "DAY_PLANNER_CLOSE") closeDrawer();
  if (data.type === "DAY_PLANNER_OPEN_OPTIONS") {
    void chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" });
  }
});

if (window.top === window.self) {
  void boot();
}
