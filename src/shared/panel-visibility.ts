/**
 * Side-panel presence tracking.
 *
 * Chrome exposes no `onOpened` / `onClosed` event for `chrome.sidePanel`, so the
 * background keeps a per-window "last seen" timestamp:
 *   - opening the panel records it
 *   - the panel document sends a heartbeat every few seconds
 *   - pagehide / beforeunload / visibilitychange clear it immediately
 *   - anything older than PANEL_TTL_MS is treated as closed, so a crashed panel
 *     can never leave the floating ball hidden forever
 */

export const PANEL_HEARTBEAT_MS = 4_000;
export const PANEL_TTL_MS = 10_000;

export interface PanelVisibilitySettings {
  ball: { hideWhenPanelOpen: boolean };
}

export class PanelStateTracker {
  private readonly seen = new Map<number, number>();

  constructor(
    private readonly ttlMs: number = PANEL_TTL_MS,
    private readonly now: () => number = () => Date.now(),
  ) {}

  open(windowId: number, at: number = this.now()): void {
    this.seen.set(windowId, at);
  }

  heartbeat(windowId: number, at: number = this.now()): void {
    this.seen.set(windowId, at);
  }

  close(windowId: number): void {
    this.seen.delete(windowId);
  }

  isOpen(windowId: number, at: number = this.now()): boolean {
    const last = this.seen.get(windowId);
    if (last === undefined) return false;
    if (at - last >= this.ttlMs) {
      this.seen.delete(windowId);
      return false;
    }
    return true;
  }

  /** Windows whose heartbeat expired; they are removed and must be told "closed". */
  sweep(at: number = this.now()): number[] {
    const expired: number[] = [];
    for (const [windowId, last] of [...this.seen.entries()]) {
      if (at - last >= this.ttlMs) {
        this.seen.delete(windowId);
        expired.push(windowId);
      }
    }
    return expired;
  }

  snapshot(): Record<number, number> {
    return Object.fromEntries(this.seen);
  }
}

/** Single source of truth for "hide the ball right now?". */
export function shouldHideBall(settings: PanelVisibilitySettings, panelOpen: boolean): boolean {
  return panelOpen && settings.ball.hideWhenPanelOpen;
}
