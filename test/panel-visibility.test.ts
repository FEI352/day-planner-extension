import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PanelStateTracker,
  PANEL_HEARTBEAT_MS,
  PANEL_TTL_MS,
  shouldHideBall,
} from "../src/shared/panel-visibility";
import { DEFAULT_SETTINGS } from "../src/shared/storage";
import type { Settings } from "../src/shared/types";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T10:00:00+08:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PanelStateTracker", () => {
  it("keeps the ball hidden while heartbeats keep arriving", () => {
    const tracker = new PanelStateTracker();
    tracker.open(1);
    vi.advanceTimersByTime(PANEL_HEARTBEAT_MS);
    tracker.heartbeat(1);
    vi.advanceTimersByTime(PANEL_HEARTBEAT_MS);
    tracker.heartbeat(1);
    // 8s since open, but only 4s since the last heartbeat
    expect(tracker.isOpen(1)).toBe(true);
    vi.advanceTimersByTime(PANEL_HEARTBEAT_MS * 2);
    tracker.heartbeat(1);
    // 16s since open — still alive because of the refresh
    expect(tracker.isOpen(1)).toBe(true);
  });

  it("restores the ball once the heartbeat is older than the TTL", () => {
    const tracker = new PanelStateTracker();
    tracker.open(1);
    vi.advanceTimersByTime(PANEL_TTL_MS - 1);
    expect(tracker.isOpen(1)).toBe(true);
    vi.advanceTimersByTime(2);
    expect(tracker.isOpen(1)).toBe(false);
  });

  it("reports expired windows once from sweep()", () => {
    const tracker = new PanelStateTracker();
    tracker.open(1);
    tracker.open(2);
    vi.advanceTimersByTime(PANEL_TTL_MS + 1);
    tracker.heartbeat(2);
    vi.advanceTimersByTime(1);
    expect(tracker.sweep()).toEqual([1]);
    expect(tracker.sweep()).toEqual([]);
    expect(tracker.isOpen(2)).toBe(true);
    vi.advanceTimersByTime(PANEL_TTL_MS + 1);
    expect(tracker.sweep()).toEqual([2]);
  });

  it("restores immediately on pagehide / close", () => {
    const tracker = new PanelStateTracker();
    tracker.open(7);
    expect(tracker.isOpen(7)).toBe(true);
    tracker.close(7);
    expect(tracker.isOpen(7)).toBe(false);
  });

  it("tracks each window independently", () => {
    const tracker = new PanelStateTracker();
    tracker.open(1);
    tracker.open(2);
    tracker.close(2);
    expect(tracker.isOpen(1)).toBe(true);
    expect(tracker.isOpen(2)).toBe(false);
    vi.advanceTimersByTime(PANEL_TTL_MS + 1);
    expect(tracker.isOpen(1)).toBe(false);
    expect(tracker.isOpen(2)).toBe(false);
  });

  it("sanity: heartbeat interval is well below the TTL", () => {
    expect(PANEL_HEARTBEAT_MS * 2).toBeLessThan(PANEL_TTL_MS);
  });
});

describe("shouldHideBall", () => {
  const settings = (hideWhenPanelOpen: boolean): Settings => ({
    ...DEFAULT_SETTINGS,
    ball: { ...DEFAULT_SETTINGS.ball, hideWhenPanelOpen },
  });

  it("hides while the panel is open and the toggle is on", () => {
    expect(shouldHideBall(settings(true), true)).toBe(true);
  });

  it("keeps the ball visible when the panel is closed", () => {
    expect(shouldHideBall(settings(true), false)).toBe(false);
  });

  it("keeps the ball visible when the user turned the toggle off", () => {
    expect(shouldHideBall(settings(false), true)).toBe(false);
  });

  it("defaults to on so the clutter is gone out of the box", () => {
    expect(DEFAULT_SETTINGS.ball.hideWhenPanelOpen).toBe(true);
    expect(shouldHideBall(DEFAULT_SETTINGS, true)).toBe(true);
  });

  it("never mutates panel/ball state when hiding or showing", () => {
    const before = settings(true);
    const snapshot = JSON.stringify(before);
    shouldHideBall(before, true);
    shouldHideBall(before, false);
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(before.ball.size).toBe(DEFAULT_SETTINGS.ball.size);
    expect(before.ball.side).toBe(DEFAULT_SETTINGS.ball.side);
  });
});
