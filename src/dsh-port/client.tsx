// @ts-nocheck
// ---------------------------------------------------------------------------
// VERBATIM PORT of dsh-day-planner/src/client.tsx (18,089 lines).
// Only surgical edits: private vault path -> notes/dailynotes, and an export
// block appended at the end so a standalone MV3 panel can mount the real UI.
// Everything else (CSS, themes, Axis/List, mini-calendar, inline edit, tools)
// is byte-identical to the Harness plugin.
// ---------------------------------------------------------------------------
// # danger-approved
// Client half of dsh-day-planner: FEI352/obsidian-day-planner-og faithfully migrated into Harness right sidebar.
import React, { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as UiPrimitives from "@deepseek-ai/dsh-client-ui-primitives/client";
import chroma from "chroma-js";
import { playSound as playSoundcn } from "./soundcn/sound-engine";
import { successChimeSound } from "./soundcn/success-chime";
import { confirmation001Sound } from "./soundcn/confirmation-001";
import { confirmation002Sound } from "./soundcn/confirmation-002";
import { glass001Sound } from "./soundcn/glass-001";

const PLUGIN_ID = "dsh-day-planner";
const TAB_KIND = "day-planner";
const NS = "dayPlanner";
const ZOOM_KEY = "dsh-day-planner:zoom";
const VIEW_KEY = "dsh-day-planner:view";
const HIDE_DONE_KEY = "dsh-day-planner:hide-done";
// # danger-approved: add double-click inline edit, default mode, Track time recenter delay, & soundcn completion chime storage keys
const AUTO_SCROLL_KEY = "dsh-day-planner:auto-scroll";
const TRACK_DELAY_KEY = "dsh-day-planner:track-delay-sec";
const TRACK_CUSTOM_KEY = "dsh-day-planner:track-delay-custom-sec";
const GLOBAL_FONT_KEY = "dsh-day-planner:global-font";
const DBLCLICK_EDIT_KEY = "dsh-day-planner:dblclick-edit";
const DEFAULT_EDIT_MODE_KEY = "dsh-day-planner:default-edit-mode";
const DONE_SOUND_KEY = "dsh-day-planner:done-sound";
const DONE_SOUND_ID_KEY = "dsh-day-planner:done-sound-id";
// # danger-approved: persistent collapsible List mini-calendar drawer & default recurring filter keys (max 31d range)
const LIST_CAL_OPEN_KEY = "dsh-day-planner:list-cal-open";
const HIDE_RECURRING_KEY = "dsh-day-planner:hide-recurring";
// # danger-approved: persist Dark Mode 3-theme presets (Plan C Ice Blue / Plan B Mist Violet / Classic Teal)
// # danger-approved: keep clean 3-theme accent presets without extra Light Axis switcher clutter
const DARK_THEME_KEY = "dsh-day-planner:dark-theme";
type DarkThemeId = "blue" | "violet" | "teal";
const DARK_THEME_PRESETS: ReadonlyArray<{ id: DarkThemeId; swatch: string; accent: string }> = [
  { id: "blue", swatch: "#6e9bf2", accent: "#dfb46b" },
  { id: "violet", swatch: "#a79af6", accent: "#dbb876" },
  { id: "teal", swatch: "#2dd4bf", accent: "#dfb46b" },
];
// # danger-approved: independent per-mode Axis DOING style keys (aura = Sun Aura | dusk = Sunset Caramel->Axis | copper = Sculpted Amber Lamp)
const AXIS_DOING_LIGHT_KEY = "dsh-day-planner:axis-doing-light";
const AXIS_DOING_DARK_KEY = "dsh-day-planner:axis-doing-dark";
type AxisDoingStyle = "aura" | "dusk" | "copper";
const AXIS_DOING_PRESETS: ReadonlyArray<{ id: AxisDoingStyle; swatch: string }> = [
  { id: "aura", swatch: "radial-gradient(circle at 35% 35%, #fef08a 0%, #0d7488 82%)" },
  { id: "dusk", swatch: "linear-gradient(120deg, #d97706 0%, #9a420d 46%, #13557a 100%)" },
  { id: "copper", swatch: "radial-gradient(circle at 35% 35%, #fde047 0%, #9a420d 62%, #5c2008 100%)" },
];
// # danger-approved: Light Mode Axis DONE/TODO tone switcher (steel = Tune B #3f4a59 default | graphite = Tune A #2d3542 | smoked = Tune C 14% tint | classic = original rollback)
const AXIS_LIGHT_TONE_KEY = "dsh-day-planner:axis-light-tone";
type AxisLightToneStyle = "steel" | "graphite" | "smoked" | "classic";
const AXIS_LIGHT_TONE_PRESETS: ReadonlyArray<{ id: AxisLightToneStyle; swatch: string }> = [
  { id: "graphite", swatch: "linear-gradient(135deg, #374151 0%, #2d3542 100%)" },
  { id: "steel", swatch: "linear-gradient(135deg, #4b5869 0%, #3f4a59 100%)" },
  { id: "smoked", swatch: "linear-gradient(135deg, #3a5b64 0%, #344a55 100%)" },
  { id: "classic", swatch: "linear-gradient(135deg, #0a5256 0%, #2a1830 100%)" },
];
// # danger-approved: Dark Mode Axis DONE/TODO tone switcher (slate = Plan B Pure Matte Slate | obsidian = Plan A Recessed Obsidian | classic = original rollback)
const AXIS_DARK_TONE_KEY = "dsh-day-planner:axis-dark-tone";
type AxisDarkToneStyle = "slate" | "obsidian" | "classic";
const AXIS_DARK_TONE_PRESETS: ReadonlyArray<{ id: AxisDarkToneStyle; swatch: string }> = [
  { id: "slate", swatch: "linear-gradient(135deg, #212630 0%, #161920 100%)" },
  { id: "obsidian", swatch: "linear-gradient(135deg, #1b2a34 0%, #13161c 100%)" },
  { id: "classic", swatch: "linear-gradient(135deg, #0a4347 0%, #2a1830 100%)" },
];
// # danger-approved: 3-way Dark List style presets (aura = Axis Aura 星芒微光 default | dusk = 低饱和 Dusk 暖晕 | accent = 主题色统一染色)
const LIST_DARK_STYLE_KEY = "dsh-day-planner:list-dark-style";
type ListDarkStyle = "aura" | "dusk" | "accent";
const LIST_DARK_STYLE_PRESETS: ReadonlyArray<{ id: ListDarkStyle; swatch: string }> = [
  { id: "aura", swatch: "radial-gradient(circle at 30% 50%, #fef08a 0%, #fbbf24 28%, #21242b 74%)" },
  { id: "dusk", swatch: "linear-gradient(110deg, #b45309 0%, #78350f 44%, #21242b 82%)" },
  { id: "accent", swatch: "linear-gradient(135deg, #6e9bf2 0%, #2b3547 62%, #21242b 100%)" },
];
const MAX_RANGE_DAYS = 31;

// # danger-approved: drop 30s preset and support custom Xm Ys auto-recenter duration
const TRACK_DELAY_PRESETS: ReadonlyArray<number> = [15, 45, 90];
function formatTrackDelay(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  if (s === 0) return "0s";
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r}s`;
  if (r === 0) return `${m}m`;
  return `${m}m ${r}s`;
}

type DoneSoundId = "success-chime" | "confirmation-001" | "confirmation-002" | "glass-001";
const SOUNDCN_PRESETS: ReadonlyArray<{ id: DoneSoundId; label: string; asset: typeof successChimeSound }> = [
  { id: "success-chime", label: "Chime", asset: successChimeSound },
  { id: "confirmation-001", label: "Ding 1", asset: confirmation001Sound },
  { id: "confirmation-002", label: "Ding 2", asset: confirmation002Sound },
  { id: "glass-001", label: "Glass", asset: glass001Sound },
];

// Exact FEI352/obsidian-day-planner-og default color palette (src/settings.ts)
const COLOR_SCHEME = {
  light: {
    lineColor: "#CAD5CA",
    nowLineColor: "#8b0000",
    nowLineTextColor: "#ffffff",
    begin: "#008183",
    end: "#4d194d",
    hoverBegin: "#83003f",
    hoverEnd: "#5d0e2e",
    textColor: "#ffffff",
  },
  dark: {
    lineColor: "#CAD5CA",
    nowLineColor: "#8b0000",
    nowLineTextColor: "#ffffff",
    begin: "#008183",
    end: "#4d194d",
    hoverBegin: "#83003f",
    hoverEnd: "#5d0e2e",
    textColor: "#ffffff",
  },
};

// Exact ruler tick PNGs from obsidian-day-planner-og/src/timeline.svelte
const ASIDE_TICKS: Record<number, string> = {
  5: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAAEsCAYAAADHIkNEAAAAAXNSR0IArs4c6QAAAFBlWElmTU0AKgAAAAgAAgESAAMAAAABAAEAAIdpAAQAAAABAAAAJgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAFqADAAQAAAABAAABLAAAAAAuMW7GAAABWWlUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iWE1QIENvcmUgNS40LjAiPgogICA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPgogICAgICA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIgogICAgICAgICAgICB4bWxuczp0aWZmPSJodHRwOi8vbnMuYWRvYmUuY29tL3RpZmYvMS4wLyI+CiAgICAgICAgIDx0aWZmOk9yaWVudGF0aW9uPjE8L3RpZmY6T3JpZW50YXRpb24+CiAgICAgIDwvcmRmOkRlc2NyaXB0aW9uPgogICA8L3JkZjpSREY+CjwveDp4bXBtZXRhPgpMwidZAAAAsElEQVR4Ae3ZMQoAIAgFUL3/ocsO0GBLFE9wESJ8jj8jYlQrAgQIECBAgAABAgQIECBAgAABAgQIECBAgACBbwWyNutGQuuNIkCAAAECBAgQIECAAAECBAgQIECAAAECBAgQeEbgJBLaLScq2smYEyBAgAABAgQIECAAAECBAgQIECAAAECBAgSuCpxEQqKfqyfzOQECBAgQIECAAAECBAgQIECAAAECBAgQIECgKzABwWUEBHBCyqYAAAAASUVORK5CYII=",
  4: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAADwCAYAAAAEqZSkAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAAeGVYSWZNTQAqAAAACAAEARIAAwAAAAEAAQAAARoABQAAAAEAAAA+ARsABQAAAAEAAABGh2kABAAAAAEAAABOAAAAAAAAAEgAAAABAAAASAAAAAEAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAFqADAAQAAAABAAAA8AAAAABUK6+SAAAACXBIWXMAAAsTAAALEwEAmpwYAAACMWlUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iWE1QIENvcmUgNS40LjAiPgogICA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPgogICAgICA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIgogICAgICAgICAgICB4bWxuczp0aWZmPSJodHRwOi8vbnMuYWRvYmUuY29tL3RpZmYvMS4wLyIKICAgICAgICAgICAgeG1sbnM6ZXhpZj0iaHR0cDovL25zLmFkb2JlLmNvbS9leGlmLzEuMC8iPgogICAgICAgICA8dGlmZjpPcmllbnRhdGlvbj4xPC90aWZmOk9yaWVudGF0aW9uPgogICAgICAgICA8ZXhpZjpDb2xvclNwYWNlPjE8L2V4aWY6Q29sb3JTcGFjZT4KICAgICAgICAgPGV4aWY6UGl4ZWxYRGltZW5zaW9uPjIyPC9leGlmOlBpeGVsWERpbWVuc2lvbj4KICAgICAgICAgPGV4aWY6UGl4ZWxZRGltZW5zaW9uPjMwMDwvZXhpZjpQaXhlbFlEaW1lbnNpb24+CiAgICAgIDwvcmRmOkRlc2NyaXB0aW9uPgogICA8L3JkZjpSREY+CjwveDp4bXBtZXRhPgrL2/xqAAAA2klEQVR4Ae3bMQqEMBBA0QT2Bh7G+5d2e5G9wRZruliM6CCBsE8QQghxeOUHaynlvb/zPHUf9TXPuCYlQIAAAQIECBAgQIAAAQIECBAg8N8CLegtNwk+V863i7crB7sza7cev8y0ze/4MX2RAAECBAgQIECAAAECBAgQIECAAIEmkGmbkdyheWbaZnTxmOaZaZvRxJpnJGOfAAECBAgQIECAAAECBAgQIECAwEMCmbZ5aJjRHJm2OaZhnk189590DTPStE+AAAECBAgQIECAAAECBAgQIEBgVoEfgLcJ4JWKwMAAAAAASUVORK5CYII=",
  3: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAAC0CAYAAACQYNzeAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAAeGVYSWZNTQAqAAAACAAEARIAAwAAAAEAAQAAARoABQAAAAEAAAA+ARsABQAAAAEAAABGh2kABAAAAAEAAABOAAAAAAAAAEgAAAABAAAASAAAAAEAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAFqADAAQAAAABAAAAtAAAAAD5WFEbAAAACXBIWXMAAAsTAAALEwEAmpwYAAACMWlUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iWE1QIENvcmUgNS40LjAiPgogICA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPgogICAgICA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIgogICAgICAgICAgICB4bWxuczp0aWZmPSJodHRwOi8vbnMuYWRvYmUuY29tL3RpZmYvMS4wLyIKICAgICAgICAgICAgeG1sbnM6ZXhpZj0iaHR0cDovL25zLmFkb2JlLmNvbS9leGlmLzEuMC8iPgogICAgICAgICA8dGlmZjpPcmllbnRhdGlvbj4xPC90aWZmOk9yaWVudGF0aW9uPgogICAgICAgICA8ZXhpZjpDb2xvclNwYWNlPjE8L2V4aWY6Q29sb3JTcGFjZT4KICAgICAgICAgPGV4aWY6UGl4ZWxYRGltZW5zaW9uPjIyPC9leGlmOlBpeGVsWERpbWVuc2lvbj4KICAgICAgICAgPGV4aWY6UGl4ZWxZRGltZW5zaW9uPjMwMDwvZXhpZjpQaXhlbFlEaW1lbnNpb24+CiAgICAgIDwvcmRmOkRlc2NyaXB0aW9uPgogICA8L3JkZjpSREY+CjwveDp4bXBtZXRhPgrL2/xqAAAA6UlEQVRoBe3XQQrCQAwF0Bb0Hr2heB4v14MIOtmli8GmlFHhBQbimA7h7f48TdOjnf+pua16/Z91bUqAAAECBAgQIECAAAECHwQi58Wp1KsyfPpsbLsUX133zF/a0G3PYJq5p358GxSxdaWelWGzBAgQIECAAAECBAgQIDBUIHJenDNqTHiPbZcz1m1vrPmdIyE9f5/7MeE9KKohPW+Ze+E9a+gJECBAgAABAgQIECDwHYHIeXEqNSaM9zaKbZfen537tXO/uT4S0seE8c2a6UdQVEO6MJ4AtQQIECBAgAABAgQIECDwqwJv9lMMWDcoNMAAAAAASUVORK5CYII=",
  2: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAAB4CAYAAAD2SgIRAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAAeGVYSWZNTQAqAAAACAAEARIAAwAAAAEAAQAAARoABQAAAAEAAAA+ARsABQAAAAEAAABGh2kABAAAAAEAAABOAAAAAAAAAEgAAAABAAAASAAAAAEAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAFqADAAQAAAABAAAAeAAAAADVvVTBAAAACXBIWXMAAAsTAAALEwEAmpwYAAACMWlUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iWE1QIENvcmUgNS40LjAiPgogICA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPgogICAgICA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIgogICAgICAgICAgICB4bWxuczp0aWZmPSJodHRwOi8vbnMuYWRvYmUuY29tL3RpZmYvMS4wLyIKICAgICAgICAgICAgeG1sbnM6ZXhpZj0iaHR0cDovL25zLmFkb2JlLmNvbS9leGlmLzEuMC8iPgogICAgICAgICA8dGlmZjpPcmllbnRhdGlvbj4xPC90aWZmOk9yaWVudGF0aW9uPgogICAgICAgICA8ZXhpZjpDb2xvclNwYWNlPjE8L2V4aWY6Q29sb3JTcGFjZT4KICAgICAgICAgPGV4aWY6UGl4ZWxYRGltZW5zaW9uPjIyPC9leGlmOlBpeGVsWERpbWVuc2lvbj4KICAgICAgICAgPGV4aWY6UGl4ZWxZRGltZW5zaW9uPjMwMDwvZXhpZjpQaXhlbFlEaW1lbnNpb24+CiAgICAgIDwvcmRmOkRlc2NyaXB0aW9uPgogICA8L3JkZjpSREY+CjwveDp4bXBtZXRhPgrL2/xqAAAAt0lEQVRoBe3YMQqAMAyF4VYUD+Ii7p7JK7t4EkVsnOoSEtql+AuC2GdIPxxCYwhhS3c7V0ytju20S6cIIIAAAggg8EcBGVh658YvZ75uXDqenSV3S14YFkswy5gKZ3keEUAAAQQQQACBnwnI7NZV2vNdqY5eRjqe9Ih59ciTMm2u+YuC50/hgjr6p0Ix6BHz6mlOEkQAAQQQQAABBBwCMrBwtvmCcbbp+G+IIoAAAggggAACCDgFHqn/Cpqy3VM1AAAAAElFTkSuQmCC",
  1: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAAA8CAYAAABig0prAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAAeGVYSWZNTQAqAAAACAAEARIAAwAAAAEAAQAAARoABQAAAAEAAAA+ARsABQAAAAEAAABGh2kABAAAAAEAAABOAAAAAAAAAEgAAAABAAAASAAAAAEAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAFqADAAQAAAABAAAAPAAAAAB4zqpIAAAACXBIWXMAAAsTAAALEwEAmpwYAAACMWlUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iWE1QIENvcmUgNS40LjAiPgogICA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPgogICAgICA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIgogICAgICAgICAgICB4bWxuczp0aWZmPSJodHRwOi8vbnMuYWRvYmUuY29tL3RpZmYvMS4wLyIKICAgICAgICAgICAgeG1sbnM6ZXhpZj0iaHR0cDovL25zLmFkb2JlLmNvbS9leGlmLzEuMC8iPgogICAgICAgICA8dGlmZjpPcmllbnRhdGlvbj4xPC90aWZmOk9yaWVudGF0aW9uPgogICAgICAgICA8ZXhpZjpDb2xvclNwYWNlPjE8L2V4aWY6Q29sb3JTcGFjZT4KICAgICAgICAgPGV4aWY6UGl4ZWxYRGltZW5zaW9uPjIyPC9leGlmOlBpeGVsWERpbWVuc2lvbj4KICAgICAgICAgPGV4aWY6UGl4ZWxZRGltZW5zaW9uPjMwMDwvZXhpZjpQaXhlbFlEaW1lbnNpb24+CiAgICAgIDwvcmRmOkRlc2NyaXB0aW9uPgogICA8L3JkZjpSREY+CjwveDp4bXBtZXRhPgrL2/xqAAAArElEQVRYCe2VSwqAMAxEW3WjK3eCHsT7H0bBQ/jp7LqokIQirUyhUMIkJA8y9c65Ndx6jg+tdvW0y05J4CcEsHmtcpZTqc8rR8eLsuQm0cOAeomwGA1Q4GrOrRFTSwIkkCCArWsScUvosiSpc9DxrM5KJ+xxGLY5xIHi3xbbfBuKdvpGhnESqJ8AvGJSjnFI9LDNUSKMNKLCkT7v0/LnffO35Z2T1UiABAol8ACZ6QleECm8BQAAAABJRU5ErkJggg==",
};

const DICT = {
  zh: {
    "tab.title": "Day Planner",
    "guide.title": "Day Planner 日程",
    "guide.desc": "右侧边栏实时日程时间轴与任务操作（FastNoteSync 同步、双链解析、打卡/重排/推迟）。",
    "header.btn": "日程",
    "header.btnTitle": "打开 Day Planner 日程面板",
    "header.collapseTitle": "收起 Day Planner 日程面板",
    // # danger-approved: zh strings for first-party Harness keyboard shortcuts
    "shortcut.toggle": "打开 / 收起 Day Planner",
    "shortcut.newTask": "Day Planner：新增待办",
    "shortcut.switchView": "Day Planner：切换时间轴 / 清单",
    "shortcut.noSession": "请先打开一个会话",
    "action.switchView": "切换时间轴 / 清单",
    "view.timeline": "时间轴",
    "view.list": "清单",
    "action.today": "今日",
    "action.refresh": "刷新",
    "action.add": "+ 新增",
    "action.tools": "工具",
    "action.reorderTime": "按时间重排",
    "action.reorderSup": "按 sup 最短优先",
    "action.gatherUrgent": "聚拢 [!] 待办",
    // # danger-approved: zh locale strings for toggleable double-click inline edit, Form/Raw default (inline + add), & completion chime
    "action.globalFont": "Harness 全局仿宋",
    "action.dblClickEdit": "双击展开编辑",
    "action.dblClickEditHint": "双击任务卡直接原位展开编辑",
    "action.defaultEditMode": "默认编辑模式",
    "action.defaultEditModeHint": "双击编辑与 + 新建默认进入 Form 或 Raw",
    "action.doneSound": "完成提示音",
    "action.doneSoundHint": "打卡完成时播放清脆铃声",
    "action.hideDone": "隐藏已完成",
    "action.showDone": "显示已完成",
    "action.trackNow": "Track time",
    // # danger-approved: redesigned dual-tab Tools/Settings panel & Track time auto-recenter strings (zh)
    "action.jumpNow": "回到当前",
    "tools.tabOverview": "今日概览",
    "tools.tabSettings": "偏好设置",
    // # danger-approved: decoupled FastNoteSync, CalDAV Calendar, & Reverse Reconciliation settings strings (zh)
    "tools.tabSync": "连接同步",
    "sync.secReconcile": "CalDAV 反向核销",
    "sync.revEnable": "开启反向核销 CalDAV",
    "sync.revEnableHint": "勾选完成 [x] 或取消 [-] 时立即静音/删除对应日程闹钟",
    "sync.revAllTodos": "覆盖普通日记待办",
    "sync.revAllTodosHint": "不仅限带 📅 的日程行，普通待办（如刷牙/擦眼镜）也同步核销",
    "sync.revRunNow": "立即核销当前日",
    "sync.revRunning": "核销中…",
    "sync.secFns": "FastNoteSync 设置",
    "sync.fnsEnable": "启用 FastNoteSync",
    "sync.fnsBaseUrl": "主端点 URL",
    "sync.fnsFallbackUrl": "备用端点 URL（可选）",
    "sync.fnsVault": "Vault 名称",
    "sync.fnsDailyDir": "日记目录路径",
    "sync.fnsToken": "Auth Token",
    "sync.secCaldav": "CalDAV 日历设置",
    "sync.caldavEnable": "启用 CalDAV 日历",
    "sync.caldavUrl": "CalDAV 地址",
    "sync.caldavUser": "账号 / Username",
    "sync.caldavPass": "密码 / App Password",
    "sync.caldavName": "日历名（留空自动发现）",
    "sync.secretKeep": "已配置（留空保持不变）",
    "sync.secretEmpty": "未配置，请输入凭据",
    "sync.testBtn": "测试连接",
    "sync.testing": "测试中…",
    "sync.saveBtn": "保存连接设置",
    "sync.saving": "保存中…",
    "sync.savedToast": "✓ 已保存 FastNoteSync / CalDAV 连接设置",
    "sync.clearSecret": "清除",
    "tools.secActions": "快捷整理",
    // # danger-approved: add concise labels for 3-tile Quick Actions & unified View group (zh)
    "tools.secView": "视图显示",
    "tools.hideDoneHint": "折叠已完成任务，聚焦剩余待办",
    "tools.actByTime": "按时间",
    "tools.actShortest": "最短优先",
    "tools.actGather": "聚拢 [!]",
    "tools.secZoom": "时间轴缩放",
    "tools.secTracking": "时间追踪",
    "tools.secEditing": "编辑体验",
    "tools.secAppearance": "外观与声音",
    "tools.trackHint": "自动跟随当前时刻红线",
    "tools.trackDelay": "自动回位",
    "tools.trackDelayHint": "手动翻屏停手后自动滑回红线",
    // # danger-approved: add i18n keys for manual & custom Xm Ys Track time delay (zh)
    "tools.trackDelayOff": "手动",
    "tools.trackDelayCustom": "自定义",
    "tools.globalFontHint": "全站界面统一使用仿宋排版",
    "action.menu": "操作",
    "edit.inlineTitle": "行内编辑",
    "edit.formMode": "Form",
    "edit.rawMode": "Raw",
    "edit.time": "时刻",
    "edit.sup": "预估",
    "edit.contentPlaceholder": "输入任务内容（支持 [[双链]]、标签）",
    "edit.rawPlaceholder": "- [ ] HH:MM TODO 内容 <sup>15m</sup>",
    "edit.embedPreview": "引用",
    "edit.openPreview": "查看原笔记",
    "edit.hint": "Enter 保存 · Esc 收起",
    "edit.unchanged": "内容未修改",
    "edit.invalidLine": "任务行必须以 - [ ] 开头",
    "status.now": "当前",
    "status.next": "下一项",
    "status.inMins": "{m}m 后",
    "status.items": "项数",
    "status.time": "时间",
    "status.eta": "预计 {t}",
    "empty.noNote": "该日期暂无日记笔记",
    "empty.noTasks": "当前视图下暂无可展示的待办项",
    "task.done": "打卡完成",
    "task.customDone": "自定义 DONE",
    "task.reopen": "恢复待办",
    "task.doing": "开始 DOING",
    "task.postpone": "推迟",
    "task.edit": "编辑原行",
    "task.save": "保存",
    "task.cancel": "取消",
    "task.statusLabel": "状态：",
    "marker.todo": "[ ] 待办",
    "marker.doing": "[/] 进行",
    "marker.urgent": "[!] 紧急",
    "marker.cal": "[<] 日程",
    "marker.pushed": "[>] 推迟",
    "marker.done": "[x] 完成",
    "marker.cancel": "[-] 取消",
    // # danger-approved: add Raw mode locale keys for + Add popover (zh)
    "add.titlePlaceholder": "输入待办内容（支持 [[双链]]、标签）",
    "add.header": "新增待办",
    "add.rawHint": "Enter 添加 · Esc 关闭",
    "add.emptyBody": "请先输入待办内容",
    "add.time": "时刻",
    "add.dur": "预估(m)",
    "add.push": "固定 [>]",
    "add.submit": "添加",
    "postpone.placeholder": "推迟原因（默认：推迟至明天）",
    "postpone.confirm": "确认推迟",
    "done.endTime": "结束时刻",
    "done.durMins": "耗时(m)",
    "done.loopMins": "Loop(m)",
    "done.confirm": "确认 DONE",
    "preview.loading": "正在从 FastNoteSync 读取笔记…",
    "preview.copyPath": "复制路径",
    "preview.copied": "已复制",
    "filter.all": "全部",
    "filter.pending": "待办",
    "filter.doing": "进行中",
    "filter.cal": "日程 [<]",
    "filter.urgent": "紧急 [!]",
    "filter.done": "已完成",
    // # danger-approved: custom Day Planner theme-native calendar strings (zh)
    "cal.yesterday": "昨天",
    "cal.today": "今天",
    "cal.tomorrow": "明天",
    "cal.close": "收起",
    "cal.pickDate": "选择日记日期",
    "cal.prevYear": "上一年",
    "cal.nextYear": "下一年",
    "cal.prevMonth": "上一月",
    "cal.nextMonth": "下一月",
    "cal.chooseMonth": "点击切换年份与月份",
    // # danger-approved: add zh weekday badge prefix for trigger chip
    "cal.weekdays": "一,二,三,四,五,六,日",
    "cal.wkBadgePrefix": "周",
    "cal.months": "1月,2月,3月,4月,5月,6月,7月,8月,9月,10月,11月,12月",
    "cal.ymFormat": "{y}年 {m}月",
    "cal.todayHint": "今天",
    // # danger-approved: zh locale strings for Google Calendar drag-range, collapsible List mini-calendar, & recurring filter
    "cal.dragHint": "按住拖拽框选时段（最多31天）",
    "cal.rangeDays": "{n}天",
    "cal.rangeWeeks": "{n}周",
    "cal.maxClamped": "最多选择 31 天",
    "cal.singleDay": "单日",
    "cal.focusDay": "进入该日",
    "cal.calBadge": "日历",
    "cal.recurringBadge": "循环",
    "cal.calReadonlyHint": "来自 Stalwart 日历 · 该日尚未创建日记",
    "cal.noNoteCalHint": "该日期尚未创建日记 · 已展示日历行程",
    "cal.emptySkipped": "其余 {n} 天无待办或单次日程",
    "cal.emptySkippedRecHint": "已过滤 {m} 条循环日常",
    "cal.drawerToggle": "展开或收起迷你月历（支持拖拽框选多日）",
    "cal.preset3d": "3天",
    "cal.preset7d": "7天",
    "cal.preset14d": "14天",
    "cal.preset31d": "31天",
    "filter.hideRecurring": "已过滤循环",
    "filter.showRecurring": "含循环",
    // # danger-approved: zh locale strings for interactive Tag System & Tag Aggregation view
    "tag.all": "全部",
    "tag.back": "返回",
    "tag.toggle": "按标签聚合",
    "tag.jumpTitle": "点击聚合查看 #",
    "tag.scopeDay": "当日",
    "tag.scope7d": "近7天",
    "tag.scope14d": "近14天",
    "tag.empty": "当前范围内暂无 #{tag} 任务",
    "tag.emptyRecHint": "有 {n} 条循环任务已被过滤",
    "tag.showRecBtn": "显示循环",
    // # danger-approved: zh locale strings for standalone one-off CalDAV strong reminder, Axis micro-chip, & carry-over dedupe notice
    "cal.oneOffBadge": "单次提醒",
    "cal.axisOneOff": "日程",
    "cal.dedupedCarryHint": "已合并 {n} 条跨日顺延重复项",
    // # danger-approved: zh locale strings for unified Light+Dark Theme Accent switcher & native Sub-Todos
    "tools.darkTheme": "主题配色",
    "tools.darkThemeHint": "蓝 / 紫 / 青即时作用于浅色与深色模式",
    // # danger-approved: zh labels for Theme accent & independent Light/Dark Axis DOING style switchers
    "tools.darkThemeBlue": "冷雾蓝",
    "tools.darkThemeViolet": "星夜紫",
    "tools.darkThemeTeal": "经典青",
    // # danger-approved: zh 3-char labels for independent Light/Dark Axis DOING 3-way switcher (fits on one crisp row)
    "tools.axisDoingLight": "浅色轴",
    "tools.axisDoingDark": "深色轴",
    "tools.axisDoingHint": "独立配置浅色与深色模式下的时间轴 DOING 光晕样式（柔日光 / 落日金 / 琥珀灯）",
    "tools.axisDoingAura": "柔日光",
    "tools.axisDoingDusk": "落日金",
    "tools.axisDoingCopper": "琥珀灯",
    // # danger-approved: zh labels for Light Mode Axis DONE/TODO tone switcher (Tune A Graphite / Tune B Steel default / Tune C Smoked / Classic)
    "tools.axisLightTone": "浅色板",
    "tools.axisLightToneHint": "浅色模式时间轴已完成层次（A 深石墨 / B 雾钢灰默认 / C 烟青灰 / 原版，亮字清晰不反色）",
    "tools.axisLightToneGraphite": "石墨",
    "tools.axisLightToneSteel": "雾钢",
    "tools.axisLightToneSmoked": "烟青",
    "tools.axisLightToneClassic": "原版",
    // # danger-approved: zh labels for Dark Mode Axis DONE/TODO tone switcher (Pure Matte Slate default + instant Classic rollback)
    "tools.axisDarkTone": "暗色板",
    "tools.axisDarkToneHint": "深色模式时间轴已完成/待办暗色层次（炭黑板 / 曜石底 / 原版，随时一键切回）",
    "tools.axisDarkToneSlate": "炭黑板",
    "tools.axisDarkToneObsidian": "曜石底",
    "tools.axisDarkToneClassic": "原版",
    // # danger-approved: zh labels for 3-way Dark List style switcher (Aura default / Dusk / Accent)
    "tools.listDarkStyle": "深色清单",
    "tools.listDarkStyleHint": "深色模式清单卡片配色风格（星芒微光 / Dusk 暖晕 / 主题色统一染色）",
    "tools.listDarkStyleAura": "星芒微光",
    "tools.listDarkStyleDusk": "Dusk 暖晕",
    "tools.listDarkStyleAccent": "主题色",
    "sub.addPlaceholder": "添加子步骤…（回车写入 Obsidian）",
    "sub.allDoneHint": "{n} 项子步骤已全部勾选",
    "sub.completeParent": "打卡父任务 DONE",
    "sub.addAction": "添加子步骤",
    "sub.delete": "删除子步骤",
    "sub.hideDone": "折叠已完成 ({n})",
    "sub.showDone": "展开已完成 ({n})",
    "sub.moreCount": "还有 {n} 项未展开 · 点击查看全部",
  },
  en: {
    "tab.title": "Day Planner",
    "guide.title": "Day Planner",
    "guide.desc": "Live Obsidian Day Planner OG timeline & full task actions synced via FastNoteSync.",
    "header.btn": "Planner",
    "header.btnTitle": "Open Day Planner",
    "header.collapseTitle": "Collapse Day Planner",
    // # danger-approved: en strings for first-party Harness keyboard shortcuts
    "shortcut.toggle": "Toggle Day Planner",
    "shortcut.newTask": "Day Planner: New task",
    "shortcut.switchView": "Day Planner: Switch Axis / List",
    "shortcut.noSession": "Select a session first",
    "action.switchView": "Switch Axis / List",
    "view.timeline": "Axis",
    "view.list": "List",
    "action.today": "Today",
    "action.refresh": "Refresh",
    "action.add": "+ Add",
    "action.tools": "Tools",
    "action.reorderTime": "Sort by Time",
    "action.reorderSup": "Shortest First (sup)",
    "action.gatherUrgent": "Gather [!]",
    // # danger-approved: en locale strings for toggleable double-click inline edit, Form/Raw default (inline + add), & completion chime
    "action.globalFont": "Global STFangsong",
    "action.dblClickEdit": "Double-click edit",
    "action.dblClickEditHint": "Double-click any task card to edit inline",
    "action.defaultEditMode": "Default edit mode",
    "action.defaultEditModeHint": "Default Form or Raw mode for inline edit & + Add",
    "action.doneSound": "Completion chime",
    "action.doneSoundHint": "Play a crisp chime when marking DONE",
    "action.hideDone": "Hide Done",
    "action.showDone": "Show Done",
    "action.trackNow": "Track time",
    // # danger-approved: redesigned dual-tab Tools/Settings panel & Track time auto-recenter strings (en)
    "action.jumpNow": "Jump to now",
    "tools.tabOverview": "Overview",
    "tools.tabSettings": "Settings",
    // # danger-approved: decoupled FastNoteSync, CalDAV Calendar, & Reverse Reconciliation settings strings (en)
    "tools.tabSync": "Sync",
    "sync.secReconcile": "CalDAV Reverse Reconciliation",
    "sync.revEnable": "Reverse-reconcile CalDAV",
    "sync.revEnableHint": "Auto-mute/delete matching CalDAV event on [x] DONE or [-] cancel",
    "sync.revAllTodos": "Match regular daily-note todos",
    "sync.revAllTodosHint": "Reconcile any matching todo title, not only lines tagged with 📅 or [<]",
    "sync.revRunNow": "Reconcile date now",
    "sync.revRunning": "Reconciling…",
    "sync.secFns": "FastNoteSync",
    "sync.fnsEnable": "Enable FastNoteSync",
    "sync.fnsBaseUrl": "Primary URL",
    "sync.fnsFallbackUrl": "Fallback URL (optional)",
    "sync.fnsVault": "Vault",
    "sync.fnsDailyDir": "Daily Notes Directory",
    "sync.fnsToken": "Auth Token",
    "sync.secCaldav": "CalDAV Calendar",
    "sync.caldavEnable": "Enable CalDAV Calendar",
    "sync.caldavUrl": "CalDAV URL",
    "sync.caldavUser": "Username",
    "sync.caldavPass": "Password",
    "sync.caldavName": "Calendar name (optional)",
    "sync.secretKeep": "Configured (leave blank to keep)",
    "sync.secretEmpty": "Not configured",
    "sync.testBtn": "Test",
    "sync.testing": "Testing…",
    "sync.saveBtn": "Save Sync Settings",
    "sync.saving": "Saving…",
    "sync.savedToast": "✓ Sync & CalDAV settings saved",
    "sync.clearSecret": "Clear",
    "tools.secActions": "Quick Actions",
    // # danger-approved: add concise labels for 3-tile Quick Actions & unified View group (en)
    "tools.secView": "View",
    "tools.hideDoneHint": "Collapse completed cards to focus on open tasks",
    "tools.actByTime": "By Time",
    "tools.actShortest": "Shortest",
    "tools.actGather": "Gather [!]",
    "tools.secZoom": "Scale",
    "tools.secTracking": "Time Tracking",
    "tools.secEditing": "Editing",
    "tools.secAppearance": "Appearance & Sound",
    "tools.trackHint": "Follow the live NOW line automatically",
    "tools.trackDelay": "Auto recenter",
    "tools.trackDelayHint": "Return to NOW after scrolling away",
    // # danger-approved: add i18n keys for manual & custom Xm Ys Track time delay (en)
    "tools.trackDelayOff": "Off",
    "tools.trackDelayCustom": "Custom",
    "tools.globalFontHint": "Use STFangsong font across Harness",
    "action.menu": "Actions",
    "edit.inlineTitle": "Inline Edit",
    "edit.formMode": "Form",
    "edit.rawMode": "Raw",
    "edit.time": "Time",
    "edit.sup": "Est",
    "edit.contentPlaceholder": "Task text (supports [[wikilinks]])",
    "edit.rawPlaceholder": "- [ ] HH:MM TODO task <sup>15m</sup>",
    "edit.embedPreview": "Embed",
    "edit.openPreview": "Open note",
    "edit.hint": "Enter save · Esc close",
    "edit.unchanged": "No changes",
    "edit.invalidLine": "Task line must start with - [ ]",
    "status.now": "Now",
    "status.next": "Next",
    "status.inMins": "in {m}m",
    "status.items": "Items",
    "status.time": "Time",
    "status.eta": "ETA {t}",
    "empty.noNote": "No daily note found for this date",
    "empty.noTasks": "No tasks match the current view",
    "task.done": "Mark DONE",
    "task.customDone": "Custom DONE",
    "task.reopen": "Reopen",
    "task.doing": "Start DOING",
    "task.postpone": "Postpone",
    "task.edit": "Edit line",
    "task.save": "Save",
    "task.cancel": "Cancel",
    "task.statusLabel": "Marker:",
    "marker.todo": "[ ] Todo",
    "marker.doing": "[/] Doing",
    "marker.urgent": "[!] Urgent",
    "marker.cal": "[<] Cal",
    "marker.pushed": "[>] Pushed",
    "marker.done": "[x] Done",
    "marker.cancel": "[-] Cancel",
    // # danger-approved: add Raw mode locale keys for + Add popover (en)
    "add.titlePlaceholder": "Task title (supports [[wikilinks]])",
    "add.header": "New task",
    "add.rawHint": "Enter add · Esc close",
    "add.emptyBody": "Please enter a task title",
    "add.time": "Time",
    "add.dur": "Est(m)",
    "add.push": "Push [>]",
    "add.submit": "Add",
    "postpone.placeholder": "Reason (default: tomorrow)",
    "postpone.confirm": "Postpone",
    "done.endTime": "End HH:MM",
    "done.durMins": "Dur(m)",
    "done.loopMins": "Loop(m)",
    "done.confirm": "Complete",
    "preview.loading": "Loading note from FastNoteSync…",
    "preview.copyPath": "Copy path",
    "preview.copied": "Copied",
    "filter.all": "All",
    "filter.pending": "Open",
    "filter.doing": "Doing",
    "filter.cal": "Cal [<]",
    "filter.urgent": "Urgent [!]",
    "filter.done": "Done",
    // # danger-approved: custom Day Planner theme-native calendar strings (en)
    "cal.yesterday": "Yesterday",
    "cal.today": "Today",
    "cal.tomorrow": "Tomorrow",
    "cal.close": "Close",
    "cal.pickDate": "Select daily note date",
    "cal.prevYear": "Previous year",
    "cal.nextYear": "Next year",
    "cal.prevMonth": "Previous month",
    "cal.nextMonth": "Next month",
    "cal.chooseMonth": "Switch month or year",
    // # danger-approved: add en weekday badge prefix for trigger chip
    "cal.weekdays": "Mo,Tu,We,Th,Fr,Sa,Su",
    "cal.wkBadgePrefix": "",
    "cal.months": "Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec",
    "cal.ymFormat": "{mName} {y}",
    "cal.todayHint": "Today",
    // # danger-approved: en locale strings for Google Calendar drag-range, collapsible List mini-calendar, & recurring filter
    "cal.dragHint": "Drag across days (up to 31d)",
    "cal.rangeDays": "{n}d",
    "cal.rangeWeeks": "{n}w",
    "cal.maxClamped": "Max 31 days",
    "cal.singleDay": "1 day",
    "cal.focusDay": "Open day",
    "cal.calBadge": "Cal",
    "cal.recurringBadge": "Recur",
    "cal.calReadonlyHint": "From Stalwart CalDAV · daily note not yet created",
    "cal.noNoteCalHint": "No daily note yet · showing CalDAV schedule",
    "cal.emptySkipped": "{n} other day(s) have no tasks or one-off events",
    "cal.emptySkippedRecHint": "{m} recurring filtered",
    "cal.drawerToggle": "Toggle mini calendar (drag to select date range)",
    "cal.preset3d": "3d",
    "cal.preset7d": "7d",
    "cal.preset14d": "14d",
    "cal.preset31d": "31d",
    "filter.hideRecurring": "No recurring",
    "filter.showRecurring": "Recurring",
    // # danger-approved: en locale strings for interactive Tag System & Tag Aggregation view
    "tag.all": "All",
    "tag.back": "Back",
    "tag.toggle": "Tag aggregation",
    "tag.jumpTitle": "Aggregate tag #",
    "tag.scopeDay": "Day",
    "tag.scope7d": "7d",
    "tag.scope14d": "14d",
    "tag.empty": "No #{tag} tasks in this range",
    "tag.emptyRecHint": "{n} recurring task(s) hidden",
    "tag.showRecBtn": "Show recurring",
    // # danger-approved: en locale strings for standalone one-off CalDAV strong reminder, Axis micro-chip, & carry-over dedupe notice
    "cal.oneOffBadge": "One-off",
    "cal.axisOneOff": "Event",
    "cal.dedupedCarryHint": "{n} carry-over duplicate(s) merged",
    // # danger-approved: en locale strings for unified Light+Dark Theme Accent switcher & native Sub-Todos
    "tools.darkTheme": "Theme accent",
    "tools.darkThemeHint": "Applies immediately in both Light & Dark modes",
    // # danger-approved: en labels for Theme accent & independent Light/Dark Axis DOING style switchers
    "tools.darkThemeBlue": "Blue",
    "tools.darkThemeViolet": "Violet",
    "tools.darkThemeTeal": "Teal",
    // # danger-approved: en concise labels for independent Light/Dark Axis DOING 3-way switcher
    "tools.axisDoingLight": "Light Axis",
    "tools.axisDoingDark": "Dark Axis",
    "tools.axisDoingHint": "Configure Light & Dark Axis DOING glow independently (Aura / Dusk / Amber)",
    "tools.axisDoingAura": "Aura",
    "tools.axisDoingDusk": "Dusk",
    "tools.axisDoingCopper": "Amber",
    // # danger-approved: en labels for Light Mode Axis DONE/TODO tone switcher (Graphite A / Steel B default / Smoked C / Classic)
    "tools.axisLightTone": "Light Tone",
    "tools.axisLightToneHint": "Light Mode Axis DONE preset (Graphite A / Steel B default / Smoked C / Classic rollback)",
    "tools.axisLightToneGraphite": "Graphite",
    "tools.axisLightToneSteel": "Steel",
    "tools.axisLightToneSmoked": "Smoked",
    "tools.axisLightToneClassic": "Classic",
    // # danger-approved: en labels for Dark Mode Axis DONE/TODO tone switcher (Plan B Matte Slate + Rail default + instant Classic rollback)
    "tools.axisDarkTone": "Dark Tone",
    "tools.axisDarkToneHint": "Dark Mode Axis DONE/TODO contrast preset (Slate Rail Plan B / Obsidian / Classic rollback)",
    "tools.axisDarkToneSlate": "Slate",
    "tools.axisDarkToneObsidian": "Obsidian",
    "tools.axisDarkToneClassic": "Classic",
    // # danger-approved: en labels for 3-way Dark List style switcher (Aura default / Dusk / Accent)
    "tools.listDarkStyle": "Dark List",
    "tools.listDarkStyleHint": "Dark Mode List card palette preset (Axis Aura / Dusk / Accent)",
    "tools.listDarkStyleAura": "Aura",
    "tools.listDarkStyleDusk": "Dusk",
    "tools.listDarkStyleAccent": "Accent",
    "sub.addPlaceholder": "Add a step… (Enter to save)",
    "sub.allDoneHint": "All {n} steps checked",
    "sub.completeParent": "Mark DONE",
    "sub.addAction": "Add step",
    "sub.delete": "Delete step",
    "sub.hideDone": "Hide done ({n})",
    "sub.showDone": "Show {n} completed",
    "sub.moreCount": "+{n} more steps · click to expand",
  },
  // # danger-approved: zh-TW / ja strings for 3-way Dark List style switcher
  "zh-TW": {
    "tools.listDarkStyle": "深色清單",
    "tools.listDarkStyleHint": "深色模式清單卡片配色風格（星芒微光 / Dusk 暖暈 / 主題色統一染色）",
    "tools.listDarkStyleAura": "星芒微光",
    "tools.listDarkStyleDusk": "Dusk 暖暈",
    "tools.listDarkStyleAccent": "主題色",
  },
  ja: {
    "tools.listDarkStyle": "ダークリスト",
    "tools.listDarkStyleHint": "ダークモードのリストカード配色スタイル（オーラ / ダスク / テーマカラー）",
    "tools.listDarkStyleAura": "オーラ",
    "tools.listDarkStyleDusk": "ダスク",
    "tools.listDarkStyleAccent": "テーマ",
  },
};

// # danger-approved: SubTodoItem model for native indented Markdown checklist steps under a parent task
interface SubTodoItem {
  index: number;
  line: number;
  indent: string;
  status: string;
  done: boolean;
  cancelled?: boolean;
  text: string;
  rawLine: string;
  displayHtml: string;
  displayText: string;
}

// # danger-approved: extend PlanItem & PlanPayload for multi-day CalDAV + Obsidian range fusion, unified tags, canonicalKey dedupe, & subtodos
interface PlanItem {
  date?: string;
  source?: "note" | "caldav";
  isRecurring?: boolean;
  isAllDay?: boolean;
  caldavUid?: string;
  canonicalKey?: string;
  line: number;
  rawLine: string;
  rawBlock: string;
  section: string;
  tags?: string[];
  status: string;
  statusWord: string;
  rawTime: string;
  endTime: string | null;
  startMins: number;
  supLabel: string;
  subLabel: string;
  supMins: number;
  subMins: number;
  durationMins: number;
  isBreak: boolean;
  isEnd: boolean;
  isPast: boolean;
  isCurrent: boolean;
  isLoopEligible: boolean;
  hasCaldav: boolean;
  hasEmbed: boolean;
  hasAnchor: boolean;
  text: string;
  displayHtml: string;
  displayText: string;
  auditLines: string[];
  subtodos?: SubTodoItem[];
}

interface UiPlanItem extends PlanItem {
  uiId: string;
}

// # danger-approved: extend OptimisticPatch & add TaskLineDraft interface
interface OptimisticPatch {
  status: string;
  statusWord: string;
  rawTime?: string;
  startMins?: number;
  endTime?: string | null;
  supMins?: number;
  supLabel?: string;
  subMins?: number;
  subLabel?: string;
  displayHtml?: string;
  displayText?: string;
  rawLine?: string;
}

interface TaskLineDraft {
  ok: boolean;
  indent: string;
  status: string;
  time: string;
  endTime: string;
  subChunk: string;
  body: string;
  sup: string;
  anchor: string;
}

interface ExitingPin {
  frozenTier: number;
  frozenStartMins: number;
  frozenLine: number;
  phase: "celebrating" | "collapsing";
  kind: "done" | "reopen" | "move";
}

interface PlanPayload {
  ok: boolean;
  unchanged?: boolean;
  contentHash?: string;
  hasNote?: boolean;
  exists: boolean;
  date: string;
  today: string;
  isToday: boolean;
  nowHhmm: string;
  nowMins: number;
  sourcePath: string;
  frontmatter: Record<string, string>;
  items: PlanItem[];
  calOneOffDates?: string[];
  progress: {
    doneCount: number;
    totalCount: number;
    itemsPct: number;
    doneMins: number;
    actualMins: number;
    remainingMins: number;
    totalPlanMins: number;
    timePct: number;
    etaHhmm: string;
    counts: {
      done: number;
      doing: number;
      cal: number;
      urgent: number;
      pushed: number;
      todo: number;
      other: number;
    };
  };
  current: { line: number; rawTime: string; startMins: number; displayText: string; status: string } | null;
  next: { line: number; rawTime: string; startMins: number; displayText: string; minsUntil: number } | null;
  message?: string;
  error?: string;
}

// # danger-approved: multi-day range payload types (1..31 days)
interface RangeDayPayload {
  date: string;
  today: string;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  hasNote: boolean;
  exists: boolean;
  sourcePath: string;
  items: PlanItem[];
  progress: PlanPayload["progress"];
}

interface RangePayload {
  ok: boolean;
  startDate: string;
  endDate: string;
  dayCount: number;
  clamped?: boolean;
  today: string;
  nowHhmm: string;
  nowMins: number;
  caldavOk: boolean;
  caldavError?: string | null;
  calOneOffDates?: string[];
  days: RangeDayPayload[];
  error?: string;
}

interface NotePreviewPayload {
  ok: boolean;
  path: string;
  title: string;
  subpath: string;
  highlightLine: number | null;
  content: string;
  error?: string;
}

const CSS = `
@font-face {
  font-family: "STFangsong";
  src: url("api/dsh-day-planner/font/stfangsong.woff2") format("woff2");
  font-weight: normal;
  font-style: normal;
  font-display: swap;
}
/* # danger-approved: disable Chromium viewport horizontal overscroll Back/Forward swipe gesture */
html, body {
  overscroll-behavior-x: none;
}
.dp-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--dsw-alias-label-primary, #1f2328);
  background: var(--dsw-alias-bg-base, #ffffff);
  font-family: "STFangsong", Georgia, "Noto Serif CJK SC", "Songti SC", serif;
  font-size: 14px;
  -webkit-font-smoothing: antialiased;
  position: relative;
  overscroll-behavior-x: none;
}
/* # danger-approved: allow clicking inside Day Planner to focus right-sidebar pane cleanly without focus ring */
.dp-root:focus {
  outline: none;
}
/* # danger-approved: include textarea font inheritance & toggle switch + inline editor styles */
.dp-root input, .dp-root button, .dp-root select, .dp-root textarea {
  font-family: inherit;
}
@keyframes dpFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes dpPopIn {
  from { opacity: 0; transform: translateY(-8px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes dpExpandIn {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes dpSheetUp {
  from { opacity: 0; transform: translateY(24px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes dpToastUp {
  from { opacity: 0; transform: translate(-50%, 10px) scale(0.96); }
  to { opacity: 1; transform: translate(-50%, 0) scale(1); }
}
/* # danger-approved: smooth completion keyframes */
@keyframes dpCardFlash {
  0% { box-shadow: 0 0 0 0 rgba(0, 129, 131, 0.75); }
  40% { box-shadow: 0 0 0 5px rgba(0, 129, 131, 0.38); }
  100% { box-shadow: 0 0 0 0 rgba(0, 129, 131, 0); }
}
@keyframes dpCheckBounce {
  0% { transform: scale(0.84); }
  45% { transform: scale(1.16); }
  75% { transform: scale(0.96); }
  100% { transform: scale(1); }
}
@keyframes dpCheckDraw {
  0% { stroke-dashoffset: 18; opacity: 0.4; }
  100% { stroke-dashoffset: 0; opacity: 1; }
}
@keyframes dpCheckRing {
  0% { box-shadow: 0 0 0 0 rgba(22, 163, 74, 0.52); }
  100% { box-shadow: 0 0 0 9px rgba(22, 163, 74, 0); }
}
@keyframes dpDotRing {
  0% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.72); }
  100% { box-shadow: 0 0 0 9px rgba(255, 255, 255, 0); }
}
@keyframes dpCardEnter {
  from { opacity: 0; transform: translateY(-4px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
/* # danger-approved: Plan D sync spin/halo + Plan E axis spine pulse & bead commit ripple keyframes */
@keyframes dpRefreshSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@keyframes dpSyncHalo {
  0%, 100% { opacity: 0.40; transform: scale(0.94); }
  50% { opacity: 0.94; transform: scale(1.10); }
}
@keyframes dpSpineCommitBeam {
  0% { opacity: 0; transform: translate(-50%, -50%) scaleY(0.16); }
  22% { opacity: 0.96; transform: translate(-50%, -50%) scaleY(0.88); }
  56% { opacity: 0.58; transform: translate(-50%, -50%) scaleY(1.12); }
  100% { opacity: 0; transform: translate(-50%, -50%) scaleY(1.24); }
}
@keyframes dpBeadCommitRipple {
  0% { opacity: 0.92; transform: translate(-50%, -50%) scale(1.0); }
  38% { opacity: 0.62; transform: translate(-50%, -50%) scale(1.78); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(2.28); }
}
@keyframes dpHairlineGlint {
  0% { transform: translateX(-110%); opacity: 0; }
  20% { opacity: 0.95; }
  80% { opacity: 0.85; }
  100% { transform: translateX(260%); opacity: 0; }
}
@keyframes dpListCommitRipple {
  0% { opacity: 0.88; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.68); }
}
.dp-card-flash {
  animation: dpCardFlash 1.4s ease-out 1;
}
.dp-topbar {
  flex: none;
  height: 38px;
  padding: 0 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.18));
  background: var(--dsw-alias-bg-base, #ffffff);
  display: flex;
  align-items: center;
  gap: 5px;
  position: relative;
  z-index: 20;
}
.dp-top-prog-hairline {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--dsw-alias-border-l1, rgba(128,128,128,0.14));
  pointer-events: none;
  overflow: hidden;
}
.dp-top-prog-fill {
  height: 100%;
  background: linear-gradient(90deg, #008183, #4d194d);
  transition: width 0.25s ease;
}
.dp-top-prog-glint {
  position: absolute;
  top: 0;
  left: 0;
  width: 42%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(45, 212, 191, 0.92) 48%, rgba(255, 255, 255, 0.95) 66%, transparent);
  box-shadow: 0 0 8px rgba(45, 212, 191, 0.72);
  animation: dpHairlineGlint 0.68s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  pointer-events: none;
}
.dp-refresh-btn {
  transition: color 0.24s ease, border-color 0.24s ease, background-color 0.24s ease;
}
.dp-refresh-btn .dp-refresh-glyph {
  display: inline-block;
  line-height: 1;
  transform-origin: center center;
}
.dp-refresh-btn.is-syncing {
  border-color: rgba(0, 129, 131, 0.42);
  background: rgba(0, 129, 131, 0.08);
  color: #008183;
}
body[data-ds-dark-theme] .dp-refresh-btn.is-syncing {
  border-color: rgba(45, 212, 191, 0.38);
  background: rgba(45, 212, 191, 0.12);
  color: #2dd4bf;
}
.dp-refresh-btn.is-syncing .dp-refresh-glyph {
  animation: dpRefreshSpin 0.95s linear infinite;
}
/* # danger-approved: prevent narrow-sidebar topbar overflow so menu button never clips in range mode */
.dp-top-date-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-primary, inherit);
  background: transparent;
  border: none;
  padding: 2px 4px;
  border-radius: 5px;
  cursor: pointer;
  white-space: nowrap;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 0 1 auto;
}
.dp-top-date-pill:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
}
.dp-top-stat {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary, #6b7280);
  white-space: nowrap;
  flex: none;
  transition: color 0.36s ease;
}
.dp-top-stat.is-bumped {
  color: #0f766e;
}
body[data-ds-dark-theme] .dp-top-stat.is-bumped {
  color: #2dd4bf;
}
/* # danger-approved: allow scrolling dp-scrim on compact viewports so floating calendar never clips */
.dp-scrim {
  position: absolute;
  top: 38px;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 24;
  background: rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(2px);
  animation: dpFadeIn 0.16s ease-out both;
  padding: 8px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  pointer-events: auto;
}
.dp-dir-popover {
  padding: 12px;
  background: var(--dsw-alias-bg-base, #ffffff);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
  border-radius: 12px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 10px;
  transform-origin: top right;
  animation: dpPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.dp-dir-card {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.06));
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.16));
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.dp-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  width: 100%;
}
.dp-grid-2 > .dp-btn {
  width: 100%;
  height: 26px;
  justify-content: center;
}
.dp-zoom-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  font-size: 12px;
  padding-top: 2px;
}
.dp-zoom-row input[type="range"] {
  flex: 1;
  min-width: 0;
  accent-color: #008183;
}
.dp-toggle-chip {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.25));
  background: var(--dsw-alias-bg-layer-2, transparent);
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
}
.dp-toggle-chip.on {
  border-color: #008183;
  color: #008183;
  background: rgba(0, 129, 131, 0.1);
}
.dp-dir-sec-label {
  font-size: 11px;
  opacity: 0.65;
  margin-bottom: 2px;
}
.dp-row-full {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  width: 100%;
  min-width: 0;
}
.dp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 7px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.25));
  background: var(--dsw-alias-bg-layer-2, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  flex: none;
  transition: background-color 0.12s, border-color 0.12s;
}
.dp-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
}
.dp-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.dp-btn-icon {
  width: 24px;
  padding: 0;
}
.dp-btn-primary {
  background: #008183;
  border-color: #008183;
  color: #ffffff;
}
.dp-btn-primary:hover:not(:disabled) {
  filter: brightness(1.08);
  background: #008183;
}
.dp-btn-active {
  border-color: #008183;
  color: #008183;
  background: rgba(0, 129, 131, 0.1);
}
/* # danger-approved: lift active button teal legibility in dark theme */
body[data-ds-dark-theme] .dp-btn-active {
  border-color: rgba(45, 212, 191, 0.55);
  color: #5eead4;
  background: rgba(0, 129, 131, 0.16);
}
.dp-btn-xs {
  height: 22px;
  padding: 0 7px;
  font-size: 11px;
}
.dp-date-input {
  height: 24px;
  padding: 0 5px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.25));
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 11.5px;
  font-family: "STFangsong", ui-monospace, SFMono-Regular, Menlo, monospace;
  min-width: 110px;
  flex: 0 0 auto;
  color-scheme: light;
}
body[data-ds-dark-theme] .dp-date-input {
  color-scheme: dark;
}
/* # danger-approved: theme-native in-flow Day Planner calendar matching exact Harness dark/light tokens & flat #008183 accent */
.dp-date-picker-wrap {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dp-date-trigger {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.25));
  background: var(--dsw-alias-bg-layer-2, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}
.dp-date-trigger:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
  border-color: rgba(0, 129, 131, 0.45);
}
.dp-date-trigger.open {
  border-color: #008183;
  background: rgba(0, 129, 131, 0.08);
}
.dp-date-trigger-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}
.dp-date-trigger-icon {
  color: #008183;
  display: inline-flex;
  align-items: center;
  flex: none;
}
body[data-ds-dark-theme] .dp-date-trigger-icon {
  color: #2dd4bf;
}
.dp-date-trigger-wk {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary, #6b7280);
  padding: 0 4px;
  border-radius: 4px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
}
.dp-date-trigger-caret {
  font-size: 10px;
  color: var(--dsw-alias-label-secondary, #6b7280);
  flex: none;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), color 0.14s ease;
}
.dp-date-trigger.open .dp-date-trigger-caret {
  transform: rotate(180deg);
  color: #008183;
}
body[data-ds-dark-theme] .dp-date-trigger.open .dp-date-trigger-caret {
  color: #2dd4bf;
}
.dp-cal-card {
  width: 100%;
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary, #0f1115);
  animation: dpExpandIn 0.16s cubic-bezier(0.16, 1, 0.3, 1) both;
  user-select: none;
}
.dp-cal-body {
  padding: 8px 9px 7px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.dp-cal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.dp-cal-ym-btn {
  height: 24px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.01em;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}
.dp-cal-ym-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
}
.dp-cal-nav-grp {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.dp-cal-nav {
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.dp-cal-nav:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
  color: var(--dsw-alias-label-primary, inherit);
}
.dp-cal-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  padding: 1px 0 3px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14));
}
.dp-cal-wk {
  text-align: center;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary, #81858c);
}
.dp-cal-wk.is-wknd {
  opacity: 0.72;
}
/* # danger-approved: Google Calendar-style drag-range contiguous capsule grid + smooth List range transitions */
.dp-cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  column-gap: 0;
  row-gap: 3px;
  justify-items: stretch;
  padding: 2px 0 1px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.dp-cal-grid.is-dragging {
  cursor: grabbing;
}
.dp-cal-cell {
  position: relative;
  width: 100%;
  height: 29px;
  padding: 0;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-primary, #0f1115);
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.11s ease, border-color 0.11s ease, color 0.11s ease, border-radius 0.11s ease;
}
.dp-cal-num {
  position: relative;
  z-index: 1;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.13s ease, color 0.13s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.13s ease;
}
.dp-cal-cell:hover:not(.is-selected):not(.in-range) .dp-cal-num {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.14));
}
.dp-cal-cell.is-out {
  color: var(--dsw-alias-label-tertiary, #81858c);
  opacity: 0.38;
  font-weight: 400;
}
.dp-cal-cell.is-out:hover,
.dp-cal-cell.is-out.in-range {
  opacity: 0.88;
}
.dp-cal-cell.is-today:not(.is-selected):not(.in-range) .dp-cal-num {
  box-shadow: inset 0 0 0 1.4px rgba(0, 129, 131, 0.65);
  background: rgba(0, 129, 131, 0.1);
  color: #008183;
  font-weight: 700;
}
body[data-ds-dark-theme] .dp-cal-cell.is-today:not(.is-selected):not(.in-range) .dp-cal-num {
  box-shadow: inset 0 0 0 1.4px rgba(45, 212, 191, 0.6);
  background: rgba(0, 129, 131, 0.2);
  color: #5eead4;
}
.dp-cal-cell.is-selected:not(.in-range) .dp-cal-num {
  background: #008183;
  color: #ffffff;
  font-weight: 700;
}
.dp-cal-cell.is-selected:not(.in-range):hover .dp-cal-num {
  background: #007072;
}
/* Continuous Google Calendar-like range pill across cells */
.dp-cal-cell.in-range {
  background: rgba(0, 129, 131, 0.18);
  border-color: transparent;
  border-radius: 0;
  color: #005b5d;
  font-weight: 600;
}
body[data-ds-dark-theme] .dp-cal-cell.in-range {
  background: rgba(20, 148, 150, 0.3);
  color: #ccfbf1;
}
.dp-cal-cell.in-range.is-cap-left {
  border-top-left-radius: 999px;
  border-bottom-left-radius: 999px;
}
.dp-cal-cell.in-range.is-cap-right {
  border-top-right-radius: 999px;
  border-bottom-right-radius: 999px;
}
.dp-cal-cell.in-range.is-range-endcap .dp-cal-num {
  background: #008183;
  color: #ffffff;
  font-weight: 700;
  box-shadow: 0 1px 4px rgba(0, 129, 131, 0.32);
}
.dp-cal-grid.is-dragging .dp-cal-cell.in-range.is-range-endcap .dp-cal-num {
  transform: scale(1.06);
}
/* Keep Today unmistakably visible even inside a dragged range (like Google Calendar) */
.dp-cal-cell.in-range.is-today .dp-cal-num {
  background: #0f766e;
  color: #ffffff;
  font-weight: 700;
  box-shadow: 0 0 0 1.5px var(--dsw-alias-bg-layer-1, #ffffff), 0 0 0 2.8px rgba(0, 129, 131, 0.72);
}
body[data-ds-dark-theme] .dp-cal-cell.in-range.is-today .dp-cal-num {
  background: #5eead4;
  color: #042f2e;
  box-shadow: 0 0 0 1.5px var(--dsw-alias-bg-layer-1, #181a1f), 0 0 0 2.8px rgba(94, 234, 212, 0.7);
}
.dp-cal-cell.has-dot .dp-cal-num {
  padding-bottom: 2px;
}
.dp-cal-dot {
  position: absolute;
  bottom: 2px;
  left: 50%;
  transform: translateX(-50%);
  width: 3.5px;
  height: 3.5px;
  border-radius: 50%;
  background: #008183;
  z-index: 2;
  pointer-events: none;
}
body[data-ds-dark-theme] .dp-cal-dot {
  background: #5eead4;
}
/* # danger-approved: align default Teal one-off calendar dot with theme accent (zero stray amber) */
.dp-cal-dot.is-cal-oneoff {
  background: #008183;
}
body[data-ds-dark-theme] .dp-cal-dot.is-cal-oneoff {
  background: #2dd4bf;
}
.dp-cal-dot.is-muted {
  opacity: 0.45;
}
.dp-cal-cell.is-selected .dp-cal-dot,
.dp-cal-cell.is-range-endcap .dp-cal-dot {
  background: rgba(255, 255, 255, 0.88);
}
.dp-cal-drag-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 20px;
  padding: 2px 4px 0;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.dp-cal-drag-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(0, 129, 131, 0.12);
  color: #008183;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
body[data-ds-dark-theme] .dp-cal-drag-pill {
  background: rgba(45, 212, 191, 0.16);
  color: #5eead4;
}
.dp-cal-drag-pill.is-clamped {
  background: rgba(217, 119, 6, 0.15);
  color: #b45309;
}
body[data-ds-dark-theme] .dp-cal-drag-pill.is-clamped {
  background: rgba(251, 191, 36, 0.16);
  color: #fcd34d;
}
.dp-cal-presets {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
}
.dp-cal-preset-btn {
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.2));
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 10.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.dp-cal-preset-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
  color: var(--dsw-alias-label-primary, inherit);
}
.dp-cal-preset-btn.on {
  border-color: #008183;
  background: rgba(0, 129, 131, 0.14);
  color: #008183;
  font-weight: 600;
}
body[data-ds-dark-theme] .dp-cal-preset-btn.on {
  border-color: rgba(45, 212, 191, 0.52);
  background: rgba(0, 129, 131, 0.22);
  color: #5eead4;
}
/* # danger-approved: Microsoft To Do-inspired calm matte dock bar + flush opaque day-pill headers + Axis teal accent */
.dp-list-cal-dock {
  position: relative;
  flex: none;
  border-bottom: 1px solid rgba(128, 128, 128, 0.12);
  background: #f4f6f7;
  z-index: 6;
}
body[data-ds-dark-theme] .dp-list-cal-dock {
  background: #1b1c1f;
  border-bottom-color: rgba(255, 255, 255, 0.06);
}
.dp-list-cal-bar {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 6px 10px 5px;
  min-height: 36px;
  box-sizing: border-box;
}
.dp-list-cal-toggle {
  flex: 1;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  border-radius: 7px;
  border: none;
  background: rgba(128, 128, 128, 0.08);
  color: var(--dsw-alias-label-primary, inherit);
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
body[data-ds-dark-theme] .dp-list-cal-toggle {
  background: rgba(255, 255, 255, 0.055);
}
.dp-list-cal-toggle:hover {
  background: rgba(128, 128, 128, 0.14);
}
body[data-ds-dark-theme] .dp-list-cal-toggle:hover {
  background: rgba(255, 255, 255, 0.095);
}
.dp-list-cal-toggle.open,
.dp-list-cal-toggle.has-range {
  background: rgba(0, 129, 131, 0.11);
}
body[data-ds-dark-theme] .dp-list-cal-toggle.open,
body[data-ds-dark-theme] .dp-list-cal-toggle.has-range {
  background: rgba(0, 168, 150, 0.15);
}
.dp-dock-ghost-btn {
  height: 26px;
  min-width: 24px;
  padding: 0 6px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  white-space: nowrap;
  flex: none;
  transition: background-color 0.13s ease, color 0.13s ease;
}
.dp-dock-ghost-btn:hover:not(:disabled) {
  background: rgba(128, 128, 128, 0.13);
  color: var(--dsw-alias-label-primary, inherit);
}
body[data-ds-dark-theme] .dp-dock-ghost-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.08);
}
.dp-dock-ghost-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.dp-dock-ghost-btn.accent {
  color: #008183;
  font-weight: 600;
}
body[data-ds-dark-theme] .dp-dock-ghost-btn.accent {
  color: #2dd4bf;
}
.dp-list-cal-toggle-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.dp-list-cal-span-badge {
  font-size: 10.5px;
  font-weight: 600;
  padding: 0 6px;
  line-height: 17px;
  border-radius: 999px;
  background: #008183;
  color: #ffffff;
  flex: none;
}
body[data-ds-dark-theme] .dp-list-cal-span-badge {
  background: #009799;
  color: #f0fdfa;
}
.dp-list-cal-caret {
  font-size: 10px;
  color: var(--dsw-alias-label-secondary, #6b7280);
  flex: none;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), color 0.14s ease;
}
.dp-list-cal-toggle.open .dp-list-cal-caret {
  transform: rotate(180deg);
  color: #008183;
}
body[data-ds-dark-theme] .dp-list-cal-toggle.open .dp-list-cal-caret {
  color: #2dd4bf;
}
.dp-list-cal-drawer {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
}
.dp-list-cal-drawer.is-open {
  grid-template-rows: 1fr;
  opacity: 1;
}
.dp-list-cal-drawer-inner {
  min-height: 0;
  overflow: hidden;
}
.dp-list-cal-drawer-pad {
  padding: 2px 10px 10px;
}
.dp-list-cal-drawer-pad .dp-cal-card {
  animation: none;
}
@keyframes dpRangeShimmer {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(320%); }
}
.dp-range-shimmer-track {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  overflow: hidden;
  pointer-events: none;
}
.dp-range-shimmer-bar {
  width: 34%;
  height: 100%;
  background: linear-gradient(90deg, transparent, #008183 45%, #2dd4bf 70%, transparent);
  animation: dpRangeShimmer 0.9s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
/* Direction-aware smooth List range transition keyframes */
@keyframes dpRangeSlideFromRight {
  from { opacity: 0; transform: translate3d(20px, 0, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes dpRangeSlideFromLeft {
  from { opacity: 0; transform: translate3d(-20px, 0, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes dpRangeGlideIn {
  from { opacity: 0; transform: translate3d(0, 7px, 0) scale(0.992); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes dpDaySectionIn {
  from { opacity: 0; transform: translate3d(0, 6px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
.dp-list-stage {
  transition: opacity 0.16s ease;
  will-change: opacity, transform;
}
.dp-list-stage.is-loading {
  opacity: 0.56;
}
.dp-list-anim.dir-right {
  animation: dpRangeSlideFromRight 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dp-list-anim.dir-left {
  animation: dpRangeSlideFromLeft 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dp-list-anim.dir-expand {
  animation: dpRangeGlideIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}
/* Multi-day grouped sections in List — opaque Microsoft To Do-style sticky canvas bar + pill chip */
.dp-day-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-bottom: 14px;
  animation: dpDaySectionIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dp-day-group-head {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px 6px;
  margin: 0 -10px 2px;
  background: #f4f6f7;
}
body[data-ds-dark-theme] .dp-day-group-head {
  background: #1b1c1f;
}
.dp-day-pill-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--dsw-alias-label-primary, #1f2328);
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}
body[data-ds-dark-theme] .dp-day-pill-chip {
  background: #27282c;
  color: #e4e5e9;
}
.dp-day-group-head.is-today .dp-day-pill-chip {
  background: rgba(0, 129, 131, 0.14);
  color: #006f71;
}
body[data-ds-dark-theme] .dp-day-group-head.is-today .dp-day-pill-chip {
  background: rgba(0, 168, 150, 0.18);
  color: #5eead4;
}
.dp-day-group-wk {
  font-size: 11px;
  font-weight: 400;
  opacity: 0.72;
}
.dp-day-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 999px;
  line-height: 1.25;
}
.dp-day-tag.is-today {
  background: #008183;
  color: #ffffff;
}
.dp-day-tag.is-cal-only {
  background: rgba(0, 129, 131, 0.12);
  color: #007375;
}
body[data-ds-dark-theme] .dp-day-tag.is-cal-only {
  background: rgba(45, 212, 191, 0.14);
  color: #5eead4;
}
.dp-day-group-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
.dp-day-group-stat {
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, #8a8d96);
  font-variant-numeric: tabular-nums;
}
.dp-day-focus-btn {
  height: 22px;
  padding: 0 7px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.dp-day-focus-btn:hover {
  background: rgba(0, 129, 131, 0.11);
  color: #008183;
}
body[data-ds-dark-theme] .dp-day-focus-btn:hover {
  background: rgba(45, 212, 191, 0.14);
  color: #5eead4;
}
/* Projected CalDAV card — subtle matte teal wash matching Microsoft To Do calm aesthetic */
.dp-list-item.is-caldav-proj {
  background: #edf7f7;
}
body[data-ds-dark-theme] .dp-list-item.is-caldav-proj {
  background: #20292b;
}
.dp-list-item.is-caldav-proj:hover {
  background: #e3f3f3;
}
body[data-ds-dark-theme] .dp-list-item.is-caldav-proj:hover {
  background: #253133;
}
/* # danger-approved: bare crisp 16px calendar glyph for read-only future CalDAV projections (no circle wrapping an icon) */
.dp-cal-proj-icon {
  flex: none;
  width: 19px;
  height: 19px;
  border: none;
  background: transparent;
  color: #008183;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 2px;
  opacity: 0.88;
}
body[data-ds-dark-theme] .dp-cal-proj-icon {
  color: #2dd4bf;
}
.dp-pill-recurring {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
}
.dp-pill-recurring.on {
  background: rgba(0, 129, 131, 0.13);
  color: #007375;
}
body[data-ds-dark-theme] .dp-pill-recurring.on {
  background: rgba(0, 168, 150, 0.18);
  color: #5eead4;
}
.dp-range-info-banner {
  margin: 8px 10px 2px;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(0, 129, 131, 0.08);
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11.5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
body[data-ds-dark-theme] .dp-range-info-banner {
  background: rgba(0, 168, 150, 0.1);
  color: #a1a5b0;
}
.dp-range-footer-note {
  margin-top: 4px;
  padding: 9px 12px;
  border-radius: 6px;
  text-align: center;
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, #8a8d96);
  background: rgba(128, 128, 128, 0.06);
}
body[data-ds-dark-theme] .dp-range-footer-note {
  background: rgba(255, 255, 255, 0.035);
}
@media (prefers-reduced-motion: reduce) {
  .dp-list-cal-drawer,
  .dp-list-anim.dir-left,
  .dp-list-anim.dir-right,
  .dp-list-anim.dir-expand,
  .dp-day-group,
  .dp-range-shimmer-bar {
    animation: none !important;
    transition: none !important;
  }
}
.dp-cal-months-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
  padding: 4px 0 2px;
}
.dp-cal-month-btn {
  height: 32px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.16));
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.dp-cal-month-btn:hover:not(.is-selected) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
}
.dp-cal-month-btn.is-cur:not(.is-selected) {
  border-color: rgba(0, 129, 131, 0.55);
  color: #008183;
  font-weight: 700;
}
body[data-ds-dark-theme] .dp-cal-month-btn.is-cur:not(.is-selected) {
  color: #5eead4;
}
.dp-cal-month-btn.is-selected {
  background: #008183;
  border-color: #008183;
  color: #ffffff;
  font-weight: 700;
}
.dp-cal-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-top: 5px;
  border-top: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.14));
}
.dp-cal-foot-jumps {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.dp-cal-foot-btn {
  height: 22px;
  padding: 0 6px;
  border-radius: 5px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.dp-cal-foot-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
  color: var(--dsw-alias-label-primary, inherit);
}
.dp-cal-foot-btn.on {
  color: #008183;
  font-weight: 600;
}
body[data-ds-dark-theme] .dp-cal-foot-btn.on {
  color: #5eead4;
}
.dp-seg {
  display: inline-flex;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.25));
  border-radius: 6px;
  overflow: hidden;
  flex: none;
}
.dp-seg-btn {
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  padding: 0 7px;
  height: 22px;
  font-size: 11px;
  cursor: pointer;
}
.dp-seg-btn.on {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.16));
  color: var(--dsw-alias-label-primary, inherit);
  font-weight: 600;
}
/* # danger-approved: sliding segmented switcher pill for Axis/List header toggle */
.dp-view-seg {
  position: relative;
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  height: 24px;
  padding: 2px;
  box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.25));
  border-radius: 6px;
  background: transparent;
  overflow: hidden;
  flex: none;
}
.dp-view-seg-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: calc(50% - 2px);
  height: calc(100% - 4px);
  border-radius: 4px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.18));
  transform: translate3d(0, 0, 0);
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
  pointer-events: none;
}
.dp-view-seg.is-list .dp-view-seg-thumb {
  transform: translate3d(100%, 0, 0);
}
.dp-view-seg-btn {
  position: relative;
  z-index: 1;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  padding: 0 7px;
  height: 18px;
  line-height: 18px;
  font-size: 11px;
  text-align: center;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.2s ease;
}
.dp-view-seg-btn.on {
  color: var(--dsw-alias-label-primary, inherit);
  font-weight: 600;
}
.dp-progress-line {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}
.dp-prog-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.dp-prog-meta b {
  color: var(--dsw-alias-label-primary, inherit);
}
.dp-prog-track {
  height: 4px;
  width: 100%;
  border-radius: 999px;
  background: var(--dsw-alias-border-l1, rgba(128,128,128,0.2));
  overflow: hidden;
}
.dp-prog-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #008183, #4d194d);
  transition: width 0.25s ease;
}
.dp-form-card {
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
  border-radius: 10px;
  background: var(--dsw-alias-bg-base, #ffffff);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 7px;
  transform-origin: top right;
  animation: dpPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.dp-input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12.5px;
}
.dp-form-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}
/* # danger-approved: solid obsidian/white editorial toast replacing foggy --dsw-alias-bg-overlay scrim */
.dp-toast {
  position: absolute;
  bottom: 14px;
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100% - 28px);
  z-index: 35;
  padding: 7px 9px 7px 12px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: rgba(255, 255, 255, 0.96);
  color: #0f172a;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14), 0 1px 3px rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  animation: dpToastUp 0.18s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.dp-toast.ok {
  background: color-mix(in srgb, #ffffff 96%, #008183 4%);
  border-color: rgba(0, 129, 131, 0.28);
  border-left: 3px solid #008183;
  color: #0f172a;
}
.dp-toast.err {
  background: color-mix(in srgb, #ffffff 95%, #dc2626 5%);
  border-color: rgba(220, 38, 38, 0.30);
  border-left: 3px solid #dc2626;
  color: #991b1b;
}
body[data-ds-dark-theme] .dp-toast {
  background: rgba(18, 22, 28, 0.95);
  color: #f1f5f9;
  border-color: rgba(255, 255, 255, 0.13);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.58), 0 1px 3px rgba(0, 0, 0, 0.38);
}
body[data-ds-dark-theme] .dp-toast.ok {
  background: rgba(15, 25, 28, 0.96);
  border-color: rgba(45, 212, 191, 0.28);
  border-left: 3px solid #14b8a6;
  color: #e6f7f5;
}
body[data-ds-dark-theme] .dp-toast.err {
  background: rgba(34, 17, 21, 0.96);
  border-color: rgba(248, 113, 113, 0.34);
  border-left: 3px solid #f87171;
  color: #fee2e2;
}
body[data-ds-dark-theme] .dp-toast-close {
  color: rgba(203, 213, 225, 0.65);
}
body[data-ds-dark-theme] .dp-toast-close:hover {
  background: rgba(255, 255, 255, 0.10);
  color: #f8fafc;
}
/* # danger-approved: Plan B translucent liquid-glass jump-to-now pill in Light Mode Axis (auto-absorbs deep teal DONE & deep purple TODO surfaces), with true round capsule/dot; Dark Mode preserves obsidian/accent styling */
.dp-jump-now-btn {
  position: absolute;
  right: 12px;
  bottom: 14px;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  corner-shape: round;
  border: 1px solid rgba(255, 255, 255, 0.34);
  background: rgba(255, 255, 255, 0.16);
  color: rgba(255, 255, 255, 0.96);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  font-family: "STFangsong", Georgia, "Noto Serif CJK SC", serif;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.26);
  backdrop-filter: blur(14px) saturate(140%);
  -webkit-backdrop-filter: blur(14px) saturate(140%);
  transition: transform 0.16s ease, bottom 0.18s ease, background-color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, color 0.16s ease;
  animation: dpToastUp 0.18s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.dp-jump-now-btn.has-toast {
  bottom: 54px;
}
.dp-jump-now-btn:hover {
  background: rgba(255, 255, 255, 0.26);
  border-color: rgba(255, 255, 255, 0.56);
  color: #ffffff;
  transform: translateY(-1px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.38);
}
.dp-jump-now-btn:active {
  transform: translateY(0) scale(0.97);
}
.dp-jump-now-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  corner-shape: round;
  background: #ffffff;
  flex: none;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.28);
  transition: background-color 0.16s ease, box-shadow 0.16s ease;
}
.dp-jump-now-btn:hover .dp-jump-now-dot {
  background: #ffffff;
  box-shadow: 0 0 0 2.5px rgba(255, 255, 255, 0.42);
}
/* # danger-approved: G3 softened daytime frosted ice-glass jump-to-now pill in Dark Mode (unified across both is-dir-down & is-dir-up) */
body[data-ds-dark-theme] .dp-jump-now-btn,
body[data-ds-dark-theme] .dp-jump-now-btn.is-dir-down,
body[data-ds-dark-theme] .dp-jump-now-btn.is-dir-up {
  background: rgba(255, 255, 255, 0.11);
  border-color: rgba(255, 255, 255, 0.22);
  color: rgba(245, 248, 252, 0.94);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.30);
  box-shadow:
    0 8px 22px rgba(0, 0, 0, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.20);
  backdrop-filter: blur(15px) saturate(150%);
  -webkit-backdrop-filter: blur(15px) saturate(150%);
}
body[data-ds-dark-theme] .dp-jump-now-btn.is-dir-down .dp-jump-now-dot,
body[data-ds-dark-theme] .dp-jump-now-btn.is-dir-up .dp-jump-now-dot {
  background: rgba(245, 248, 252, 0.94);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.22);
}
body[data-ds-dark-theme] .dp-jump-now-btn.is-dir-down:hover,
body[data-ds-dark-theme] .dp-jump-now-btn.is-dir-up:hover {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.38);
  color: #ffffff;
  transform: translateY(-1px);
  box-shadow:
    0 10px 26px rgba(0, 0, 0, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.30);
}
body[data-ds-dark-theme] .dp-jump-now-btn.is-dir-down:hover .dp-jump-now-dot,
body[data-ds-dark-theme] .dp-jump-now-btn.is-dir-up:hover .dp-jump-now-dot {
  background: #ffffff;
  box-shadow: 0 0 0 2.5px rgba(255, 255, 255, 0.34);
}
/* # danger-approved: Plan B sleek 36px sticky warm-amber Now-Doing mini-bar (slides open only when DOING card scrolls off-screen) */
.dp-doing-dock-wrap {
  flex: none;
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  pointer-events: none;
  transition: grid-template-rows 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
}
.dp-doing-dock-wrap.is-open {
  grid-template-rows: 1fr;
  opacity: 1;
  pointer-events: auto;
}
.dp-doing-dock-inner {
  overflow: hidden;
  min-height: 0;
}
/* # danger-approved: restore luminous warm light-yellow DOING dock matching d649ed8 (Dark Mode keeps --dp-d-doing-bg override) */
.dp-doing-dock {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 8px 0 11px;
  background: linear-gradient(96deg, #fffbeb 0%, #fef3c7 100%);
  box-shadow:
    inset 3.5px 0 0 #d97706,
    inset 0 -1px 0 rgba(217, 119, 6, 0.22),
    0 2px 8px rgba(217, 119, 6, 0.14);
  color: #451a03;
}
.dp-doing-dock-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 100%;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.dp-doing-dock-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  /* # danger-approved: gentle pale-gold Version A dot matching d649ed8 */
  corner-shape: round;
  background: #fcd34d;
  box-shadow: 0 0 0 3px rgba(254, 240, 138, 0.42), 0 0 7px rgba(251, 191, 36, 0.34);
  animation: dpDoingPulse 2.4s ease-in-out infinite;
}
/* # danger-approved: inherit dock foreground so Dark Mode (#fef9c3) never falls back to Light Mode #451a03 */
.dp-doing-dock-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 600;
  color: inherit;
  text-shadow: none;
}
.dp-doing-dock-count {
  flex: none;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid rgba(217, 119, 6, 0.34);
  background: rgba(217, 119, 6, 0.12);
  color: #92400e;
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.dp-doing-dock-count:hover {
  background: rgba(217, 119, 6, 0.22);
  border-color: rgba(217, 119, 6, 0.55);
  color: #451a03;
}
.dp-doing-dock-meta {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: #92400e;
}
.dp-doing-dock-actions {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.dp-doing-dock-btn {
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid rgba(217, 119, 6, 0.34);
  background: rgba(255, 255, 255, 0.72);
  color: #92400e;
  font-size: 12px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}
.dp-doing-dock-btn:hover {
  background: rgba(217, 119, 6, 0.14);
  border-color: rgba(217, 119, 6, 0.55);
  color: #451a03;
}
.dp-doing-dock-btn:active {
  transform: scale(0.9);
}
.dp-doing-dock-btn.is-done:hover {
  background: #00a396;
  border-color: #5eead4;
  color: #091c1b;
}
/* # danger-approved: G3 unified Dark Mode jump-to-now pill (handled cleanly by unified frosted ice-glass rule above) */
.dp-toast-text {
  overflow: hidden;
  text-overflow: ellipsis;
}
.dp-toast-close {
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.dp-toast-close:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-primary, inherit);
}
.dp-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  /* # danger-approved: disable Chromium scroll-anchoring heuristic so animating sub-todo drawers never yank scrollTop */
  overflow-anchor: none;
  position: relative;
}
/* # danger-approved: smooth bidirectional horizontal slide + fade transition between Axis and List views */
.dp-main-area {
  flex: 1;
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;
}
.dp-view-stage {
  flex: 1;
  min-height: 0;
  width: 100%;
  position: relative;
  overflow: hidden;
  overflow: clip;
}
.dp-views-track {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 200%;
  display: flex;
  transform: translate3d(0, 0, 0);
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.dp-views-track.is-list {
  transform: translate3d(-50%, 0, 0);
}
.dp-view-pane {
  width: 50%;
  flex: 0 0 50%;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  /* # danger-approved: contain horizontal overscroll & disable scroll-anchoring jumps during accordion transitions */
  overscroll-behavior-x: contain;
  overflow-x: hidden;
  overflow-anchor: none;
  position: relative;
  transition: opacity 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity;
}
.dp-view-pane.is-inactive {
  opacity: 0.32;
  pointer-events: none;
}
.dp-view-pane.is-active {
  opacity: 1;
  pointer-events: auto;
}
/* # danger-approved: match Harness native scrollbar track canvas (--dsw-alias-bg-base) so Axis right scrollbar never leaks a cyan-to-purple gradient strip */
.dp-pane-timeline {
  background: var(--dsw-alias-bg-base, #ffffff);
}
.dp-pane-timeline::-webkit-scrollbar-track {
  background: var(--dsw-alias-bg-base, #ffffff);
}
/* # danger-approved: calm matte Microsoft To Do List canvas (soft light-mist / deep charcoal #1b1c1f) */
.dp-pane-list {
  background: #f4f6f7;
  box-shadow: -8px 0 24px rgba(0, 0, 0, 0.14);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
body[data-ds-dark-theme] .dp-pane-list {
  background: #1b1c1f;
}
.dp-list-scroll-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior-x: contain;
  /* # danger-approved: disable Chromium scroll-anchoring jumps when expanding/collapsing List sub-todo drawers */
  overflow-anchor: none;
  position: relative;
}
@media (prefers-reduced-motion: reduce) {
  .dp-views-track,
  .dp-view-pane,
  .dp-view-seg-thumb,
  .dp-view-seg-btn {
    transition: none !important;
  }
}

/* # danger-approved: tighten dp-timeline-wrap to exact task bounds so zero phantom gradient/ticks appear after 23:59 END */
.dp-timeline-wrap {
  position: relative;
  overflow: hidden;
  padding-bottom: 0;
  background: transparent;
  --aside-line: color-mix(in srgb, var(--dp-line-color, #CAD5CA) 45%, transparent);
  --aside-dot: color-mix(in srgb, var(--dp-line-color, #CAD5CA) 65%, transparent);
  --active-dot: var(--dp-line-color, #CAD5CA);
}
/* # danger-approved: restore original obsidian-day-planner-og 65px left gutter so crimson NOW flag sits full-size without cramping */
.dp-aside {
  position: absolute;
  top: 0;
  left: 0;
  width: 65px;
  bottom: 0;
  background-repeat: repeat-y;
  background-position: left top;
  opacity: 0.8;
  z-index: 2;
  pointer-events: none;
}
.dp-aside-line {
  position: absolute;
  left: 65px;
  transform: translateX(-50%);
  width: 4px;
  top: 0;
  bottom: 0;
  background: var(--aside-line);
}
.dp-timeline-wrap.has-end .dp-aside-line {
  bottom: 18px;
}
.dp-tl-item.is-end-tl {
  border-bottom: none;
  padding-top: 6px;
  padding-bottom: 6px;
}
.dp-aside-filled {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  background: var(--dp-line-color, #CAD5CA);
  opacity: 0.45;
}
.dp-events {
  position: relative;
}
/* # danger-approved: smooth timeline dot & collapse transitions */
.dp-tl-slot {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  transition: grid-template-rows 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
}
.dp-tl-slot.is-exiting {
  grid-template-rows: 0fr;
  opacity: 0;
  pointer-events: none;
}
.dp-tl-slot-inner {
  min-height: 0;
  overflow: hidden;
}
/* # danger-approved: soften Axis card divider in Light Mode from stark #ffffff to translucent hairline so Light Axis matches Dark Axis cohesion */
.dp-tl-item {
  position: relative;
  background-color: var(--dp-ev-bg);
  color: var(--dp-ev-fg, #ffffff);
  border-bottom: 1px solid rgba(255, 255, 255, 0.22);
  padding: 6px 28px 8px 0;
  width: 100%;
  box-sizing: border-box;
  overflow: hidden;
  /* # danger-approved: single-curve transform transition on Axis card (sub-todo spacing lives inside .dp-tl-sublist so no secondary padding transition fights grid-template-rows) */
  transition: background-color 0.18s ease, opacity 0.22s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.dp-tl-slot.is-exiting .dp-tl-item {
  min-height: 0 !important;
  padding-top: 0;
  padding-bottom: 0;
  border-bottom-width: 0;
}
/* # danger-approved: keep 23:59 END crisp pure white and restore subpixel crispness on colored timeline cards */
.dp-tl-item {
  -webkit-font-smoothing: auto;
  -moz-osx-font-smoothing: auto;
}
/* # danger-approved: done-state styling moved below link rules for crisp specificity */
.dp-tl-item.is-end-tl .dp-ei-copy,
.dp-tl-item.is-end-tl .dp-ei-title {
  opacity: 1;
  color: #ffffff;
}
.dp-tl-item:hover {
  background-color: var(--dp-ev-hover);
}
.dp-tl-item.short {
  padding-top: 3px;
  padding-bottom: 4px;
}
/* # danger-approved: align timeline contents & dot center to original 65px axis line (58 + 7 = 65) */
.dp-tl-contents {
  padding-left: 58px;
  position: relative;
}
/* # danger-approved: force true circle (corner-shape: round), border-box centering on 65px axis, and opaque dot fill so timeline stem never bleeds through */
.dp-tl-dot {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: absolute;
  left: 58px;
  top: 7px;
  border-radius: 50%;
  corner-shape: round;
  width: 14px;
  height: 14px;
  background-color: color-mix(in srgb, var(--dp-line-color, #CAD5CA) 72%, var(--dp-ev-bg, #283546));
  z-index: 3;
  cursor: pointer;
  transition: transform 0.16s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.18s ease, border-color 0.18s ease, box-shadow 0.2s ease;
}
.dp-tl-dot svg {
  display: block;
  flex: none;
}
.dp-tl-dot:hover {
  transform: scale(1.18);
  background-color: #ffffff;
}
.dp-tl-dot:active {
  transform: scale(0.84);
}
.dp-tl-dot.dot-active {
  background-color: var(--active-dot);
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.25);
}
.dp-tl-dot.dot-done {
  background-color: #ffffff;
  color: #008183;
}
/* # danger-approved: Plan D bead sync halo + Plan E spine beam & concentric commit ripple (no double-ring on tap) */
.dp-tl-dot.just-done {
  animation: dpCheckBounce 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.dp-tl-dot.just-done svg path {
  stroke-dasharray: 18;
  animation: dpCheckDraw 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dp-tl-dot.is-syncing::before {
  content: "";
  position: absolute;
  inset: -4.5px;
  border-radius: 50%;
  corner-shape: round;
  border: 1.5px solid rgba(226, 240, 232, 0.74);
  box-shadow: 0 0 6px rgba(202, 213, 202, 0.34);
  pointer-events: none;
  animation: dpSyncHalo 1.15s ease-in-out infinite;
}
.dp-tl-item.is-doing-tl .dp-tl-dot.is-syncing::before {
  border-color: rgba(254, 240, 138, 0.84);
  box-shadow: 0 0 7px rgba(245, 158, 11, 0.44);
}
.dp-spine-commit-beam {
  position: absolute;
  left: 65px;
  width: 4px;
  height: 116px;
  border-radius: 999px;
  pointer-events: none;
  z-index: 2;
  background: linear-gradient(180deg, transparent 0%, rgba(226, 240, 232, 0.92) 48%, rgba(226, 240, 232, 0.92) 52%, transparent 100%);
  box-shadow: 0 0 11px rgba(202, 213, 202, 0.68);
  animation: dpSpineCommitBeam 0.72s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: transform, opacity;
}
.dp-spine-commit-beam.is-amber {
  background: linear-gradient(180deg, transparent 0%, rgba(254, 240, 138, 0.95) 48%, rgba(254, 240, 138, 0.95) 52%, transparent 100%);
  box-shadow: 0 0 12px rgba(245, 158, 11, 0.72);
}
.dp-bead-commit-ripple {
  position: absolute;
  left: 65px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  corner-shape: round;
  box-sizing: border-box;
  pointer-events: none;
  z-index: 4;
  border: 1.5px solid rgba(226, 240, 232, 0.86);
  box-shadow: 0 0 9px rgba(202, 213, 202, 0.44);
  animation: dpBeadCommitRipple 0.64s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  will-change: transform, opacity;
}
.dp-bead-commit-ripple.is-amber {
  border-color: rgba(254, 240, 138, 0.92);
  box-shadow: 0 0 10px rgba(245, 158, 11, 0.52);
}
@media (prefers-reduced-motion: reduce) {
  .dp-refresh-btn.is-syncing .dp-refresh-glyph,
  .dp-tl-dot.is-syncing::before,
  .dp-spine-commit-beam,
  .dp-bead-commit-ripple,
  .dp-top-prog-glint,
  .dp-check-btn.is-syncing::before,
  .dp-check-btn.is-committed::after {
    animation: none !important;
  }
}
.dp-ei-item {
  padding-left: 38px;
  text-indent: -16px;
  line-height: 1.48;
  word-break: break-word;
}
/* # danger-approved: restore original graceful STFangsong clock scale (20px regular) + compact end-time suffix */
.dp-ei-title {
  padding-right: 8px;
  font-family: "STFangsong", Georgia, "Noto Serif CJK SC", serif;
  font-size: 20px;
  font-weight: 400;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
  color: #ffffff;
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.22);
}
.dp-ei-endtime {
  padding-right: 8px;
  font-family: "STFangsong", Georgia, "Noto Serif CJK SC", serif;
  font-size: 14px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: rgba(226, 232, 240, 0.72);
}
.dp-ei-copy {
  font-size: 15.5px;
  font-weight: 500;
  color: #ffffff;
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.22);
}
.dp-tl-item sup,
.dp-tl-item sub {
  opacity: 0.94;
  color: #ffffff;
}
/* # danger-approved: clickable Axis section tag button that jumps straight into List tag aggregation */
.dp-sec-tag {
  display: inline-block;
  text-indent: 0;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.35;
  padding: 0 6px;
  margin-right: 7px;
  border: none;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
  text-shadow: none;
  vertical-align: 1px;
  cursor: pointer;
  transition: background-color 0.14s ease, transform 0.12s ease;
}
.dp-sec-tag:hover {
  background: rgba(255, 255, 255, 0.32);
}
.dp-sec-tag:active {
  transform: scale(0.95);
}
/* # danger-approved: bare clean ellipsis trigger without frosted white box/border */
.dp-tl-more-btn {
  position: absolute;
  right: 6px;
  top: 6px;
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.78);
  width: 22px;
  height: 20px;
  font-size: 14px;
  line-height: 20px;
  text-align: center;
  padding: 0;
  cursor: pointer;
  z-index: 4;
  opacity: 0.68;
  transition: opacity 0.14s ease, color 0.14s ease, transform 0.14s ease;
}
.dp-tl-item:hover .dp-tl-more-btn,
.dp-tl-more-btn:hover,
.dp-tl-more-btn.open {
  opacity: 1;
  color: #ffffff;
  background: transparent;
}
.dp-tl-more-btn:hover {
  transform: scale(1.1);
}
/* # danger-approved: keep 04:47 now-pill text pure crisp #ffffff instead of inheriting parent opacity */
.dp-now-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 4px;
  background-color: color-mix(in srgb, var(--dp-now-color, #8b0000) 86%, transparent);
  z-index: 5;
  pointer-events: none;
  box-shadow: 0 1px 4px rgba(139, 0, 0, 0.32);
}
.dp-now-pill {
  position: relative;
  left: 4px;
  top: 0;
  display: inline-block;
  background-color: var(--dp-now-color, #8b0000);
  color: #ffffff;
  font-family: "STFangsong", Georgia, "Noto Serif CJK SC", serif;
  font-size: 17.5px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  line-height: 1.22;
  padding: 1px 6px 3px 6px;
  border-radius: 0 0 4px 4px;
  text-align: center;
}

/* ── Exact FEI352/obsidian-day-planner-og styles.scss rich & link styling ── */
.dp-ei-copy mark {
  background-color: rgba(255, 200, 0, 0.4);
  color: #ffffff;
  padding: 1px 2px;
  border-radius: 2px;
}
.dp-ei-copy code {
  background-color: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 0.9em;
}
.dp-ei-copy sup,
.dp-ei-copy sub {
  font-size: 0.72em;
  opacity: 0.9;
  background: none;
  padding: 0;
  margin-left: 2px;
}
.dp-ei-copy a.internal-link,
.dp-ei-copy a.external-link {
  color: #ffffff;
  text-decoration: underline;
  text-decoration-color: rgba(255, 255, 255, 0.55);
  text-underline-offset: 2px;
  border-radius: 3px;
  padding: 0 3px;
  background-color: rgba(255, 255, 255, 0.12);
  transition: background-color 0.15s ease, text-decoration-color 0.15s ease;
  cursor: pointer;
}
.dp-ei-copy a.internal-link:hover,
.dp-ei-copy a.external-link:hover {
  color: #ffffff;
  background-color: rgba(255, 255, 255, 0.26);
  text-decoration-color: #ffffff;
}
.dp-ei-copy a.day-planner-embed-link {
  background-color: rgba(255, 255, 255, 0.16);
  border-left: 2px solid rgba(255, 255, 255, 0.7);
  padding-left: 5px;
}
.dp-ei-copy a.day-planner-embed-badge {
  display: inline-block;
  font-size: 0.8em;
  line-height: 1.2;
  padding: 0 4px;
  text-decoration: none;
  background-color: rgba(255, 255, 255, 0.18);
}
.dp-ei-copy a.is-unresolved {
  opacity: 0.82;
  text-decoration-style: dashed;
}

/* # danger-approved: Plan B same-hue neutral tonal sink (56% ramp + 44% neutral dark) + matte sage-silver axis bead with dark cutout check */
.dp-tl-item.is-done-tl:not(.is-end-tl) {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 56%, #181b20 44%);
  color: rgba(235, 240, 244, 0.68);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
.dp-tl-item.is-done-tl:not(.is-end-tl):hover {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 66%, #1e2228 34%);
}
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-title {
  color: rgba(235, 240, 244, 0.66);
  text-shadow: none;
}
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-endtime {
  color: rgba(226, 232, 240, 0.56);
}
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy {
  color: rgba(235, 240, 244, 0.62);
  text-shadow: none;
  text-decoration: line-through;
  text-decoration-color: rgba(226, 232, 240, 0.40);
  text-decoration-thickness: 1.25px;
}
/* # danger-approved: prevent inherited -16px text-indent from shifting inline-block sup/sub duration badges */
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sup,
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sub {
  display: inline-block;
  text-indent: 0;
  margin-left: 3px;
  margin-right: 3px;
  text-decoration: none;
  color: rgba(203, 213, 225, 0.68);
  opacity: 0.88;
}
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link,
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link {
  color: rgba(226, 232, 240, 0.68);
  background-color: rgba(255, 255, 255, 0.08);
  text-decoration: line-through;
  text-decoration-color: rgba(203, 213, 225, 0.44);
  text-decoration-thickness: 1.2px;
}
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link:hover,
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link:hover {
  color: #f8fafc;
  background-color: rgba(255, 255, 255, 0.16);
}
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.day-planner-embed-link {
  background-color: rgba(255, 255, 255, 0.08);
  border-left-color: rgba(203, 213, 225, 0.42);
}
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-sec-tag {
  background: rgba(255, 255, 255, 0.11);
  color: rgba(226, 232, 240, 0.66);
}
/* # danger-approved: keep bare transparent ellipsis on DONE cards (Light) */
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-more-btn {
  color: rgba(226, 232, 240, 0.56);
  border: none;
  background: transparent;
}
/* # danger-approved: Plan B matte sage-silver axis bead with dark cutout check cleanly matching timeline stem & card hue */
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done {
  background-color: color-mix(in srgb, var(--dp-line-color, #CAD5CA) 76%, var(--dp-ev-bg) 24%);
  color: color-mix(in srgb, var(--dp-ev-bg) 56%, #14181d 44%);
  border: none;
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--dp-ev-bg) 56%, #181b20 44%);
}
.dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done:hover {
  background-color: #eef3ef;
  color: color-mix(in srgb, var(--dp-ev-bg) 72%, #0e1116 28%);
}

/* Dark mode Plan B same-hue sunken completed-state Axis cards */
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 44%, #111317 56%);
  color: rgba(203, 213, 225, 0.62);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl):hover {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 54%, #15181d 46%);
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-title {
  color: rgba(203, 213, 225, 0.58);
  text-shadow: none;
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-endtime {
  color: rgba(148, 163, 184, 0.52);
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy {
  color: rgba(226, 232, 240, 0.56);
  text-shadow: none;
  text-decoration: line-through;
  text-decoration-color: rgba(148, 163, 184, 0.44);
  text-decoration-thickness: 1.25px;
}
/* # danger-approved: prevent inherited -16px text-indent from shifting inline-block sup/sub in dark mode */
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sup,
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sub {
  display: inline-block;
  text-indent: 0;
  margin-left: 3px;
  margin-right: 3px;
  text-decoration: none;
  color: rgba(148, 163, 184, 0.64);
  opacity: 0.86;
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link,
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link {
  color: rgba(203, 213, 225, 0.60);
  background-color: rgba(255, 255, 255, 0.05);
  text-decoration: line-through;
  text-decoration-color: rgba(148, 163, 184, 0.42);
  text-decoration-thickness: 1.2px;
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link:hover,
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link:hover {
  color: rgba(241, 245, 249, 0.88);
  background-color: rgba(255, 255, 255, 0.12);
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.day-planner-embed-link {
  background-color: rgba(255, 255, 255, 0.06);
  border-left-color: rgba(148, 163, 184, 0.35);
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-sec-tag {
  background: rgba(255, 255, 255, 0.08);
  color: rgba(203, 213, 225, 0.58);
}
/* # danger-approved: keep bare transparent ellipsis on DONE cards (Dark) */
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-more-btn {
  color: rgba(203, 213, 225, 0.48);
  border: none;
  background: transparent;
}
/* # danger-approved: Plan B dark-mode matte sage-silver axis bead with dark cutout check */
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done {
  background-color: color-mix(in srgb, var(--dp-line-color, #CAD5CA) 68%, var(--dp-ev-bg) 32%);
  color: color-mix(in srgb, var(--dp-ev-bg) 44%, #0d1014 56%);
  border: none;
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--dp-ev-bg) 44%, #111317 56%);
}
body[data-ds-dark-theme] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done:hover {
  background-color: #e4ece6;
  color: color-mix(in srgb, var(--dp-ev-bg) 62%, #0b0e12 38%);
}

/* # danger-approved: Plan B+ silky monotonic warm amber-copper DOING card + Plan C stage spotlight dimming on non-DOING TODOs */
@keyframes dpDoingPulse {
  0%, 100% {
    box-shadow: 0 0 0 3.5px rgba(254, 240, 138, 0.24), 0 0 8px rgba(245, 158, 11, 0.45);
  }
  50% {
    box-shadow: 0 0 0 6px rgba(254, 240, 138, 0.36), 0 0 13px rgba(245, 158, 11, 0.72);
  }
}
/* # danger-approved: remove clunky left-edge vertical stripe on Axis DOING Copper (keep silky sculpted radial sun bloom & soft top/bottom hairlines) */
.dp-tl-item.is-doing-tl:not(.is-end-tl) {
  background:
    radial-gradient(ellipse 56% 125% at 62px 24px, rgba(254, 240, 138, 0.30) 0%, rgba(245, 158, 11, 0.20) 36%, rgba(180, 83, 9, 0.06) 66%, transparent 86%),
    linear-gradient(100deg, #b55410 0%, #8f3a0d 52%, #68260a 100%);
  box-shadow:
    inset 0 1px 0 rgba(254, 240, 138, 0.28),
    inset 0 -1px 0 rgba(254, 240, 138, 0.14);
}
.dp-tl-item.is-doing-tl:not(.is-end-tl):hover {
  background:
    radial-gradient(ellipse 60% 130% at 62px 24px, rgba(254, 240, 138, 0.36) 0%, rgba(245, 158, 11, 0.24) 38%, rgba(180, 83, 9, 0.08) 68%, transparent 88%),
    linear-gradient(100deg, #c25d14 0%, #9b410f 52%, #752c0c 100%);
}
.dp-tl-item.is-doing-tl .dp-tl-dot.dot-doing {
  background-color: #fef08a;
  box-shadow: 0 0 0 4px rgba(254, 240, 138, 0.30), 0 0 10px rgba(245, 158, 11, 0.58);
  animation: dpDoingPulse 2.4s ease-in-out infinite;
}
.dp-tl-item.is-doing-tl .dp-sec-tag {
  background: rgba(255, 255, 255, 0.20);
  color: #fffbeb;
}
/* # danger-approved: preserve true pill & circular dot geometry under Harness global squircle */
.dp-doing-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  text-indent: 0;
  font-family: "STFangsong", Georgia, "Noto Serif CJK SC", serif;
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.42;
  padding: 0 8px 0 6px;
  margin-right: 7px;
  border-radius: 999px;
  corner-shape: round;
  background: rgba(254, 243, 199, 0.96);
  color: #78350f;
  box-shadow: 0 1px 5px rgba(0, 0, 0, 0.20);
  vertical-align: 2px;
  letter-spacing: 0.02em;
  text-shadow: none;
}
.dp-doing-badge-dot {
  width: 5.5px;
  height: 5.5px;
  border-radius: 50%;
  corner-shape: round;
  background: #d97706;
  flex: none;
}
/* # danger-approved: never apply CSS filter or <1 text opacity on Axis cards (preserves pure #ffffff & subpixel STFangsong crispness); dim background only via color-mix */
.dp-events.has-doing .dp-tl-item:not(.is-doing-tl):not(.is-done-tl):not(.is-end-tl):not(.is-editing),
.dp-events.has-doing .dp-tl-item.is-end-tl:not(.is-editing) {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 88%, #0d1218 12%);
}
.dp-events.has-doing .dp-tl-item.is-end-tl:not(.is-editing) .dp-tl-dot.dot-done {
  background-color: color-mix(in srgb, var(--dp-line-color, #CAD5CA) 78%, var(--dp-ev-bg) 22%);
  color: color-mix(in srgb, var(--dp-ev-bg) 56%, #14181d 44%);
}
.dp-events.has-doing .dp-tl-item:not(.is-doing-tl):not(.is-done-tl):not(.is-end-tl):not(.is-editing):hover,
.dp-events.has-doing .dp-tl-item.is-end-tl:not(.is-editing):hover {
  background-color: var(--dp-ev-hover);
}
.dp-events.has-doing .dp-tl-item.is-end-tl:not(.is-editing):hover .dp-tl-dot.dot-done {
  background-color: #ffffff;
  color: #008183;
}
.dp-swipe-wrap.is-tl.is-doing-tl {
  background: #722c0c;
}
.dp-swipe-wrap.is-tl.is-doing-tl .dp-swipe-tray {
  background: linear-gradient(90deg, #6e290b 0%, #84340e 100%);
}
/* ── Secondary Action Drawer inside a card (二级操作入口) ── */
.dp-subdrawer {
  margin-top: 7px;
  margin-left: 22px;
  padding: 8px;
  border-radius: 7px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 11.5px;
  text-indent: 0;
  animation: dpExpandIn 0.18s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.dp-tl-item .dp-subdrawer {
  background: rgba(0, 0, 0, 0.36);
  border: 1px solid rgba(255, 255, 255, 0.24);
  color: #ffffff;
}
.dp-list-item .dp-subdrawer {
  margin-left: 28px;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.06));
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22));
}
.dp-subdrawer-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.dp-tl-act-btn {
  border: 1px solid rgba(255,255,255,0.3);
  background: rgba(0,0,0,0.28);
  color: #ffffff;
  border-radius: 5px;
  padding: 2px 7px;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}
.dp-tl-act-btn:hover {
  background: rgba(0,0,0,0.5);
}
.dp-marker-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.dp-mk-chip {
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
  border: 1px solid rgba(128,128,128,0.32);
  background: transparent;
  color: inherit;
}
.dp-tl-item .dp-mk-chip {
  border-color: rgba(255,255,255,0.26);
  background: rgba(255,255,255,0.08);
}
.dp-mk-chip.on {
  font-weight: 700;
  border-color: #008183;
  background: rgba(0, 129, 131, 0.18);
}
.dp-tl-item .dp-mk-chip.on {
  border-color: #ffffff;
  background: rgba(255,255,255,0.28);
}

/* # danger-approved: compact rich-glyph filter pills sized cleanly so all 8 pills (status + recurring + #tag) fit with breathing room */
.dp-filter-row {
  display: flex;
  align-items: center;
  gap: 1px;
  padding: 6px 6px 4px;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}
.dp-filter-row::-webkit-scrollbar {
  display: none;
}
.dp-pill {
  display: inline-flex;
  align-items: center;
  gap: 2.5px;
  height: 23px;
  padding: 0 4.5px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  flex: none;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, opacity 0.14s ease;
}
.dp-pill-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.dp-pill-cnt {
  font-size: 11px;
  opacity: 0.76;
  font-variant-numeric: tabular-nums;
}
.dp-pill.on .dp-pill-cnt {
  opacity: 1;
  font-weight: 600;
}
.dp-pill:hover {
  background: rgba(128, 128, 128, 0.11);
  color: var(--dsw-alias-label-primary, inherit);
}
body[data-ds-dark-theme] .dp-pill:hover {
  background: rgba(255, 255, 255, 0.07);
}
.dp-pill.on {
  background: rgba(0, 129, 131, 0.13);
  color: #007375;
  font-weight: 600;
}
body[data-ds-dark-theme] .dp-pill.on {
  background: rgba(0, 168, 150, 0.18);
  color: #5eead4;
}
.dp-list {
  display: flex;
  flex-direction: column;
  padding: 4px 10px 44px;
  gap: 3px;
}
/* # danger-approved: smooth list collapse & checkmark micro-interaction CSS */
.dp-list-slot {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  transform-origin: top center;
  transition: grid-template-rows 0.26s cubic-bezier(0.22, 1, 0.36, 1),
              opacity 0.2s ease,
              margin-bottom 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}
.dp-list-slot.is-exiting {
  grid-template-rows: 0fr;
  opacity: 0;
  margin-bottom: -3px;
  pointer-events: none;
}
.dp-list-slot-inner {
  min-height: 0;
  overflow: hidden;
}
/* # danger-approved: swipe-left reveal tray on right side for quick TODO <-> DOING switch (avoids browser back gesture) */
.dp-swipe-wrap {
  position: relative;
  overflow: hidden;
  border-radius: 7px;
  overscroll-behavior-x: contain;
}
/* # danger-approved: color-matched gradient recess behind Axis swipe-left tray (adapts per card ramp color + continuous divider) */
.dp-swipe-wrap.is-tl {
  border-radius: 0;
  background: color-mix(in srgb, var(--dp-ev-bg) 80%, #0b1118 20%);
}
/* # danger-approved: match Plan B same-hue neutral tonal sink behind swipe-left tray */
.dp-swipe-wrap.is-tl.is-done-tl {
  background: color-mix(in srgb, var(--dp-ev-bg) 48%, #13161b 52%);
}
body[data-ds-dark-theme] .dp-swipe-wrap.is-tl.is-done-tl {
  background: color-mix(in srgb, var(--dp-ev-bg) 36%, #0d0f13 64%);
}
/* # danger-approved: keep swipe tray at z-index 0 so dp-tl-item stays above it without creating a stacking context */
.dp-swipe-tray {
  position: absolute;
  top: 0;
  bottom: 0;
  right: 0;
  width: 92px;
  padding: 3px 2px 3px 6px;
  box-sizing: border-box;
  display: flex;
  align-items: stretch;
  z-index: 0;
  transition: opacity 0.16s ease;
}
.dp-swipe-wrap.is-tl .dp-swipe-tray {
  padding: 4px 5px 5px 7px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dp-ev-bg) 76%, #0b1118 24%) 0%,
    color-mix(in srgb, var(--dp-ev-bg) 92%, #0b1118 8%) 100%
  );
  border-bottom: 1.5px solid var(--dsw-alias-bg-base, #ffffff);
  box-shadow: inset 6px 0 10px -6px rgba(0, 0, 0, 0.38);
}
.dp-swipe-wrap.is-tl.is-done-tl .dp-swipe-tray {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dp-ev-bg) 44%, #12151a 56%) 0%,
    color-mix(in srgb, var(--dp-ev-bg) 56%, #181b20 44%) 100%
  );
}
body[data-ds-dark-theme] .dp-swipe-wrap.is-tl.is-done-tl .dp-swipe-tray {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dp-ev-bg) 34%, #0c0e11 66%) 0%,
    color-mix(in srgb, var(--dp-ev-bg) 44%, #111317 56%) 100%
  );
}
.dp-swipe-btn {
  width: 100%;
  border-radius: 7px;
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.02em;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 8px;
  white-space: nowrap;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.12s ease, box-shadow 0.14s ease;
}
.dp-swipe-btn:active {
  transform: scale(0.96);
}
.dp-swipe-btn.is-doing {
  background: rgba(0, 129, 131, 0.13);
  border: 1px solid rgba(0, 129, 131, 0.42);
  color: #006d6f;
}
.dp-swipe-btn.is-doing:hover {
  background: #008183;
  border-color: #008183;
  color: #ffffff;
}
.dp-swipe-btn.is-todo {
  background: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.1));
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  color: var(--dsw-alias-label-primary, #374151);
}
.dp-swipe-btn.is-todo:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.2));
}
body[data-ds-dark-theme] .dp-swipe-btn.is-doing {
  background: rgba(0, 129, 131, 0.24);
  border-color: rgba(45, 212, 191, 0.42);
  color: #5eead4;
}
body[data-ds-dark-theme] .dp-swipe-btn.is-doing:hover {
  background: #008183;
  border-color: #008183;
  color: #ffffff;
}
/* Axis view (.is-tl) always has dark jewel-tone cards & dark swipe tray in both Light & Dark themes */
.dp-swipe-wrap.is-tl .dp-swipe-btn.is-doing,
body[data-ds-dark-theme] .dp-swipe-wrap.is-tl .dp-swipe-btn.is-doing {
  background: #008183;
  border: 1px solid rgba(45, 212, 191, 0.52);
  color: #ffffff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.dp-swipe-wrap.is-tl .dp-swipe-btn.is-doing:hover,
body[data-ds-dark-theme] .dp-swipe-wrap.is-tl .dp-swipe-btn.is-doing:hover {
  background: #00989a;
  border-color: #5eead4;
  color: #ffffff;
  box-shadow: 0 2px 10px rgba(0, 152, 154, 0.36);
}
/* # danger-approved: frosted glass TODO swipe button matching color-graded dark Axis recess in both Light & Dark themes */
.dp-swipe-wrap.is-tl .dp-swipe-btn.is-todo,
body[data-ds-dark-theme] .dp-swipe-wrap.is-tl .dp-swipe-btn.is-todo {
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #f8fafc;
}
.dp-swipe-wrap.is-tl .dp-swipe-btn.is-todo:hover,
body[data-ds-dark-theme] .dp-swipe-wrap.is-tl .dp-swipe-btn.is-todo:hover {
  background: rgba(255, 255, 255, 0.24);
  border-color: rgba(255, 255, 255, 0.46);
  color: #ffffff;
}
/* # danger-approved: keep dp-tl-item out of a stacking context at rest so .dp-aside ticks & progress line paint normally */
.dp-swipe-fg {
  position: relative;
  touch-action: pan-y;
}
.dp-list-item.dp-swipe-fg {
  z-index: 2;
  will-change: transform;
}
.dp-tl-item.dp-swipe-fg {
  z-index: auto;
  will-change: auto;
}
.dp-swipe-fg.is-dragging {
  transition: none !important;
  will-change: transform;
  user-select: none;
  -webkit-user-select: none;
}
/* # danger-approved: Microsoft To Do-inspired borderless elevated matte cards (2-line title + quiet subtitle, circular teal checkbox, star) */
.dp-list-item {
  border: none;
  border-radius: 7px;
  padding: 10px 12px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.045);
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: background-color 0.16s ease, opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease;
}
.dp-list-item:hover {
  background: #fbfcfc;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.075);
}
body[data-ds-dark-theme] .dp-list-item {
  background: #25262a;
  box-shadow: none;
}
body[data-ds-dark-theme] .dp-list-item:hover {
  background: #2c2e33;
}
.dp-list-slot.is-exiting .dp-list-item {
  transform: translateX(10px) scale(0.985);
}
/* # danger-approved: exact Version A (d649ed8) borderless airy light-yellow DOING card in Light Mode */
.dp-list-item.is-doing {
  background: linear-gradient(96deg, #fffbeb 0%, #fef3c7 100%);
  box-shadow: inset 3px 0 0 #d97706, 0 1px 4px rgba(217, 119, 6, 0.14);
  color: #1f2328;
}
.dp-list-item.is-doing:hover {
  background: linear-gradient(96deg, #fefce8 0%, #fde68a 100%);
  box-shadow: inset 3px 0 0 #d97706, 0 2px 6px rgba(217, 119, 6, 0.18);
}
.dp-list-item.is-doing .dp-list-title {
  color: #1e293b;
  font-weight: 600;
  text-shadow: none;
}
/* # danger-approved: replace muddy brown-yellow DOING tags/chips with crisp frosted-white neutral slate + theme-accent links */
.dp-list-item.is-doing .dp-list-sub,
.dp-list-item.is-doing .dp-list-sub-meta.is-cal {
  color: #64748b;
}
.dp-list-item.is-doing .dp-list-rich a.internal-link,
.dp-list-item.is-doing .dp-list-rich a.day-planner-embed-link {
  color: var(--dp-l-accent, #007476);
  border-bottom-color: var(--dp-l-accent-border, rgba(0, 129, 131, 0.34));
}
.dp-list-item.is-doing .dp-list-rich a.internal-link:hover,
.dp-list-item.is-doing .dp-list-rich a.day-planner-embed-link:hover {
  color: var(--dp-l-accent-hover, #005b5d);
  background: rgba(255, 255, 255, 0.72);
  border-bottom-color: var(--dp-l-accent, #007476);
}
.dp-list-item.is-doing .dp-list-star-btn,
.dp-list-item.is-doing .dp-list-more-btn {
  color: #64748b;
  opacity: 0.78;
}
.dp-list-item.is-doing .dp-list-star-btn:hover,
.dp-list-item.is-doing .dp-list-more-btn:hover {
  color: #1e293b;
  background: rgba(255, 255, 255, 0.68);
  opacity: 1;
}
.dp-list-item.is-doing .dp-list-star-btn.is-starred {
  color: #d97706;
  opacity: 1;
}
.dp-list-item.is-doing .dp-doing-badge {
  background: rgba(255, 255, 255, 0.88);
  border: 1px solid rgba(15, 23, 42, 0.08);
  color: #334155;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}
.dp-list-item.is-doing .dp-doing-badge .dp-doing-badge-dot {
  background: #eab308;
}
.dp-list-item.is-doing .dp-tag-chip {
  background: rgba(255, 255, 255, 0.76);
  border: 1px solid rgba(15, 23, 42, 0.08);
  color: #475569;
}
.dp-list-item.is-doing .dp-tag-chip:hover {
  background: #ffffff;
  color: #1e293b;
}
.dp-list-item.is-doing .dp-list-embed-chip {
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(15, 23, 42, 0.07);
  color: var(--dp-l-accent, #007476);
}
/* # danger-approved: Plan B Axis-inspired tactile in-place DOING pop-out spring animation */
@keyframes dpDoingPopIn {
  0% {
    transform: scale(0.985);
    box-shadow: inset 3.5px 0 0 #fbbf24, 0 0 0 rgba(168, 74, 10, 0);
  }
  42% {
    transform: scale(1.022);
    box-shadow:
      inset 3.5px 0 0 #fef08a,
      inset 0 1px 0 rgba(254, 240, 138, 0.42),
      0 10px 24px rgba(168, 74, 10, 0.42);
  }
  100% {
    transform: scale(1);
    box-shadow:
      inset 3.5px 0 0 #fbbf24,
      inset 0 1px 0 rgba(254, 240, 138, 0.28),
      inset 0 -1px 0 rgba(254, 240, 138, 0.16),
      0 2px 10px rgba(132, 52, 14, 0.26);
  }
}
@keyframes dpDoingBadgeIn {
  0% {
    opacity: 0;
    transform: translateX(-6px) scale(0.9);
  }
  100% {
    opacity: 1;
    transform: translateX(0) scale(1);
  }
}
@keyframes dpBeadBloom {
  0% {
    transform: scale(0.58);
  }
  55% {
    transform: scale(1.22);
  }
  100% {
    transform: scale(1);
  }
}
.dp-list-item.is-just-doing {
  z-index: 4;
  animation: dpDoingPopIn 0.44s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dp-list-item.is-just-doing .dp-doing-badge {
  animation: dpDoingBadgeIn 0.26s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dp-list-item.is-just-doing .dp-check-btn.doing {
  animation: dpBeadBloom 0.34s cubic-bezier(0.34, 1.56, 0.64, 1) both, dpDoingPulse 2.4s ease-in-out 0.36s infinite;
}
/* # danger-approved: remove CSS filter from List spotlight dimming so fonts retain crisp subpixel rendering */
.dp-list.has-doing .dp-list-item:not(.is-doing):not(.is-done):not(.is-editing) {
  opacity: 0.78;
}
.dp-list.has-doing .dp-list-item:not(.is-doing):not(.is-done):not(.is-editing):hover {
  opacity: 1;
}
/* Quiet done repose matching Microsoft To Do dark/light screenshots */
.dp-list-item.is-done {
  background: rgba(255, 255, 255, 0.72);
  box-shadow: none;
}
.dp-list-item.is-done:hover {
  background: #ffffff;
}
body[data-ds-dark-theme] .dp-list-item.is-done {
  background: #212226;
}
body[data-ds-dark-theme] .dp-list-item.is-done:hover {
  background: #27292e;
}
.dp-list-item.is-done .dp-list-title {
  color: var(--dsw-alias-label-secondary, #6b7280);
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, currentColor 52%, transparent);
  text-decoration-thickness: 1.15px;
}
body[data-ds-dark-theme] .dp-list-item.is-done .dp-list-title {
  color: #848891;
}
.dp-list-item.is-done .dp-list-sub {
  opacity: 0.64;
}
.dp-list-item.is-just-done {
  background: rgba(0, 151, 153, 0.12);
}
.dp-list-item.is-just-done .dp-list-title {
  opacity: 0.62;
  text-decoration: line-through;
  text-decoration-color: rgba(0, 151, 153, 0.68);
  transition: opacity 0.18s ease;
}
.dp-list-item.is-enter {
  animation: dpCardEnter 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dp-list-main {
  display: flex;
  align-items: flex-start;
  gap: 11px;
}
.dp-list-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dp-list-title {
  font-size: 14.5px;
  font-weight: 400;
  line-height: 1.46;
  color: var(--dsw-alias-label-primary, #1f2328);
  word-break: break-word;
}
body[data-ds-dark-theme] .dp-list-title {
  color: #eceef2;
}
.dp-list-sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 11.5px;
  line-height: 1.35;
  color: var(--dsw-alias-label-tertiary, #7b808a);
  font-variant-numeric: tabular-nums;
}
body[data-ds-dark-theme] .dp-list-sub {
  color: #8c9099;
}
.dp-list-sub-meta {
  display: inline-flex;
  align-items: center;
  gap: 3.5px;
  white-space: nowrap;
}
.dp-list-sub-meta.is-cal {
  color: #007e80;
}
body[data-ds-dark-theme] .dp-list-sub-meta.is-cal {
  /* # danger-approved: remove legacy teal leak; follow active dark theme accent token */
  color: var(--dp-d-accent, #a3c3ff);
}
/* # danger-approved: interactive List tag chips & smooth Tag Aggregation header/switcher bar */
.dp-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 18px;
  padding: 0 6px;
  border: none;
  border-radius: 4px;
  background: rgba(15, 23, 42, 0.06);
  color: #5b6370;
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, transform 0.12s ease;
}
.dp-tag-chip:hover {
  background: rgba(0, 129, 131, 0.14);
  color: #006f71;
}
.dp-tag-chip:active {
  transform: scale(0.95);
}
.dp-tag-chip.is-active {
  background: rgba(0, 129, 131, 0.18);
  color: #006f71;
  font-weight: 600;
}
.dp-tag-chip-hash {
  opacity: 0.56;
  font-weight: 600;
}
body[data-ds-dark-theme] .dp-tag-chip {
  background: rgba(255, 255, 255, 0.06);
  color: #9ba3b0;
}
body[data-ds-dark-theme] .dp-tag-chip:hover {
  background: rgba(45, 212, 191, 0.16);
  color: #5eead4;
}
body[data-ds-dark-theme] .dp-tag-chip.is-active {
  background: rgba(0, 168, 150, 0.22);
  color: #5eead4;
}
/* # danger-approved: crisp frosted-white neutral tag chip on light-yellow DOING card (eliminates brownish tags) */
.dp-list-item.is-doing .dp-tag-chip {
  background: rgba(255, 255, 255, 0.76);
  border: 1px solid rgba(15, 23, 42, 0.08);
  color: #475569;
}
.dp-list-item.is-doing .dp-tag-chip:hover {
  background: #ffffff;
  color: #1e293b;
}
.dp-tag-bar-wrap {
  flex: none;
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  pointer-events: none;
  transition: grid-template-rows 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease;
}
.dp-tag-bar-wrap.is-open {
  grid-template-rows: 1fr;
  opacity: 1;
  pointer-events: auto;
}
.dp-tag-bar-inner {
  overflow: hidden;
  min-height: 0;
}
.dp-tag-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 10px;
  background: rgba(0, 129, 131, 0.055);
  border-bottom: 1px solid rgba(0, 129, 131, 0.14);
}
body[data-ds-dark-theme] .dp-tag-bar {
  background: #1f2426;
  border-bottom-color: rgba(45, 212, 191, 0.16);
}
.dp-tag-bar-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.dp-tag-bar-title {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 13px;
  font-weight: 600;
  color: #007577;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
body[data-ds-dark-theme] .dp-tag-bar-title {
  color: #5eead4;
}
.dp-tag-bar-stat {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
body[data-ds-dark-theme] .dp-tag-bar-stat {
  color: #9ba3b0;
}
.dp-tag-bar-clear {
  margin-left: auto;
  height: 22px;
  padding: 0 8px;
  border: none;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.07);
  color: var(--dsw-alias-label-secondary, #4b5563);
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  flex: none;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.dp-tag-bar-clear:hover {
  background: rgba(0, 129, 131, 0.15);
  color: #006f71;
}
body[data-ds-dark-theme] .dp-tag-bar-clear {
  background: rgba(255, 255, 255, 0.08);
  color: #d1d5db;
}
body[data-ds-dark-theme] .dp-tag-bar-clear:hover {
  background: rgba(45, 212, 191, 0.18);
  color: #5eead4;
}
.dp-tag-cloud {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 1px;
}
.dp-tag-cloud::-webkit-scrollbar {
  display: none;
}
.dp-tag-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 23px;
  padding: 0 8px;
  border: none;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--dsw-alias-label-secondary, #4b5563);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  flex: none;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.dp-tag-pill:hover {
  background: rgba(0, 129, 131, 0.12);
  color: #006f71;
}
.dp-tag-pill.on {
  background: #008183;
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-tag-pill {
  background: rgba(255, 255, 255, 0.07);
  color: #b4bac5;
}
body[data-ds-dark-theme] .dp-tag-pill:hover {
  background: rgba(45, 212, 191, 0.14);
  color: #5eead4;
}
body[data-ds-dark-theme] .dp-tag-pill.on {
  background: #008b8d;
  color: #ffffff;
}
.dp-tag-pill-cnt {
  font-size: 10.5px;
  opacity: 0.72;
  font-variant-numeric: tabular-nums;
}
.dp-tag-pill.on .dp-tag-pill-cnt {
  opacity: 0.92;
}
/* # danger-approved: Tag Aggregation header back button, quick range scope switcher, & empty-state button */
.dp-tag-back-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: rgba(0, 129, 131, 0.12);
  color: #007577;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  flex: none;
  transition: background-color 0.14s ease, transform 0.12s ease;
}
.dp-tag-back-btn:hover {
  background: rgba(0, 129, 131, 0.22);
}
.dp-tag-back-btn:active {
  transform: scale(0.94);
}
body[data-ds-dark-theme] .dp-tag-back-btn {
  background: rgba(45, 212, 191, 0.14);
  color: #5eead4;
}
body[data-ds-dark-theme] .dp-tag-back-btn:hover {
  background: rgba(45, 212, 191, 0.24);
}
.dp-tag-scope-group {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.06);
  flex: none;
}
body[data-ds-dark-theme] .dp-tag-scope-group {
  background: rgba(255, 255, 255, 0.06);
}
.dp-tag-scope-btn {
  height: 20px;
  padding: 0 7px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5b6370);
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.dp-tag-scope-btn:hover {
  color: #007577;
}
.dp-tag-scope-btn.on {
  background: #008183;
  color: #ffffff;
  font-weight: 600;
}
body[data-ds-dark-theme] .dp-tag-scope-btn {
  color: #9ba3b0;
}
body[data-ds-dark-theme] .dp-tag-scope-btn:hover {
  color: #5eead4;
}
body[data-ds-dark-theme] .dp-tag-scope-btn.on {
  background: #008b8d;
  color: #ffffff;
}
.dp-pill-tag {
  margin-left: 0;
}
/* # danger-approved: theme-aware One-off CalDAV card (Teal default; Blue/Violet follow active theme accent so CalDAV never clashes with warm-yellow DOING) */
.dp-list-item.is-oneoff-cal {
  background: #f0fafa;
  box-shadow: inset 2.5px 0 0 #008183, inset 0 0 0 1px rgba(0, 129, 131, 0.22);
}
.dp-list-item.is-oneoff-cal:hover {
  background: #e3f5f5;
}
.dp-list-item.is-oneoff-cal .dp-check-btn {
  color: #008183;
}
.dp-oneoff-badge {
  display: inline-flex;
  align-items: center;
  gap: 3.5px;
  height: 17px;
  padding: 0 5.5px;
  border-radius: 4px;
  background: rgba(0, 129, 131, 0.12);
  color: #006d6f;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}
.dp-oneoff-dot {
  width: 4.5px;
  height: 4.5px;
  border-radius: 999px;
  background: currentColor;
  flex: none;
}
/* # danger-approved: Exact Plan C2 Cool Moonlight Pearl + Rich Radial Mist with Dynamic Priority (Priority 1: DOING > Priority 2: One-off CalDAV > Priority 3: Routine/TODO) — glows ONLY when .dp-events:not(.has-doing); dims smoothly to calm matte pearl the instant DOING activates */
.dp-tl-item.is-oneoff-cal:not(.is-doing-tl) {
  box-shadow: none;
}
.dp-events:not(.has-doing) .dp-tl-item.is-oneoff-cal:not(.is-doing-tl):not(.is-done-tl) {
  background-image:
    radial-gradient(ellipse 60% 130% at 62px 24px, rgba(94, 234, 212, 0.28) 0%, rgba(45, 212, 191, 0.13) 42%, transparent 78%);
  box-shadow:
    inset 0 1px 0 rgba(153, 246, 228, 0.26),
    inset 0 -1px 0 rgba(153, 246, 228, 0.14);
}
.dp-root[data-dp-dark-theme="blue"] .dp-events:not(.has-doing) .dp-tl-item.is-oneoff-cal:not(.is-doing-tl):not(.is-done-tl) {
  background-image:
    radial-gradient(ellipse 60% 130% at 62px 24px, rgba(147, 197, 253, 0.28) 0%, rgba(96, 165, 250, 0.13) 42%, transparent 78%);
  box-shadow:
    inset 0 1px 0 rgba(191, 219, 254, 0.26),
    inset 0 -1px 0 rgba(191, 219, 254, 0.14);
}
.dp-root[data-dp-dark-theme="violet"] .dp-events:not(.has-doing) .dp-tl-item.is-oneoff-cal:not(.is-doing-tl):not(.is-done-tl) {
  background-image:
    radial-gradient(ellipse 60% 130% at 62px 24px, rgba(196, 181, 253, 0.28) 0%, rgba(167, 139, 250, 0.13) 42%, transparent 78%);
  box-shadow:
    inset 0 1px 0 rgba(221, 214, 254, 0.26),
    inset 0 -1px 0 rgba(221, 214, 254, 0.14);
}
.dp-tl-dot.dot-cal-loop {
  background-color: var(--dp-ev-bg, #213e72);
  border: 2px solid rgba(214, 226, 232, 0.84);
  box-shadow: none;
}
.dp-tl-dot.dot-cal-oneoff {
  border-radius: 50%;
  corner-shape: round;
  background-color: rgba(219, 234, 254, 0.78);
  border: 1.5px solid rgba(255, 255, 255, 0.82);
  box-shadow: none;
  transition: box-shadow 0.24s ease, background-color 0.24s ease, transform 0.16s ease;
}
.dp-events:not(.has-doing) .dp-tl-dot.dot-cal-oneoff {
  background-color: #ccfbf1;
  border-color: #ffffff;
  box-shadow: 0 0 0 4px rgba(94, 234, 212, 0.32), 0 0 12px rgba(45, 212, 191, 0.56);
}
.dp-root[data-dp-dark-theme="blue"] .dp-events:not(.has-doing) .dp-tl-dot.dot-cal-oneoff {
  background-color: #e0f2fe;
  border-color: #ffffff;
  box-shadow: 0 0 0 4px rgba(147, 197, 253, 0.32), 0 0 12px rgba(96, 165, 250, 0.56);
}
.dp-root[data-dp-dark-theme="violet"] .dp-events:not(.has-doing) .dp-tl-dot.dot-cal-oneoff {
  background-color: #ede9fe;
  border-color: #ffffff;
  box-shadow: 0 0 0 4px rgba(196, 181, 253, 0.32), 0 0 12px rgba(167, 139, 250, 0.56);
}
.dp-tl-dot.dot-cal-oneoff:hover {
  transform: scale(1.16);
}
.dp-tl-cal-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-right: 6px;
  padding: 0.5px 6px;
  border-radius: 999px;
  corner-shape: round;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.45;
  vertical-align: 2px;
  text-indent: 0;
  background: rgba(255, 255, 255, 0.13);
  border: 1px solid rgba(255, 255, 255, 0.24);
  color: rgba(255, 255, 255, 0.90);
}
.dp-root[data-dp-dark-theme="blue"] .dp-tl-cal-chip {
  background: rgba(191, 219, 254, 0.15);
  border-color: rgba(191, 219, 254, 0.34);
  color: #dbeafe;
}
.dp-root[data-dp-dark-theme="violet"] .dp-tl-cal-chip {
  background: rgba(221, 214, 254, 0.15);
  border-color: rgba(221, 214, 254, 0.34);
  color: #ede9fe;
}
.dp-root[data-dp-dark-theme="teal"] .dp-tl-cal-chip {
  background: rgba(153, 246, 228, 0.14);
  border-color: rgba(153, 246, 228, 0.32);
  color: #ccfbf1;
}
.dp-tl-loop-glyph {
  display: inline-flex;
  align-items: center;
  margin-right: 5px;
  vertical-align: 0px;
  text-indent: 0;
  color: rgba(255, 255, 255, 0.66);
}
.dp-pill-glyph.is-done {
  color: #00a396;
}
.dp-pill-glyph.is-cal {
  color: #008183;
}
.dp-theme-swatch {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  margin-right: 4px;
  vertical-align: -0.5px;
}
.dp-tag-empty-box {
  padding: 28px 16px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 12.5px;
}
.dp-tag-empty-btn {
  height: 26px;
  padding: 0 11px;
  border: none;
  border-radius: 999px;
  background: rgba(0, 129, 131, 0.13);
  color: #007577;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
body[data-ds-dark-theme] .dp-tag-empty-btn {
  background: rgba(45, 212, 191, 0.16);
  color: #5eead4;
}
.dp-list-sub-meta.is-overdue {
  color: #c2410c;
}
body[data-ds-dark-theme] .dp-list-sub-meta.is-overdue {
  color: #fb923c;
}
.dp-list-sub-dot {
  opacity: 0.45;
  user-select: none;
}
.dp-list-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
  margin-top: 1px;
}
.dp-list-star-btn {
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #9ca3af);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0.56;
  transition: opacity 0.14s ease, color 0.14s ease, transform 0.14s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.14s ease;
}
.dp-list-item:hover .dp-list-star-btn {
  opacity: 0.9;
}
.dp-list-star-btn:hover {
  background: rgba(128, 128, 128, 0.11);
  color: #008183;
  transform: scale(1.08);
}
body[data-ds-dark-theme] .dp-list-star-btn:hover {
  background: rgba(255, 255, 255, 0.07);
  color: #2dd4bf;
}
.dp-list-star-btn.is-starred {
  opacity: 1;
  color: #009799;
}
body[data-ds-dark-theme] .dp-list-star-btn.is-starred {
  color: #14b8a6;
}
.dp-list-more-btn {
  width: 22px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8a8d96);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  opacity: 0.28;
  transition: opacity 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}
.dp-list-item:hover .dp-list-more-btn,
.dp-list-more-btn.open {
  opacity: 0.92;
}
.dp-list-more-btn:hover {
  background: rgba(128, 128, 128, 0.12);
  color: var(--dsw-alias-label-primary, inherit);
}
body[data-ds-dark-theme] .dp-list-more-btn:hover {
  background: rgba(255, 255, 255, 0.08);
}
/* Clean understated links inside List titles — NO radioactive highlight blocks across wrapped embed text */
.dp-list-rich a.day-planner-embed-link {
  color: inherit;
  font-weight: inherit;
  text-decoration: none;
  background: transparent;
  padding: 0;
  border-radius: 3px;
  border-bottom: 1px dotted rgba(0, 129, 131, 0.34);
  cursor: pointer;
  transition: color 0.14s ease, border-color 0.14s ease, background-color 0.14s ease;
}
.dp-list-rich a.day-planner-embed-link:hover {
  color: #007375;
  border-bottom-color: #008183;
  background: rgba(0, 129, 131, 0.08);
}
body[data-ds-dark-theme] .dp-list-rich a.day-planner-embed-link {
  color: inherit;
  background: transparent;
  border-bottom-color: rgba(45, 212, 191, 0.28);
}
body[data-ds-dark-theme] .dp-list-rich a.day-planner-embed-link:hover {
  color: #99f6e4;
  border-bottom-color: #2dd4bf;
  background: rgba(45, 212, 191, 0.1);
}
.dp-list-rich a.internal-link:not(.day-planner-embed-link) {
  color: #007779;
  font-weight: 500;
  text-decoration: none;
  border-bottom: 1px solid rgba(0, 129, 131, 0.34);
  padding: 0 1px;
  border-radius: 3px;
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.dp-list-rich a.internal-link:not(.day-planner-embed-link):hover {
  background: rgba(0, 129, 131, 0.1);
  border-bottom-color: #008183;
}
.dp-list-rich a.external-link {
  color: #0284c7;
  text-decoration: none;
  border-bottom: 1px solid rgba(2, 132, 199, 0.38);
}
.dp-list-rich a.external-link:hover {
  border-bottom-color: #0284c7;
}
body[data-ds-dark-theme] .dp-list-rich a.internal-link:not(.day-planner-embed-link) {
  color: #5eead4;
  background: transparent;
  border-bottom-color: rgba(94, 234, 212, 0.34);
}
body[data-ds-dark-theme] .dp-list-rich a.internal-link:not(.day-planner-embed-link):hover {
  color: #ccfbf1;
  background: rgba(45, 212, 191, 0.12);
  border-bottom-color: #5eead4;
}
body[data-ds-dark-theme] .dp-list-rich a.external-link {
  color: #7dd3fc;
  border-bottom-color: rgba(125, 211, 252, 0.38);
}
.dp-list-rich a.day-planner-embed-badge {
  font-size: 11px;
  opacity: 0.62;
  border-bottom: none;
  margin-left: 2px;
}
.dp-list-rich sup,
.dp-list-rich sub {
  font-size: 0.75em;
  opacity: 0.76;
  margin-left: 2px;
}
/* # danger-approved: native Obsidian rich-text status glyph button on List cards (bare calendar/send/dash/!/?/circle + Axis DOING gold bead) */
.dp-list-embed-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 5px;
  height: 16px;
  border: none;
  border-radius: 4px;
  background: rgba(0, 129, 131, 0.1);
  color: #007577;
  font-size: 10.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.dp-list-embed-chip:hover {
  background: rgba(0, 129, 131, 0.18);
  color: #005b5d;
}
body[data-ds-dark-theme] .dp-list-embed-chip {
  background: rgba(45, 212, 191, 0.12);
  color: #5eead4;
}
body[data-ds-dark-theme] .dp-list-embed-chip:hover {
  background: rgba(45, 212, 191, 0.22);
  color: #ccfbf1;
}
/* # danger-approved: crisp frosted-white origin chip on light-yellow DOING card (follows theme accent, zero brown-yellow) */
.dp-list-item.is-doing .dp-list-embed-chip {
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(15, 23, 42, 0.07);
  color: var(--dp-l-accent, #007476);
}
.dp-list-item.is-doing .dp-list-embed-chip:hover {
  background: #ffffff;
  color: var(--dp-l-accent-hover, #005b5d);
}
.dp-check-btn {
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 50%;
  corner-shape: round;
  border: none;
  background: transparent;
  color: #7c828d;
  cursor: pointer;
  flex: none;
  margin-top: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  transition: transform 0.14s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}
body[data-ds-dark-theme] .dp-check-btn {
  color: #828894;
}
.dp-check-btn:hover:not(:disabled) {
  transform: scale(1.1);
  color: #008183;
}
body[data-ds-dark-theme] .dp-check-btn:hover:not(:disabled) {
  color: #2dd4bf;
}
.dp-check-btn:active:not(:disabled) {
  transform: scale(0.88);
}
.dp-check-btn.is-open-ring .dp-check-hover-hint {
  position: absolute;
  opacity: 0;
  transition: opacity 0.14s ease;
}
.dp-check-btn.is-open-ring:hover:not(:disabled) .dp-check-hover-hint {
  opacity: 0.78;
}
/* # danger-approved: calendar-icon check button shows hover check overlay for CalDAV completion */
.dp-check-btn.is-cal .dp-check-hover-hint {
  position: absolute;
  opacity: 0;
  transition: opacity 0.14s ease;
  pointer-events: none;
}
.dp-check-btn.is-cal:hover:not(:disabled) .dp-check-hover-hint {
  opacity: 1;
}
.dp-check-btn.is-cal:hover:not(:disabled) > svg {
  opacity: 0.16;
}
.dp-cal-meta-btn {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  line-height: 1;
  transition: transform 0.14s ease, opacity 0.14s ease;
}
.dp-cal-meta-btn:hover {
  transform: scale(1.12);
}
.dp-check-btn.done {
  color: #008b8d;
}
body[data-ds-dark-theme] .dp-check-btn.done {
  color: #00a396;
}
/* # danger-approved: keep light-mode urgent triangle amber now that SVG uses currentColor */
.dp-check-btn.is-urgent {
  color: #d98a2b;
}
/* # danger-approved: exact Version A (d649ed8) gentle pale-gold DOING bead (replaces harsh orange #f59e0b) */
.dp-check-btn.doing {
  width: 15px;
  height: 15px;
  margin: 4px 2.5px 0;
  border: 1px solid rgba(254, 240, 138, 0.9);
  background: #fcd34d;
  color: #78350f;
  box-shadow: 0 0 0 3px rgba(254, 240, 138, 0.42), 0 0 7px rgba(251, 191, 36, 0.34);
  animation: dpDoingPulse 2.4s ease-in-out infinite;
}
.dp-check-btn.doing .dp-check-hover-hint {
  opacity: 0;
  transition: opacity 0.14s ease;
}
.dp-check-btn.doing:hover:not(:disabled) {
  background: #fbbf24;
  color: #451a03;
}
.dp-check-btn.doing:hover:not(:disabled) .dp-check-hover-hint {
  opacity: 0.9;
}
.dp-list-item.is-doing .dp-check-btn.is-syncing::before {
  border-color: rgba(254, 240, 138, 0.85);
}
.dp-list-item.is-doing .dp-check-btn.is-committed::after {
  border-color: rgba(251, 191, 36, 0.88);
}
.dp-check-btn.just-done {
  animation: dpCheckBounce 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.dp-check-btn.is-syncing::before {
  content: "";
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  corner-shape: round;
  border: 1.5px solid rgba(0, 129, 131, 0.58);
  pointer-events: none;
  animation: dpSyncHalo 1.15s ease-in-out infinite;
}
.dp-check-btn.is-committed::after {
  content: "";
  position: absolute;
  inset: -2px;
  border-radius: 50%;
  corner-shape: round;
  border: 1.5px solid rgba(0, 163, 150, 0.75);
  pointer-events: none;
  animation: dpListCommitRipple 0.58s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
body[data-ds-dark-theme] .dp-check-btn.is-syncing::before {
  border-color: rgba(45, 212, 191, 0.62);
}
body[data-ds-dark-theme] .dp-check-btn.is-committed::after {
  border-color: rgba(45, 212, 191, 0.78);
}
.dp-check-svg path {
  stroke-dasharray: 18;
  stroke-dashoffset: 0;
}
.dp-check-btn.just-done .dp-check-svg path {
  animation: dpCheckDraw 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dp-list-inline {
  flex: 1;
  min-width: 0;
  line-height: 1.45;
  word-break: break-word;
}
.dp-footer-bar {
  position: sticky;
  bottom: 0;
  z-index: 6;
  padding: 7px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.18));
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

/* ── Task Action Sheet (bottom animated modal, replaces jumping inline drawer) ── */
.dp-sheet-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.32);
  backdrop-filter: blur(2px);
  z-index: 29;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  animation: dpFadeIn 0.16s ease-out both;
}
.dp-sheet {
  background: var(--dsw-alias-bg-base, #ffffff);
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.3));
  border-radius: 14px 14px 0 0;
  padding: 12px 14px 16px;
  box-shadow: 0 -10px 32px rgba(0, 0, 0, 0.25);
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 78%;
  overflow-y: auto;
  animation: dpSheetUp 0.22s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.dp-sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.18));
}
.dp-sheet-title {
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.4;
  word-break: break-word;
}
.dp-mk-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}
.dp-mk-pill {
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 11.5px;
  cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
  background: var(--dsw-alias-bg-layer-1, transparent);
  color: var(--dsw-alias-label-primary, inherit);
}
.dp-mk-pill.on {
  font-weight: 700;
  border-color: #008183;
  background: rgba(0, 129, 131, 0.14);
  color: #008183;
}
/* # danger-approved: crisp teal readability for active marker pill in dark mode */
body[data-ds-dark-theme] .dp-mk-pill.on {
  border-color: rgba(45, 212, 191, 0.45);
  background: rgba(45, 212, 191, 0.16);
  color: #5eead4;
}

/* ── Note Preview Drawer ── */
.dp-drawer-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(2px);
  z-index: 30;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  animation: dpFadeIn 0.16s ease-out both;
}
.dp-drawer {
  background: var(--dsw-alias-bg-base, #ffffff);
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.3));
  border-radius: 12px 12px 0 0;
  height: 76%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 -8px 28px rgba(0,0,0,0.24);
  animation: dpSheetUp 0.22s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.dp-drawer-head {
  padding: 10px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.2));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dp-drawer-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 10px 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  line-height: 1.55;
}
.dp-note-line {
  display: flex;
  gap: 8px;
  padding: 1px 4px;
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-word;
}
.dp-note-line.hi {
  background: rgba(0, 129, 131, 0.2);
  border-left: 3px solid #008183;
}
.dp-note-lno {
  width: 34px;
  flex: none;
  text-align: right;
  opacity: 0.45;
  user-select: none;
}

/* # danger-approved: double-click inline editor & toggle switch styles */
.dp-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  box-sizing: border-box;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.24));
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.05));
  cursor: pointer;
  position: relative;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dp-switch-row:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.1));
}
.dp-switch-row.on {
  border-color: rgba(0, 129, 131, 0.52);
  background: rgba(0, 129, 131, 0.08);
}
.dp-switch-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.dp-switch-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}
/* # danger-approved: refined dual-tab Overview/Settings panel, unified iOS switch/segmented rows, crisp dark/light typography */
.dp-switch-row.on .dp-switch-title {
  color: #0f766e;
}
body[data-ds-dark-theme] .dp-switch-row.on .dp-switch-title {
  color: #f1f5f9;
}
.dp-switch-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #64748b);
  flex: none;
  transition: color 0.16s ease;
}
.dp-switch-row.on .dp-switch-icon {
  color: #008183;
}
body[data-ds-dark-theme] .dp-switch-row.on .dp-switch-icon {
  color: #5eead4;
}
.dp-switch-sub {
  font-size: 11px;
  line-height: 1.35;
  color: var(--dsw-alias-label-secondary, #64748b);
  opacity: 0.78;
}
body[data-ds-dark-theme] .dp-switch-sub {
  color: #94a3b8;
  opacity: 0.78;
}
.dp-switch-input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
  pointer-events: none;
}
.dp-switch-track {
  position: relative;
  flex: none;
  width: 34px;
  height: 19px;
  border-radius: 999px;
  background: var(--dsw-alias-border-l2, rgba(128,128,128,0.34));
  transition: background-color 0.18s ease;
}
.dp-switch-row.on .dp-switch-track {
  background: #008183;
}
body[data-ds-dark-theme] .dp-switch-row.on .dp-switch-track {
  background: #0d9488;
}
.dp-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0,0,0,0.28);
  transition: transform 0.18s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.dp-switch-row.on .dp-switch-thumb {
  transform: translateX(15px);
}
/* # danger-approved: 3-tab Overview / Settings / Sync popover & compact integration form controls */
.dp-tools-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1, rgba(15, 23, 42, 0.05));
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.16));
}
.dp-sync-form {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 6px 8px 8px;
}
.dp-sync-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dp-sync-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary, #64748b);
}
.dp-sync-hint-pill {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(15, 118, 110, 0.12);
  color: #0f766e;
}
body[data-ds-dark-theme] .dp-sync-hint-pill {
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
}
.dp-sync-grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.dp-sync-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 2px;
}
.dp-sync-status {
  font-size: 11px;
  line-height: 1.35;
  padding: 4px 7px;
  border-radius: 6px;
  word-break: break-all;
}
.dp-sync-status.ok {
  background: rgba(16, 185, 129, 0.12);
  color: #047857;
}
.dp-sync-status.err {
  background: rgba(239, 68, 68, 0.12);
  color: #b91c1c;
}
body[data-ds-dark-theme] .dp-sync-status.ok {
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
}
body[data-ds-dark-theme] .dp-sync-status.err {
  background: rgba(239, 68, 68, 0.18);
  color: #fca5a5;
}
body[data-ds-dark-theme] .dp-tools-tabs {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.08);
}
.dp-tools-tab {
  border: none;
  border-radius: 6px;
  height: 27px;
  font-size: 12px;
  font-weight: 500;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #64748b);
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}
.dp-tools-tab:hover:not(.on) {
  color: var(--dsw-alias-label-primary, inherit);
}
.dp-tools-tab.on {
  background: var(--dsw-alias-bg-base, #ffffff);
  color: #0f766e;
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.10), 0 0 0 1px rgba(0, 129, 131, 0.18);
}
body[data-ds-dark-theme] .dp-tools-tab {
  color: #94a3b8;
}
body[data-ds-dark-theme] .dp-tools-tab.on {
  background: rgba(0, 129, 131, 0.20);
  color: #e6fffa;
  box-shadow: inset 0 0 0 1px rgba(45, 212, 191, 0.34);
}
.dp-sec-kicker {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dsw-alias-label-secondary, #64748b);
  opacity: 0.78;
  padding: 2px 2px 0;
}
body[data-ds-dark-theme] .dp-sec-kicker {
  color: #94a3b8;
}
.dp-pref-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dp-pref-group {
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.18));
  background: var(--dsw-alias-bg-layer-1, rgba(15, 23, 42, 0.03));
  overflow: hidden;
}
body[data-ds-dark-theme] .dp-pref-group {
  background: rgba(255, 255, 255, 0.03);
  border-color: rgba(255, 255, 255, 0.08);
}
.dp-pref-group .dp-switch-row {
  border: none;
  border-radius: 0;
  background: transparent;
  padding: 9px 11px;
  gap: 10px;
}
.dp-pref-group .dp-switch-row + .dp-switch-row,
.dp-pref-group .dp-switch-row + .dp-mode-row,
.dp-pref-group .dp-mode-row + .dp-switch-row,
.dp-pref-group .dp-mode-row + .dp-mode-row {
  border-top: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.13));
}
body[data-ds-dark-theme] .dp-pref-group .dp-switch-row + .dp-switch-row,
body[data-ds-dark-theme] .dp-pref-group .dp-switch-row + .dp-mode-row,
body[data-ds-dark-theme] .dp-pref-group .dp-mode-row + .dp-switch-row,
body[data-ds-dark-theme] .dp-pref-group .dp-mode-row + .dp-mode-row {
  border-top-color: rgba(255, 255, 255, 0.06);
}
.dp-pref-group .dp-switch-row:hover {
  background: rgba(128, 128, 128, 0.05);
}
.dp-pref-group .dp-switch-row.on {
  background: rgba(0, 129, 131, 0.05);
}
body[data-ds-dark-theme] .dp-pref-group .dp-switch-row.on {
  background: rgba(20, 184, 166, 0.05);
}
.dp-pref-subrow {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 11px 9px;
  border-top: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.13));
  transition: opacity 0.16s ease;
}
body[data-ds-dark-theme] .dp-pref-subrow {
  border-top-color: rgba(255, 255, 255, 0.06);
}
.dp-pref-subrow.is-muted {
  opacity: 0.45;
}
.dp-pref-subhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
/* # danger-approved: 3-column Control-Center-style icon tiles for Quick Actions + crisp non-faux-bold active pill typography */
.dp-action-tiles {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.dp-action-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 9px 6px 8px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(15, 23, 42, 0.10));
  background: var(--dsw-alias-bg-layer-1, rgba(15, 23, 42, 0.032));
  color: var(--dsw-alias-label-primary, #1e293b);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.14s ease, box-shadow 0.16s ease;
}
.dp-action-tile:hover:not(:disabled) {
  background: rgba(0, 129, 131, 0.08);
  border-color: rgba(0, 129, 131, 0.34);
  color: #0f766e;
  transform: translateY(-1px);
  box-shadow: 0 3px 10px rgba(0, 129, 131, 0.10);
}
.dp-action-tile:active:not(:disabled) {
  transform: translateY(0) scale(0.98);
}
.dp-action-tile:disabled {
  opacity: 0.5;
  cursor: default;
}
.dp-action-tile-ico {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.055);
  color: #475569;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.dp-action-tile:hover:not(:disabled) .dp-action-tile-ico {
  background: rgba(0, 129, 131, 0.14);
  color: #008183;
}
body[data-ds-dark-theme] .dp-action-tile {
  background: rgba(255, 255, 255, 0.038);
  border-color: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
}
body[data-ds-dark-theme] .dp-action-tile-ico {
  background: rgba(255, 255, 255, 0.06);
  color: #94a3b8;
}
body[data-ds-dark-theme] .dp-action-tile:hover:not(:disabled) {
  background: rgba(20, 184, 166, 0.12);
  border-color: rgba(45, 212, 191, 0.36);
  color: #e6fffa;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
}
body[data-ds-dark-theme] .dp-action-tile:hover:not(:disabled) .dp-action-tile-ico {
  background: rgba(45, 212, 191, 0.18);
  color: #5eead4;
}
.dp-zoom-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.18));
  background: var(--dsw-alias-bg-layer-1, rgba(15, 23, 42, 0.03));
}
body[data-ds-dark-theme] .dp-zoom-card {
  background: rgba(255, 255, 255, 0.03);
  border-color: rgba(255, 255, 255, 0.08);
}
.dp-mode-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 11px;
  transition: opacity 0.16s ease;
}
.dp-mode-row.is-muted {
  opacity: 0.45;
}
.dp-mode-seg {
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.22));
  border-radius: 7px;
  background: var(--dsw-alias-bg-base, rgba(0,0,0,0.03));
  flex: none;
}
body[data-ds-dark-theme] .dp-mode-seg {
  background: rgba(0, 0, 0, 0.24);
  border-color: rgba(255, 255, 255, 0.09);
}
.dp-mode-btn {
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #64748b);
  padding: 0 9px;
  height: 22px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
/* # danger-approved: compact padding for 4-preset segmented rows (Light Tone: Paper/Mist/Silver/Classic) */
.dp-mode-seg.is-compact .dp-mode-btn {
  padding: 0 6.5px;
  gap: 3px;
}
body[data-ds-dark-theme] .dp-mode-btn {
  color: #94a3b8;
}
.dp-mode-btn:hover:not(.on) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
  color: var(--dsw-alias-label-primary, inherit);
}
/* # danger-approved: avoid synthetic faux-bold smearing on STFangsong inside compact pills + sleek custom m/s delay inputs */
.dp-mode-btn.on {
  background: #008183;
  color: #ffffff;
  font-weight: 500;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
}
.dp-delay-custom-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 2px;
  animation: dpExpandIn 0.16s ease-out both;
}
.dp-delay-num-box {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(15, 23, 42, 0.14));
  background: var(--dsw-alias-bg-base, #ffffff);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.dp-delay-num-box:focus-within {
  border-color: #008183;
  box-shadow: 0 0 0 2px rgba(0, 129, 131, 0.14);
}
body[data-ds-dark-theme] .dp-delay-num-box {
  background: rgba(0, 0, 0, 0.28);
  border-color: rgba(255, 255, 255, 0.11);
}
body[data-ds-dark-theme] .dp-delay-num-box:focus-within {
  border-color: rgba(45, 212, 191, 0.55);
  box-shadow: 0 0 0 2px rgba(45, 212, 191, 0.14);
}
.dp-delay-num-input {
  width: 34px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-primary, #0f172a);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  text-align: center;
  padding: 2px 0;
  outline: none;
  -moz-appearance: textfield;
}
.dp-delay-num-input::-webkit-outer-spin-button,
.dp-delay-num-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
body[data-ds-dark-theme] .dp-delay-num-input {
  color: #f1f5f9;
}
.dp-delay-unit {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #64748b);
  user-select: none;
}
body[data-ds-dark-theme] .dp-delay-unit {
  color: #94a3b8;
}
.dp-delay-live-badge {
  margin-left: auto;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: #0f766e;
  opacity: 0.9;
}
body[data-ds-dark-theme] .dp-delay-live-badge {
  color: #5eead4;
}
/* # danger-approved: true in-place morphing editor (zero popup box underneath; Obsidian Live Preview & Things 3 typography continuity) */
@keyframes dpInplaceFade {
  from {
    opacity: 0.72;
  }
  to {
    opacity: 1;
  }
}
.dp-list-item.is-editing {
  border-color: rgba(0, 129, 131, 0.56);
  background: var(--dsw-alias-bg-base, #ffffff);
  box-shadow: 0 3px 14px rgba(0, 129, 131, 0.11), 0 0 0 1px rgba(0, 129, 131, 0.10);
}
body[data-ds-dark-theme] .dp-list-item.is-editing {
  border-color: rgba(45, 212, 191, 0.45);
  background: #20242e;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.30);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-editing {
  border-color: var(--dp-d-accent-border);
  background: var(--dp-d-card-hover, #1f2430);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.30), 0 0 0 1px var(--dp-d-accent-tint);
}
.dp-tl-item.is-editing {
  padding-right: 12px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.42), inset 0 -1px 0 rgba(255, 255, 255, 0.42);
}
.dp-inplace-editor {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
  text-indent: 0;
  animation: dpInplaceFade 0.12s ease-out both;
}
.dp-inplace-editor.is-axis {
  margin-left: -16px;
  width: calc(100% + 16px);
  padding-top: 1px;
}
/* # danger-approved: zero-shrink CSS grid auto-grow mirror (Frame-0 exact multi-line height for parent & sub-todo in-place editors) */
.dp-autogrow {
  display: grid;
  flex: 1;
  min-width: 0;
  width: 100%;
  font-family: inherit;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  letter-spacing: inherit;
}
.dp-autogrow::after {
  content: attr(data-replicated-value) " ";
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: break-word;
  visibility: hidden;
  pointer-events: none;
}
.dp-autogrow::after,
.dp-autogrow > textarea {
  grid-area: 1 / 1 / 2 / 2;
  font: inherit;
  line-height: inherit;
  letter-spacing: inherit;
  padding: 0;
  margin: 0;
  border: none;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  word-break: break-word;
  overflow-wrap: break-word;
}
.dp-autogrow > textarea {
  height: 100%;
  resize: none;
  overflow: hidden;
  outline: none;
  background: transparent;
  box-shadow: none;
}
.dp-inplace-input {
  display: block;
  width: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  box-shadow: none;
  resize: none;
  overflow: hidden;
  word-break: break-word;
  font-family: inherit;
  font-size: 14.5px;
  font-weight: 400;
  line-height: 1.46;
  color: var(--dsw-alias-label-primary, #1f2328);
  caret-color: #008183;
}
.dp-autogrow.dp-inplace-wrap {
  font-size: 14.5px;
  font-weight: 400;
  line-height: 1.46;
}
.dp-autogrow.dp-inplace-wrap.is-raw {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, "PingFang SC", "Noto Sans CJK SC", monospace;
  font-size: 13px;
  line-height: 1.54;
}
.dp-inplace-editor.is-axis .dp-autogrow.dp-inplace-wrap {
  font-size: 15.5px;
  font-weight: 500;
  line-height: 1.48;
}
.dp-inplace-editor.is-axis .dp-autogrow.dp-inplace-wrap.is-raw {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, "PingFang SC", "STFangsong", serif;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.54;
}
.dp-inplace-input::placeholder {
  color: rgba(100, 116, 139, 0.56);
}
body[data-ds-dark-theme] .dp-inplace-input {
  color: #eceef2;
  caret-color: #5eead4;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-inplace-input {
  caret-color: var(--dp-d-accent-soft);
}
.dp-inplace-input.is-raw {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, "PingFang SC", "Noto Sans CJK SC", monospace;
  font-size: 13px;
  line-height: 1.54;
}
.dp-inplace-editor.is-axis .dp-inplace-input {
  font-size: 15.5px;
  font-weight: 500;
  line-height: 1.48;
  color: #ffffff;
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.22);
  caret-color: #fef08a;
}
.dp-inplace-editor.is-axis .dp-inplace-input::placeholder {
  color: rgba(255, 255, 255, 0.48);
}
.dp-inplace-editor.is-axis .dp-inplace-input.is-raw {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, "PingFang SC", "STFangsong", serif;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.54;
}
.dp-inplace-editor.is-axis .dp-inplace-input::selection {
  background: rgba(255, 255, 255, 0.28);
  color: #ffffff;
}
.dp-inplace-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}
.dp-inplace-editor.is-axis .dp-inplace-meta-row {
  margin-bottom: 2px;
}
.dp-inplace-editor.is-list .dp-inplace-meta-row {
  margin-top: 2px;
}
.dp-inplace-chip-input {
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  height: 20px;
  padding: 0 5px;
  border-radius: 5px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(15, 23, 42, 0.04);
  color: var(--dsw-alias-label-secondary, #4b5563);
  font-family: inherit;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  outline: none;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.dp-inplace-chip-input:hover,
.dp-inplace-chip-input:focus {
  border-color: rgba(0, 129, 131, 0.48);
  background: rgba(0, 129, 131, 0.07);
  color: var(--dsw-alias-label-primary, #1f2328);
}
.dp-inplace-chip-input.is-time {
  width: 78px;
  min-width: 74px;
  padding: 0 4px;
}
.dp-inplace-chip-input.is-time::-webkit-calendar-picker-indicator {
  opacity: 0.52;
  width: 11px;
  height: 11px;
  margin-left: 1px;
  cursor: pointer;
}
.dp-inplace-chip-input.is-sup {
  width: 50px;
  min-width: 44px;
  text-align: center;
}
body[data-ds-dark-theme] .dp-inplace-chip-input {
  border-color: rgba(255, 255, 255, 0.13);
  background: rgba(255, 255, 255, 0.06);
  color: #cbd5e1;
  color-scheme: dark;
}
body[data-ds-dark-theme] .dp-inplace-chip-input:hover,
body[data-ds-dark-theme] .dp-inplace-chip-input:focus {
  border-color: var(--dp-d-accent-border, rgba(45, 212, 191, 0.48));
  background: var(--dp-d-accent-tint, rgba(45, 212, 191, 0.12));
  color: #ffffff;
}
.dp-inplace-editor.is-axis .dp-inplace-chip-input {
  height: 22px;
  border-color: rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  color-scheme: dark;
}
.dp-inplace-editor.is-axis .dp-inplace-chip-input.is-time {
  font-family: "STFangsong", Georgia, "Noto Serif CJK SC", serif;
  font-size: 14.5px;
  width: 84px;
}
.dp-inplace-editor.is-axis .dp-inplace-chip-input::placeholder {
  color: rgba(255, 255, 255, 0.54);
}
.dp-inplace-editor.is-axis .dp-inplace-chip-input:hover,
.dp-inplace-editor.is-axis .dp-inplace-chip-input:focus {
  border-color: rgba(255, 255, 255, 0.52);
  background: rgba(255, 255, 255, 0.20);
  color: #ffffff;
}
.dp-inplace-status-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: rgba(15, 23, 42, 0.05);
  color: var(--dsw-alias-label-secondary, #4b5563);
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.dp-inplace-status-chip:hover,
.dp-inplace-status-chip.is-open {
  border-color: rgba(0, 129, 131, 0.45);
  background: rgba(0, 129, 131, 0.10);
  color: #007476;
}
body[data-ds-dark-theme] .dp-inplace-status-chip {
  border-color: rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.07);
  color: #cbd5e1;
}
body[data-ds-dark-theme] .dp-inplace-status-chip:hover,
body[data-ds-dark-theme] .dp-inplace-status-chip.is-open {
  border-color: var(--dp-d-accent-border, rgba(45, 212, 191, 0.45));
  background: var(--dp-d-accent-tint, rgba(45, 212, 191, 0.14));
  color: var(--dp-d-accent-soft, #5eead4);
}
.dp-inplace-editor.is-axis .dp-inplace-status-chip {
  height: 22px;
  border-color: rgba(255, 255, 255, 0.24);
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
}
.dp-inplace-editor.is-axis .dp-inplace-status-chip:hover,
.dp-inplace-editor.is-axis .dp-inplace-status-chip.is-open {
  border-color: rgba(255, 255, 255, 0.54);
  background: rgba(255, 255, 255, 0.24);
  color: #ffffff;
}
.dp-inplace-mk-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 2px 0;
  animation: dpInplaceFade 0.12s ease-out both;
}
.dp-inplace-mk-btn {
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.13);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #525866);
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.dp-inplace-mk-btn:hover {
  background: rgba(15, 23, 42, 0.06);
  color: var(--dsw-alias-label-primary, #1f2328);
}
.dp-inplace-mk-btn.on {
  border-color: rgba(0, 129, 131, 0.48);
  background: rgba(0, 129, 131, 0.12);
  color: #007476;
  font-weight: 600;
}
body[data-ds-dark-theme] .dp-inplace-mk-btn {
  border-color: rgba(255, 255, 255, 0.14);
  color: #b4bccb;
}
body[data-ds-dark-theme] .dp-inplace-mk-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-inplace-mk-btn.on {
  border-color: var(--dp-d-accent-border, rgba(45, 212, 191, 0.45));
  background: var(--dp-d-accent-tint, rgba(45, 212, 191, 0.16));
  color: var(--dp-d-accent-soft, #5eead4);
}
.dp-inplace-editor.is-axis .dp-inplace-mk-btn {
  border-color: rgba(255, 255, 255, 0.24);
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.88);
}
.dp-inplace-editor.is-axis .dp-inplace-mk-btn:hover {
  border-color: rgba(255, 255, 255, 0.46);
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}
.dp-inplace-editor.is-axis .dp-inplace-mk-btn.on {
  border-color: rgba(255, 255, 255, 0.82);
  background: rgba(255, 255, 255, 0.26);
  color: #ffffff;
}
.dp-inplace-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 20px;
  margin-top: 2px;
}
.dp-inplace-bar-left,
.dp-inplace-bar-right {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.dp-inplace-ghost-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 19px;
  padding: 0 5px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #7b808a);
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, color 0.12s ease;
}
.dp-inplace-ghost-btn:hover {
  background: rgba(15, 23, 42, 0.07);
  color: var(--dsw-alias-label-primary, #1f2328);
}
body[data-ds-dark-theme] .dp-inplace-ghost-btn {
  color: #8c95a6;
}
body[data-ds-dark-theme] .dp-inplace-ghost-btn:hover {
  background: rgba(255, 255, 255, 0.09);
  color: #f1f5f9;
}
.dp-inplace-editor.is-axis .dp-inplace-ghost-btn {
  color: rgba(255, 255, 255, 0.68);
}
.dp-inplace-editor.is-axis .dp-inplace-ghost-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}
.dp-inplace-save-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 19px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: rgba(0, 129, 131, 0.14);
  color: #007476;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease, transform 0.1s ease;
}
.dp-inplace-save-btn:hover {
  background: #008183;
  color: #ffffff;
}
.dp-inplace-save-btn:active {
  transform: scale(0.93);
}
body[data-ds-dark-theme] .dp-inplace-save-btn {
  background: var(--dp-d-accent-tint, rgba(45, 212, 191, 0.18));
  color: var(--dp-d-accent-soft, #5eead4);
}
body[data-ds-dark-theme] .dp-inplace-save-btn:hover {
  background: var(--dp-d-accent-strong, #0d9488);
  color: #ffffff;
}
.dp-inplace-editor.is-axis .dp-inplace-save-btn {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}
.dp-inplace-editor.is-axis .dp-inplace-save-btn:hover {
  background: rgba(255, 255, 255, 0.36);
  color: #ffffff;
}
.dp-inplace-hint {
  font-size: 10px;
  line-height: 1;
  color: var(--dsw-alias-label-tertiary, #8c9099);
  opacity: 0.72;
  white-space: nowrap;
  user-select: none;
}
.dp-inplace-editor.is-axis .dp-inplace-hint {
  color: rgba(255, 255, 255, 0.52);
  opacity: 1;
}
.dp-inline-slot {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transform: translateY(-3px);
  transition: grid-template-rows 0.22s cubic-bezier(0.22, 1, 0.36, 1),
              opacity 0.18s ease,
              transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.dp-inline-slot.is-open {
  grid-template-rows: 1fr;
  opacity: 1;
  transform: translateY(0);
}
.dp-inline-slot-inner {
  min-height: 0;
  overflow: hidden;
}
.dp-inline-editor {
  margin-top: 6px;
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid rgba(0, 129, 131, 0.32);
  background: var(--dsw-alias-bg-layer-1, rgba(0, 129, 131, 0.04));
  display: flex;
  flex-direction: column;
  gap: 7px;
  text-indent: 0;
  font-size: 12px;
}
.dp-tl-item .dp-inline-editor {
  margin-top: 8px;
  margin-left: 22px;
  background: rgba(12, 20, 30, 0.56);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #ffffff;
}
.dp-inline-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.dp-inline-badge {
  font-size: 11px;
  font-weight: 600;
  color: #008183;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.dp-tl-item .dp-inline-badge {
  color: #7dd3fc;
}
.dp-inline-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
}
.dp-inline-field {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  opacity: 0.88;
}
/* # danger-approved: fix inline-editor Cancel/close button white-on-white inversion in light theme inside dark timeline cards */
.dp-tl-item .dp-inline-editor .dp-date-input,
.dp-tl-item .dp-inline-editor .dp-inline-textarea {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.3);
  color: #ffffff;
  color-scheme: dark;
}
.dp-tl-item .dp-inline-editor .dp-date-input::placeholder,
.dp-tl-item .dp-inline-editor .dp-inline-textarea::placeholder {
  color: rgba(255, 255, 255, 0.52);
}
.dp-tl-item .dp-inline-editor .dp-seg {
  border-color: rgba(255, 255, 255, 0.3);
}
.dp-tl-item .dp-inline-editor .dp-seg-btn {
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
}
.dp-tl-item .dp-inline-editor .dp-seg-btn:hover:not(.on) {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}
.dp-tl-item .dp-inline-editor .dp-seg-btn.on {
  background: rgba(255, 255, 255, 0.24);
  color: #ffffff;
}
.dp-tl-item .dp-inline-editor .dp-btn {
  border-color: rgba(255, 255, 255, 0.3);
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}
.dp-tl-item .dp-inline-editor .dp-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.48);
  background: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}
.dp-tl-item .dp-inline-editor .dp-btn-primary {
  border-color: #00a3a6;
  background: #008183;
  color: #ffffff;
}
.dp-tl-item .dp-inline-editor .dp-btn-primary:hover:not(:disabled) {
  border-color: #14b8a6;
  background: #00989a;
  color: #ffffff;
}
.dp-tl-item .dp-inline-editor .dp-mk-pill {
  border-color: rgba(255, 255, 255, 0.26);
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
}
.dp-tl-item .dp-inline-editor .dp-mk-pill:hover:not(.on) {
  border-color: rgba(255, 255, 255, 0.44);
  background: rgba(255, 255, 255, 0.16);
}
.dp-tl-item .dp-inline-editor .dp-mk-pill.on {
  border-color: #ffffff;
  background: rgba(255, 255, 255, 0.26);
  color: #ffffff;
}
.dp-inline-textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: 50px;
  max-height: 150px;
  resize: vertical;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, inherit);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.45;
}
.dp-inline-textarea:focus {
  outline: none;
  border-color: #008183;
  box-shadow: 0 0 0 2px rgba(0, 129, 131, 0.16);
}
.dp-inline-textarea.is-raw {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  line-height: 1.5;
}
.dp-inline-embed-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 7px;
  border-radius: 5px;
  background: rgba(0, 129, 131, 0.08);
  font-size: 11px;
  line-height: 1.35;
}
.dp-tl-item .dp-inline-embed-hint {
  background: rgba(255, 255, 255, 0.12);
}
.dp-inline-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 2px;
}
.dp-inline-hint {
  font-size: 10.5px;
  opacity: 0.62;
}

/* # danger-approved: Native Harness session-header utility button styling matching Forge/Share controls with active pressed state & compact mobile fallback */
.dp-header-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 8px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  flex: none;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.dp-header-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}
.dp-header-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12));
  color: var(--dsw-alias-label-primary, inherit);
}
.dp-header-btn[aria-pressed="true"] {
  color: var(--dsw-alias-label-primary, inherit);
  background: var(--dsw-alias-interactive-bg-active, rgba(128,128,128,0.18));
}
.dp-header-btn[aria-pressed="true"]:hover:not(:disabled) {
  color: var(--dsw-alias-label-primary, inherit);
  background: var(--dsw-alias-interactive-bg-active, rgba(128,128,128,0.22));
}
@media (max-width: 720px) {
  .dp-header-btn {
    width: 28px;
    padding: 0;
  }
  .dp-header-btn-label {
    display: none;
  }
}
.dp-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

/* # danger-approved: Obsidian Page Preview floating hover popover for wikilinks & block embeds */
@keyframes dpHoverPopIn {
  from { opacity: 0; transform: translateY(4px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.dp-hover-popover {
  position: fixed;
  z-index: 9999;
  width: min(360px, calc(100vw - 24px));
  max-height: 290px;
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #ffffff;
  color: #1f2328;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.08);
  overflow: hidden;
  animation: dpHoverPopIn 0.13s cubic-bezier(0.22, 1, 0.36, 1) both;
  font-family: "STFangsong", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
}
body[data-ds-dark-theme] .dp-hover-popover {
  background: #23262c;
  color: #e5e7eb;
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.56), 0 2px 8px rgba(0, 0, 0, 0.32);
}
.dp-hover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px 4px 12px;
  font-size: 11px;
  color: rgba(71, 85, 105, 0.86);
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
}
body[data-ds-dark-theme] .dp-hover-head {
  color: rgba(156, 163, 175, 0.85);
  border-bottom-color: rgba(255, 255, 255, 0.07);
}
.dp-hover-path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
}
.dp-hover-expand {
  flex: none;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0.72;
  transition: background-color 0.12s ease, opacity 0.12s ease;
}
.dp-hover-expand:hover {
  opacity: 1;
  background: rgba(128, 128, 128, 0.18);
}
.dp-hover-body {
  padding: 12px 14px 14px;
  overflow-y: auto;
  font-size: 15px;
  line-height: 1.55;
  word-break: break-word;
}
.dp-hover-task {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}
.dp-hover-task-icon {
  flex: none;
  margin-top: 3px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
}
.dp-hover-task-text {
  flex: 1;
  min-width: 0;
  font-size: 16px;
  line-height: 1.55;
}
.dp-hover-task-text sup,
.dp-hover-task-text sub {
  font-size: 0.76em;
  opacity: 0.78;
  margin-left: 3px;
}
.dp-hover-meta {
  margin-top: 6px;
  padding-left: 25px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  opacity: 0.65;
  line-height: 1.45;
}
.dp-hover-line {
  font-size: 13.5px;
  line-height: 1.5;
  margin-bottom: 2px;
}
.dp-hover-heading {
  font-weight: 700;
  font-size: 15px;
  margin: 4px 0 4px;
}
.dp-hover-loading {
  font-size: 12px;
  opacity: 0.68;
  padding: 6px 0;
}

/* # danger-approved: Theme-aware baseline classes for Overview Now label & DOING filter dot */
.dp-now-label {
  color: #0f766e;
}
.dp-glyph-doing-circle {
  fill: #fef08a;
  stroke: #f59e0b;
}

/* # danger-approved: Unified Dark Mode 3-Theme Engine (Ice Blue / Mist Violet / Classic Teal) covering TODO, DONE, DOING, Overview, Calendar, & Inline Editor */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme="blue"] {
  --dp-d-bg: #181a1f;
  --dp-d-card: #21242b;
  --dp-d-card-hover: #282c35;
  --dp-d-card-border: rgba(134, 178, 255, 0.085);
  --dp-d-card-hover-border: rgba(110, 155, 242, 0.22);
  --dp-d-todo-ring: #7c94bf;
  --dp-d-done-bg: #1b1e25;
  --dp-d-done-hover-bg: #20242d;
  --dp-d-done-border: rgba(110, 155, 242, 0.07);
  --dp-d-done-title: #838ca0;
  --dp-d-accent: #6e9bf2;
  --dp-d-accent-soft: #a3c3ff;
  --dp-d-accent-strong: #4a7be0;
  --dp-d-accent-tint: rgba(110, 155, 242, 0.15);
  --dp-d-accent-tint-hover: rgba(110, 155, 242, 0.24);
  --dp-d-accent-border: rgba(110, 155, 242, 0.30);
  --dp-d-prog-grad: linear-gradient(90deg, #4370cf 0%, #86b2ff 100%);
  --dp-d-prog-glow: 0 0 8px rgba(110, 155, 242, 0.28);
  --dp-d-glint: linear-gradient(90deg, transparent, rgba(134, 178, 255, 0.9) 48%, rgba(255, 255, 255, 0.94) 66%, transparent);
  --dp-d-oneoff-bg: #1e2432;
  --dp-d-oneoff-hover: #242c3d;
  --dp-d-oneoff-bar: #6e9bf2;
  --dp-d-oneoff-border: rgba(110, 155, 242, 0.28);
  --dp-d-oneoff-badge-bg: rgba(110, 155, 242, 0.18);
  --dp-d-oneoff-badge-fg: #a3c3ff;
  /* # danger-approved: warm amber-gold DOING card in Dark Mode so CalDAV (cool theme accent) and DOING never clash */
  --dp-d-doing-bg: #2b2416;
  --dp-d-doing-hover: #352c1b;
  --dp-d-doing-bar: #fbbf24;
  --dp-d-doing-border: rgba(251, 191, 36, 0.34);
  --dp-d-doing-badge-bg: rgba(251, 191, 36, 0.18);
  --dp-d-doing-badge-fg: #fde68a;
  --dp-d-done-fg: #5e88d6;
  --dp-d-done-hover: #7ea5ef;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme="violet"] {
  --dp-d-bg: #17171b;
  --dp-d-card: #212127;
  --dp-d-card-hover: #282830;
  --dp-d-card-border: rgba(177, 165, 250, 0.085);
  --dp-d-card-hover-border: rgba(167, 154, 246, 0.22);
  --dp-d-todo-ring: #968cb8;
  --dp-d-done-bg: #1b1a21;
  --dp-d-done-hover-bg: #212029;
  --dp-d-done-border: rgba(167, 154, 246, 0.075);
  --dp-d-done-title: #8b879b;
  --dp-d-accent: #a79af6;
  --dp-d-accent-soft: #c9c1fc;
  --dp-d-accent-strong: #7466d6;
  --dp-d-accent-tint: rgba(167, 154, 246, 0.16);
  --dp-d-accent-tint-hover: rgba(167, 154, 246, 0.25);
  --dp-d-accent-border: rgba(167, 154, 246, 0.30);
  --dp-d-prog-grad: linear-gradient(90deg, #6b5ec9 0%, #b1a5fa 100%);
  --dp-d-prog-glow: 0 0 8px rgba(167, 154, 246, 0.28);
  --dp-d-glint: linear-gradient(90deg, transparent, rgba(177, 165, 250, 0.9) 48%, rgba(255, 255, 255, 0.94) 66%, transparent);
  --dp-d-oneoff-bg: #232031;
  --dp-d-oneoff-hover: #2b273c;
  --dp-d-oneoff-bar: #a79af6;
  --dp-d-oneoff-border: rgba(167, 154, 246, 0.28);
  --dp-d-oneoff-badge-bg: rgba(167, 154, 246, 0.18);
  --dp-d-oneoff-badge-fg: #c9c1fc;
  --dp-d-doing-bg: #2b2416;
  --dp-d-doing-hover: #352c1b;
  --dp-d-doing-bar: #fbbf24;
  --dp-d-doing-border: rgba(251, 191, 36, 0.34);
  --dp-d-doing-badge-bg: rgba(251, 191, 36, 0.18);
  --dp-d-doing-badge-fg: #fde68a;
  --dp-d-done-fg: #8c7fe0;
  --dp-d-done-hover: #a79af6;
}
/* # danger-approved: third Dark Mode preset restoring Classic Teal with refined dark contrast & clean teal progress gradient */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme="teal"] {
  --dp-d-bg: #171a1a;
  --dp-d-card: #202424;
  --dp-d-card-hover: #272c2c;
  --dp-d-card-border: rgba(45, 212, 191, 0.085);
  --dp-d-card-hover-border: rgba(45, 212, 191, 0.22);
  --dp-d-todo-ring: #7ba39f;
  --dp-d-done-bg: #1a1e1e;
  --dp-d-done-hover-bg: #202525;
  --dp-d-done-border: rgba(45, 212, 191, 0.07);
  --dp-d-done-title: #818f8e;
  --dp-d-accent: #2dd4bf;
  --dp-d-accent-soft: #5eead4;
  --dp-d-accent-strong: #008183;
  --dp-d-accent-tint: rgba(45, 212, 191, 0.14);
  --dp-d-accent-tint-hover: rgba(45, 212, 191, 0.22);
  --dp-d-accent-border: rgba(45, 212, 191, 0.28);
  --dp-d-prog-grad: linear-gradient(90deg, #008183 0%, #2dd4bf 100%);
  --dp-d-prog-glow: 0 0 8px rgba(45, 212, 191, 0.28);
  --dp-d-glint: linear-gradient(90deg, transparent, rgba(45, 212, 191, 0.92) 48%, rgba(255, 255, 255, 0.95) 66%, transparent);
  --dp-d-oneoff-bg: #1c2828;
  --dp-d-oneoff-hover: #223232;
  --dp-d-oneoff-bar: #2dd4bf;
  --dp-d-oneoff-border: rgba(45, 212, 191, 0.28);
  --dp-d-oneoff-badge-bg: rgba(45, 212, 191, 0.16);
  --dp-d-oneoff-badge-fg: #99f6e4;
  --dp-d-doing-bg: #2b2416;
  --dp-d-doing-hover: #352c1b;
  --dp-d-doing-bar: #fbbf24;
  --dp-d-doing-border: rgba(251, 191, 36, 0.34);
  --dp-d-doing-badge-bg: rgba(251, 191, 36, 0.18);
  --dp-d-doing-badge-fg: #fde68a;
  --dp-d-done-fg: #2ea89c;
  --dp-d-done-hover: #45c7b8;
}

/* # danger-approved: Complete zero-leak Dark Mode Theme Engine covering TODO/DONE/DOING, Overview, calendar, tools, & inline editor */
@keyframes dpDarkDoingPulse {
  0%, 100% {
    box-shadow: 0 0 0 3px var(--dp-d-accent-tint), 0 0 8px var(--dp-d-accent-border);
  }
  50% {
    box-shadow: 0 0 0 5.5px var(--dp-d-accent-tint-hover), 0 0 13px var(--dp-d-accent-border);
  }
}
@keyframes dpDarkDoingPopIn {
  0% {
    transform: scale(0.985);
    box-shadow: inset 2.5px 0 0 var(--dp-d-accent), 0 0 0 transparent;
  }
  42% {
    transform: scale(1.018);
    box-shadow: inset 2.5px 0 0 var(--dp-d-accent-soft), 0 8px 22px var(--dp-d-accent-tint-hover);
  }
  100% {
    transform: scale(1);
    box-shadow: inset 2.5px 0 0 var(--dp-d-accent);
  }
}
@keyframes dpDarkCardFlash {
  0% { box-shadow: 0 0 0 0 var(--dp-d-accent-border); }
  40% { box-shadow: 0 0 0 5px var(--dp-d-accent-tint-hover); }
  100% { box-shadow: 0 0 0 0 transparent; }
}

/* Surfaces, Topbar, Overview Now, & Progress Bars */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pane-list,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-cal-dock,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-day-group-head {
  background: var(--dp-d-bg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-day-pill-chip {
  background: var(--dp-d-card-hover);
  color: #e4e6ee;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-now-label {
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item {
  background: var(--dp-d-card);
  border: 1px solid var(--dp-d-card-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item:hover {
  background: var(--dp-d-card-hover);
  border-color: var(--dp-d-card-hover-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-done {
  background: var(--dp-d-done-bg);
  border-color: var(--dp-d-done-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-done:hover {
  background: var(--dp-d-done-hover-bg);
  border-color: var(--dp-d-card-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-done .dp-list-title {
  color: var(--dp-d-done-title);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-just-done {
  background: var(--dp-d-accent-tint);
  border-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-just-done .dp-list-title {
  text-decoration-color: var(--dp-d-done-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-card-flash {
  animation: dpDarkCardFlash 0.9s ease-out;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-editing {
  border-color: var(--dp-d-accent-border);
  box-shadow: 0 4px 16px var(--dp-d-accent-tint);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-top-prog-fill,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-prog-fill {
  background: var(--dp-d-prog-grad);
  box-shadow: var(--dp-d-prog-glow);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-top-prog-glint {
  background: var(--dp-d-glint);
  box-shadow: var(--dp-d-prog-glow);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-range-loading-bar::after,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-range-shimmer-bar {
  background: linear-gradient(90deg, transparent, var(--dp-d-accent-strong) 45%, var(--dp-d-accent) 70%, transparent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-refresh-btn.is-syncing {
  border-color: var(--dp-d-accent-border);
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent);
}

/* TODO & DONE Checkboxes + Filter Glyphs */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-check-btn {
  color: var(--dp-d-todo-ring);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-check-btn.is-cal {
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-check-btn.is-pushed {
  color: var(--dp-d-accent-soft);
  opacity: 0.85;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-check-btn:hover:not(:disabled) {
  color: var(--dp-d-accent);
  background: var(--dp-d-accent-tint);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-check-btn.done {
  color: var(--dp-d-done-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-check-btn.done:hover:not(:disabled) {
  color: var(--dp-d-done-hover);
  background: var(--dp-d-accent-tint);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-glyph-doing-circle {
  fill: var(--dp-d-accent);
  stroke: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pill-glyph.is-pending {
  color: var(--dp-d-todo-ring);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pill-glyph.is-done {
  color: var(--dp-d-done-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pill.on .dp-pill-glyph.is-pending {
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pill.on .dp-pill-glyph.is-done {
  color: var(--dp-d-done-hover);
}

/* One-off CalDAV & Active DOING Card + Sticky DOING Dock (zero amber/orange clash) */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-oneoff-cal {
  background: var(--dp-d-oneoff-bg);
  border-color: var(--dp-d-oneoff-border);
  box-shadow: inset 2.5px 0 0 var(--dp-d-oneoff-bar);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-oneoff-cal:hover {
  background: var(--dp-d-oneoff-hover);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-oneoff-cal .dp-check-btn {
  color: var(--dp-d-oneoff-bar);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-oneoff-cal .dp-check-btn:hover:not(:disabled) {
  color: var(--dp-d-oneoff-badge-fg);
  background: var(--dp-d-oneoff-badge-bg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-oneoff-badge {
  background: var(--dp-d-oneoff-badge-bg);
  color: var(--dp-d-oneoff-badge-fg);
}
/* # danger-approved: exact Version A (d649ed8) borderless warm-espresso Dark List DOING + gentle pale-gold bead (no harsh yellow box border) */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing {
  background: linear-gradient(96deg, #3c2614 0%, #312115 55%, #2a1d14 100%);
  border-color: transparent;
  box-shadow: inset 3px 0 0 #fbbf24, inset 0 1px 0 rgba(254, 240, 138, 0.14);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing:hover {
  background: linear-gradient(96deg, #472d17 0%, #3a2719 55%, #322217 100%);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-just-doing {
  animation: dpDarkDoingPopIn 0.44s cubic-bezier(0.22, 1, 0.36, 1) both;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-title {
  color: #fef9c3;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-sub,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-sub-meta {
  color: rgba(254, 243, 199, 0.78);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-sub-meta.is-cal {
  color: var(--dp-d-doing-badge-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-rich a.internal-link,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-rich a.day-planner-embed-link {
  color: #fef3c7;
  border-bottom-color: var(--dp-d-doing-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-embed-chip {
  background: var(--dp-d-doing-badge-bg);
  color: var(--dp-d-doing-badge-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-star-btn,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-more-btn {
  color: rgba(254, 243, 199, 0.78);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-list-star-btn.is-starred {
  color: var(--dp-d-doing-bar, #fbbf24);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-doing-badge {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  border-radius: 4px;
  corner-shape: round;
  box-shadow: none;
  background: var(--dp-d-doing-badge-bg);
  color: var(--dp-d-doing-badge-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-doing-badge-dot {
  background: var(--dp-d-doing-bar, #fbbf24);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-check-btn.doing {
  border: none;
  border-radius: 50%;
  corner-shape: round;
  /* # danger-approved: gentle pale-gold Version A bead on Dark List DOING */
  background: #fcd34d;
  color: #451a03;
  box-shadow: 0 0 0 3px rgba(254, 240, 138, 0.22), 0 0 8px rgba(251, 191, 36, 0.34);
  animation: dpDoingPulse 2.4s ease-in-out infinite;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-just-doing .dp-check-btn.doing {
  animation: dpBeadBloom 0.34s cubic-bezier(0.34, 1.56, 0.64, 1) both, dpDarkDoingPulse 2.4s ease-in-out 0.36s infinite;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-check-btn.doing:hover:not(:disabled) {
  background: #ffffff;
  color: var(--dp-d-accent-strong);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-check-btn.is-syncing::before,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-check-btn.is-committed::after,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-check-btn.is-syncing::before,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-check-btn.is-committed::after {
  border-color: var(--dp-d-accent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-tag-chip {
  background: rgba(255, 255, 255, 0.08);
  color: #cfd5e3;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock {
  /* # danger-approved: align Dark Mode sticky DOING dock with Version A warm-espresso + pale-gold dot */
  background: linear-gradient(96deg, #3c2614 0%, #312115 55%, #2a1d14 100%);
  border-bottom: 1px solid rgba(251, 191, 36, 0.20);
  box-shadow: inset 3px 0 0 #fbbf24, 0 2px 10px rgba(0, 0, 0, 0.28);
  color: #fef9c3;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock-title {
  color: #fef9c3;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock-count {
  border-color: rgba(251, 191, 36, 0.36);
  background: rgba(251, 191, 36, 0.16);
  color: #fde68a;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock-count:hover {
  background: rgba(251, 191, 36, 0.28);
  border-color: rgba(251, 191, 36, 0.62);
  color: #fef9c3;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock-dot {
  border-radius: 50%;
  corner-shape: round;
  background: #fcd34d;
  box-shadow: 0 0 0 3px rgba(254, 240, 138, 0.22), 0 0 8px rgba(251, 191, 36, 0.34);
  animation: dpDoingPulse 2.4s ease-in-out infinite;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock-meta {
  color: rgba(236, 240, 250, 0.78);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock-btn {
  border-color: var(--dp-d-doing-border);
  background: rgba(255, 255, 255, 0.08);
  color: #eef1f8;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock-btn:hover {
  background: var(--dp-d-accent-tint-hover);
  border-color: var(--dp-d-accent);
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-doing-dock-btn.is-done:hover {
  background: var(--dp-d-done-fg);
  border-color: var(--dp-d-done-hover);
  color: #12161a;
}

/* Filter bar, Day Group Headers (incl. 11/27 Fr Today), Pills, Badges, & Links */
/* # danger-approved: preserve clamped amber warning badge in Dark Mode */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pill.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pill-recurring.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-day-group-head.is-today .dp-day-pill-chip,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-day-tag.is-cal-only,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-drag-pill:not(.is-clamped) {
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-day-focus-btn:hover {
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-range-info-banner {
  background: var(--dp-d-accent-tint);
  color: #b4bac8;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pill-glyph.is-cal,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-sub-meta.is-cal,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-date-trigger-icon,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-date-trigger.open .dp-date-trigger-caret,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-cal-toggle.open .dp-list-cal-caret,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-proj-icon,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-dock-ghost-btn.accent,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-top-stat.is-bumped,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-star-btn:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-star-btn.is-starred {
  color: var(--dp-d-accent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-embed-chip {
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-embed-chip:hover {
  background: var(--dp-d-accent-tint-hover);
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-rich a.day-planner-embed-link {
  border-bottom-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-rich a.day-planner-embed-link:hover {
  color: var(--dp-d-accent-soft);
  border-bottom-color: var(--dp-d-accent);
  background: var(--dp-d-accent-tint);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-rich a.internal-link:not(.day-planner-embed-link) {
  color: var(--dp-d-accent-soft);
  border-bottom-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-rich a.internal-link:not(.day-planner-embed-link):hover {
  color: #ffffff;
  background: var(--dp-d-accent-tint);
  border-bottom-color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-chip:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-chip.is-active {
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-bar {
  background: var(--dp-d-done-bg);
  border-bottom-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-bar-title,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-back-btn,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-pill:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-scope-btn:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-empty-btn,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-bar-clear:hover {
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-back-btn,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-empty-btn {
  background: var(--dp-d-accent-tint);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-back-btn:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-pill:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-bar-clear:hover {
  background: var(--dp-d-accent-tint-hover);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-pill.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tag-scope-btn.on {
  background: var(--dp-d-accent-strong);
  color: #ffffff;
}

/* Mini Calendar, Settings Panel, Tools Tabs, Inline Editor, Toast, & Jump-to-Now */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-cal-span-badge,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-day-tag.is-today,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.is-selected:not(.in-range) .dp-cal-num,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range.is-range-endcap .dp-cal-num,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-month-btn.is-selected,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-btn-primary,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tl-item .dp-inline-editor .dp-btn-primary,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-switch-row.on .dp-switch-track,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-switch-track.on {
  background: var(--dp-d-accent-strong);
  border-color: var(--dp-d-accent-strong);
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range.is-range-endcap .dp-cal-num {
  box-shadow: 0 1px 4px var(--dp-d-accent-tint-hover);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.is-selected:not(.in-range):hover .dp-cal-num,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-btn-primary:hover:not(:disabled),
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tl-item .dp-inline-editor .dp-btn-primary:hover:not(:disabled) {
  background: var(--dp-d-accent);
  border-color: var(--dp-d-accent);
  color: #13151b;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range {
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.is-today:not(.is-selected):not(.in-range) .dp-cal-num {
  box-shadow: inset 0 0 0 1.4px var(--dp-d-accent-border);
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range.is-today .dp-cal-num {
  background: var(--dp-d-accent-soft);
  color: #12141a;
  box-shadow: 0 0 0 1.5px var(--dp-d-bg), 0 0 0 2.8px var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-month-btn.is-cur:not(.is-selected) {
  border-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-month-btn.is-cur:not(.is-selected),
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-foot-btn.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-preset-btn.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-btn-active,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-mk-pill.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-mk-chip.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-toggle-chip.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-switch-row.on .dp-switch-icon,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-delay-live-badge,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-inline-badge,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tl-item .dp-inline-badge,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-inline-embed-hint,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-swipe-btn.is-doing {
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-inline-embed-hint {
  background: var(--dp-d-accent-tint);
}
/* # danger-approved: keep Dark Mode calendar dots visible inside solid selected/endcap/today circles */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-dot {
  background: var(--dp-d-accent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-dot.is-cal-oneoff {
  background: var(--dp-d-oneoff-bar);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.is-selected .dp-cal-dot,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.is-range-endcap .dp-cal-dot {
  background: rgba(255, 255, 255, 0.90);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range.is-today .dp-cal-dot {
  background: rgba(18, 20, 26, 0.72);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-cal-preset-btn.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-mk-pill.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-mk-chip.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-toggle-chip.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-btn-active,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-cal-toggle.open,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-cal-toggle.has-range,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-date-trigger.open {
  border-color: var(--dp-d-accent-border);
  background: var(--dp-d-accent-tint);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-date-trigger:hover {
  border-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-tools-tab.on {
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
  box-shadow: inset 0 0 0 1px var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-action-tile:hover:not(:disabled) {
  background: var(--dp-d-accent-tint);
  border-color: var(--dp-d-accent-border);
  color: #f4f6fb;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-action-tile:hover:not(:disabled) .dp-action-tile-ico {
  background: var(--dp-d-accent-tint-hover);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-switch-row.on,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-pref-group .dp-switch-row.on {
  background: var(--dp-d-accent-tint);
  border-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-delay-num-box:focus-within,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-inline-textarea:focus {
  border-color: var(--dp-d-accent-border);
  box-shadow: 0 0 0 2px var(--dp-d-accent-tint);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-swipe-btn.is-doing {
  background: var(--dp-d-accent-tint);
  border-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-swipe-btn.is-doing:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-swipe-wrap.is-tl .dp-swipe-btn.is-doing {
  background: var(--dp-d-accent-strong);
  border-color: var(--dp-d-accent-border);
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-swipe-wrap.is-tl .dp-swipe-btn.is-doing:hover {
  /* # danger-approved: keep crisp white DOING label & icon on Dark Axis swipe hover instead of harsh black #13151b */
  background: color-mix(in srgb, var(--dp-d-accent-strong) 82%, var(--dp-d-accent) 18%);
  border-color: var(--dp-d-accent-soft);
  color: #ffffff;
  box-shadow: 0 2px 10px color-mix(in srgb, var(--dp-d-accent-strong) 42%, transparent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-swipe-btn.is-todo {
  background: var(--dp-d-card-hover);
  border-color: var(--dp-d-card-hover-border);
  color: #dce1ec;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-swipe-btn.is-todo:hover {
  background: var(--dp-d-accent-tint);
  border-color: var(--dp-d-accent-border);
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-mode-btn.on {
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-inline-editor {
  border-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-inline-editor-title {
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-note-line.hi {
  border-left-color: var(--dp-d-accent);
  background: var(--dp-d-accent-tint);
}
/* # danger-approved: use neutral accent-tinted card surface for Dark Mode ok toast & protect one-off projected CalDAV cards from .is-caldav-proj override */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-toast.ok {
  background: color-mix(in srgb, var(--dp-d-card) 92%, var(--dp-d-accent) 8%);
  border-color: var(--dp-d-accent-border);
  border-left: 3px solid var(--dp-d-accent);
  color: #eef1f8;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-jump-now-btn.is-dir-down,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-jump-now-btn.is-dir-up {
  /* # danger-approved: G3 softened daytime frosted ice-glass pill across all 3 Dark Mode themes */
  background: rgba(255, 255, 255, 0.11);
  border-color: rgba(255, 255, 255, 0.22);
  color: rgba(245, 248, 252, 0.94);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.30);
  box-shadow:
    0 8px 22px rgba(0, 0, 0, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.20);
  backdrop-filter: blur(15px) saturate(150%);
  -webkit-backdrop-filter: blur(15px) saturate(150%);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-jump-now-btn.is-dir-down .dp-jump-now-dot,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-jump-now-btn.is-dir-up .dp-jump-now-dot {
  background: rgba(245, 248, 252, 0.94);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.22);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-jump-now-btn.is-dir-down:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-jump-now-btn.is-dir-up:hover {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.38);
  color: #ffffff;
  transform: translateY(-1px);
  box-shadow:
    0 10px 26px rgba(0, 0, 0, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.30);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-jump-now-btn.is-dir-down:hover .dp-jump-now-dot,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-jump-now-btn.is-dir-up:hover .dp-jump-now-dot {
  background: #ffffff;
  box-shadow: 0 0 0 2.5px rgba(255, 255, 255, 0.34);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-caldav-proj:not(.is-oneoff-cal) {
  background: var(--dp-d-card);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-caldav-proj:not(.is-oneoff-cal):hover {
  background: var(--dp-d-card-hover);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-zoom-row input[type="range"] {
  accent-color: var(--dp-d-accent);
}

/* # danger-approved: Complete Zero-Leak Unified Light Mode 3-Theme Accent Engine (Blue / Violet / Classic Teal) — unifies 100% of Light Mode accent surfaces (progress, calendar range/ring/dots/dock, filter bar, projected & one-off CalDAV cards, links, chips, tags, tools, inline/in-place editors, toast) while keeping DOING warm light-yellow */
@keyframes dpLightCardFlash {
  0% { box-shadow: 0 0 0 0 var(--dp-l-accent-ring, rgba(0, 129, 131, 0.75)); }
  40% { box-shadow: 0 0 0 5px var(--dp-l-accent-border, rgba(0, 129, 131, 0.38)); }
  100% { box-shadow: 0 0 0 0 transparent; }
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme="blue"] {
  --dp-l-accent: #2563eb;
  --dp-l-accent-hover: #1d4ed8;
  --dp-l-accent-deep: #1e40af;
  --dp-l-accent-soft: #3b82f6;
  --dp-l-accent-tint: rgba(37, 99, 235, 0.10);
  --dp-l-accent-tint-strong: rgba(37, 99, 235, 0.16);
  --dp-l-accent-tint-hover: rgba(37, 99, 235, 0.20);
  --dp-l-accent-border: rgba(37, 99, 235, 0.30);
  --dp-l-accent-border-strong: rgba(37, 99, 235, 0.56);
  --dp-l-accent-ring: rgba(37, 99, 235, 0.72);
  --dp-l-accent-shadow: rgba(37, 99, 235, 0.28);
  --dp-l-cal-proj-bg: #eef4ff;
  --dp-l-cal-proj-hover: #e3ecff;
  --dp-l-cal-bg: #f3f7ff;
  --dp-l-cal-hover: #e7f0ff;
  --dp-l-cal-border: rgba(37, 99, 235, 0.22);
  --dp-l-cal-badge-bg: rgba(37, 99, 235, 0.12);
  --dp-l-cal-badge-fg: #1d4ed8;
  --dp-l-tag-bar-bg: rgba(37, 99, 235, 0.055);
  --dp-l-tag-bar-border: rgba(37, 99, 235, 0.15);
  --dp-l-prog-grad: linear-gradient(90deg, #1d4ed8 0%, #60a5fa 100%);
  --dp-l-glint: linear-gradient(90deg, transparent, rgba(96, 165, 250, 0.92) 48%, rgba(255, 255, 255, 0.95) 66%, transparent);
  --dp-l-glint-shadow: 0 0 8px rgba(59, 130, 246, 0.65);
  --dp-l-shimmer: linear-gradient(90deg, transparent, #2563eb 45%, #60a5fa 70%, transparent);
  --dp-l-toast-bg: color-mix(in srgb, #ffffff 96%, #2563eb 4%);
  --dp-l-done-fg: #2563eb;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme="violet"] {
  --dp-l-accent: #7c3aed;
  --dp-l-accent-hover: #6d28d9;
  --dp-l-accent-deep: #5b21b6;
  --dp-l-accent-soft: #8b5cf6;
  --dp-l-accent-tint: rgba(124, 58, 237, 0.10);
  --dp-l-accent-tint-strong: rgba(124, 58, 237, 0.16);
  --dp-l-accent-tint-hover: rgba(124, 58, 237, 0.20);
  --dp-l-accent-border: rgba(124, 58, 237, 0.30);
  --dp-l-accent-border-strong: rgba(124, 58, 237, 0.56);
  --dp-l-accent-ring: rgba(124, 58, 237, 0.72);
  --dp-l-accent-shadow: rgba(124, 58, 237, 0.28);
  --dp-l-cal-proj-bg: #f3efff;
  --dp-l-cal-proj-hover: #e9e2ff;
  --dp-l-cal-bg: #f6f3ff;
  --dp-l-cal-hover: #ede7ff;
  --dp-l-cal-border: rgba(124, 58, 237, 0.22);
  --dp-l-cal-badge-bg: rgba(124, 58, 237, 0.12);
  --dp-l-cal-badge-fg: #6d28d9;
  --dp-l-tag-bar-bg: rgba(124, 58, 237, 0.055);
  --dp-l-tag-bar-border: rgba(124, 58, 237, 0.15);
  --dp-l-prog-grad: linear-gradient(90deg, #6d28d9 0%, #a78bfa 100%);
  --dp-l-glint: linear-gradient(90deg, transparent, rgba(167, 139, 250, 0.92) 48%, rgba(255, 255, 255, 0.95) 66%, transparent);
  --dp-l-glint-shadow: 0 0 8px rgba(139, 92, 246, 0.65);
  --dp-l-shimmer: linear-gradient(90deg, transparent, #7c3aed 45%, #a78bfa 70%, transparent);
  --dp-l-toast-bg: color-mix(in srgb, #ffffff 96%, #7c3aed 4%);
  --dp-l-done-fg: #7c3aed;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme="teal"] {
  --dp-l-accent: #008183;
  --dp-l-accent-hover: #007072;
  --dp-l-accent-deep: #005b5d;
  --dp-l-accent-soft: #00a396;
  --dp-l-accent-tint: rgba(0, 129, 131, 0.11);
  --dp-l-accent-tint-strong: rgba(0, 129, 131, 0.17);
  --dp-l-accent-tint-hover: rgba(0, 129, 131, 0.21);
  --dp-l-accent-border: rgba(0, 129, 131, 0.32);
  --dp-l-accent-border-strong: rgba(0, 129, 131, 0.56);
  --dp-l-accent-ring: rgba(0, 129, 131, 0.72);
  --dp-l-accent-shadow: rgba(0, 129, 131, 0.28);
  --dp-l-cal-proj-bg: #edf7f7;
  --dp-l-cal-proj-hover: #e3f3f3;
  --dp-l-cal-bg: #f0fafa;
  --dp-l-cal-hover: #e3f5f5;
  --dp-l-cal-border: rgba(0, 129, 131, 0.22);
  --dp-l-cal-badge-bg: rgba(0, 129, 131, 0.12);
  --dp-l-cal-badge-fg: #006d6f;
  --dp-l-tag-bar-bg: rgba(0, 129, 131, 0.055);
  --dp-l-tag-bar-border: rgba(0, 129, 131, 0.14);
  --dp-l-prog-grad: linear-gradient(90deg, #008183, #4d194d);
  --dp-l-glint: linear-gradient(90deg, transparent, rgba(45, 212, 191, 0.92) 48%, rgba(255, 255, 255, 0.95) 66%, transparent);
  --dp-l-glint-shadow: 0 0 8px rgba(45, 212, 191, 0.72);
  --dp-l-shimmer: linear-gradient(90deg, transparent, #008183 45%, #2dd4bf 70%, transparent);
  --dp-l-toast-bg: color-mix(in srgb, #ffffff 96%, #008183 4%);
  --dp-l-done-fg: #008b8d;
}

/* Light Mode Topbar, Progress, Shimmer, Syncing, & Flash */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-top-prog-fill,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-prog-fill {
  background: var(--dp-l-prog-grad);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-top-prog-glint {
  background: var(--dp-l-glint);
  box-shadow: var(--dp-l-glint-shadow);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-range-shimmer-bar {
  background: var(--dp-l-shimmer);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-refresh-btn.is-syncing {
  border-color: var(--dp-l-accent-border);
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-top-stat.is-bumped,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-now-label {
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-card-flash {
  animation: dpLightCardFlash 1.4s ease-out 1;
}

/* Light Mode Calendar Dock, Mini-Calendar Range Track, Endpoints, Today Ring, Dots, & Presets */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-date-trigger:hover {
  border-color: var(--dp-l-accent-border-strong);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-date-trigger.open {
  border-color: var(--dp-l-accent);
  background: var(--dp-l-accent-tint);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-cal-toggle.open,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-cal-toggle.has-range {
  background: var(--dp-l-accent-tint);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-date-trigger-icon,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-date-trigger.open .dp-date-trigger-caret,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-cal-toggle.open .dp-list-cal-caret,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-dock-ghost-btn.accent,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-foot-btn.on {
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.is-today:not(.is-selected):not(.in-range) .dp-cal-num {
  box-shadow: inset 0 0 0 1.4px var(--dp-l-accent-border-strong);
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.is-selected:not(.in-range) .dp-cal-num,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range.is-range-endcap .dp-cal-num,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-month-btn.is-selected,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-cal-span-badge,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-day-tag.is-today {
  background: var(--dp-l-accent);
  border-color: var(--dp-l-accent);
  color: #ffffff;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.is-selected:not(.in-range):hover .dp-cal-num {
  background: var(--dp-l-accent-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range {
  background: var(--dp-l-accent-tint-strong);
  color: var(--dp-l-accent-deep);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range.is-range-endcap .dp-cal-num {
  box-shadow: 0 1px 4px var(--dp-l-accent-shadow);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range.is-today .dp-cal-num {
  background: var(--dp-l-accent-hover);
  color: #ffffff;
  box-shadow: 0 0 0 1.5px var(--dsw-alias-bg-layer-1, #ffffff), 0 0 0 2.8px var(--dp-l-accent-ring);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-dot,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-dot.is-cal-oneoff {
  background: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.is-selected .dp-cal-dot,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.is-range-endcap .dp-cal-dot,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-cell.in-range.is-today .dp-cal-dot {
  background: rgba(255, 255, 255, 0.90);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-drag-pill:not(.is-clamped) {
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-preset-btn.on {
  border-color: var(--dp-l-accent);
  background: var(--dp-l-accent-tint-strong);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-month-btn.is-cur:not(.is-selected) {
  border-color: var(--dp-l-accent-border-strong);
  color: var(--dp-l-accent);
}

/* Light Mode Filter Bar, Day Group Headers, & Range Banner */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-pill.on,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-pill-recurring.on {
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-pill-glyph.is-cal {
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-pill-glyph.is-done {
  color: var(--dp-l-done-fg);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-day-group-head.is-today .dp-day-pill-chip {
  background: var(--dp-l-accent-tint-strong);
  color: var(--dp-l-accent-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-day-tag.is-cal-only {
  background: var(--dp-l-cal-badge-bg);
  color: var(--dp-l-cal-badge-fg);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-day-focus-btn:hover {
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-range-info-banner {
  background: var(--dp-l-accent-tint);
}

/* Light Mode CalDAV Cards (Projected & One-off), Task Cards, Checkboxes, Links, & Carry-over Chips */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item.is-caldav-proj:not(.is-oneoff-cal) {
  background: var(--dp-l-cal-proj-bg);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item.is-caldav-proj:not(.is-oneoff-cal):hover {
  background: var(--dp-l-cal-proj-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item.is-oneoff-cal {
  background: var(--dp-l-cal-bg);
  box-shadow: inset 2.5px 0 0 var(--dp-l-accent), inset 0 0 0 1px var(--dp-l-cal-border);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item.is-oneoff-cal:hover {
  background: var(--dp-l-cal-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item.is-oneoff-cal .dp-check-btn,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-check-btn.is-cal,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-cal-proj-icon,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-sub-meta.is-cal {
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-check-btn.is-pushed {
  color: var(--dp-l-accent-soft);
  opacity: 0.88;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-oneoff-badge {
  background: var(--dp-l-cal-badge-bg);
  color: var(--dp-l-cal-badge-fg);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-check-btn:not(.doing):hover:not(:disabled) {
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-check-btn.done {
  color: var(--dp-l-done-fg);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-check-btn.is-syncing::before {
  border-color: var(--dp-l-accent-border-strong);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-check-btn.is-committed::after {
  border-color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item.is-just-done {
  background: var(--dp-l-accent-tint);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item.is-just-done .dp-list-title {
  text-decoration-color: var(--dp-l-accent-border-strong);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-star-btn:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-star-btn.is-starred {
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-embed-chip {
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-cal-badge-fg);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-embed-chip:hover {
  background: var(--dp-l-accent-tint-hover);
  color: var(--dp-l-accent-deep);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-rich a.internal-link,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-rich a.day-planner-embed-link {
  color: var(--dp-l-accent);
  border-bottom-color: var(--dp-l-accent-border);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-rich a.internal-link:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-list-rich a.day-planner-embed-link:hover {
  color: var(--dp-l-accent-hover);
  border-bottom-color: var(--dp-l-accent);
  background: var(--dp-l-accent-tint);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-doing-dock-btn.is-done:hover {
  background: var(--dp-l-accent);
  border-color: var(--dp-l-accent-soft);
  color: #ffffff;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-swipe-btn.is-doing {
  background: var(--dp-l-accent-tint);
  border-color: var(--dp-l-accent-border);
  color: var(--dp-l-accent-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-swipe-btn.is-doing:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-swipe-wrap.is-tl .dp-swipe-btn.is-doing {
  background: var(--dp-l-accent);
  border-color: var(--dp-l-accent);
  color: #ffffff;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-swipe-wrap.is-tl .dp-swipe-btn.is-doing:hover {
  background: var(--dp-l-accent-hover);
  border-color: var(--dp-l-accent-soft);
  color: #ffffff;
  box-shadow: 0 2px 10px var(--dp-l-accent-shadow);
}

/* Light Mode Tag Chips & Tag Aggregation Bar */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-tag-chip:hover {
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-tag-chip.is-active {
  background: var(--dp-l-accent-tint-strong);
  color: var(--dp-l-accent-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-bar {
  background: var(--dp-l-tag-bar-bg);
  border-bottom-color: var(--dp-l-tag-bar-border);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-bar-title,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-back-btn,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-empty-btn,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-scope-btn:hover {
  color: var(--dp-l-accent-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-back-btn,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-empty-btn,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-pill:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-bar-clear:hover {
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-back-btn:hover {
  background: var(--dp-l-accent-tint-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-pill.on,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tag-scope-btn.on {
  background: var(--dp-l-accent);
  color: #ffffff;
}

/* Light Mode Tools/Settings Popover, Buttons, Action Sheet, Note Preview, Toast, & Editors */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-mode-btn.on,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-switch-row.on .dp-switch-track,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-switch-track.on,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-btn-primary,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tl-item .dp-inline-editor .dp-btn-primary {
  background: var(--dp-l-accent);
  border-color: var(--dp-l-accent);
  color: #ffffff;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-btn-primary:hover:not(:disabled),
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tl-item .dp-inline-editor .dp-btn-primary:hover:not(:disabled) {
  background: var(--dp-l-accent-hover);
  border-color: var(--dp-l-accent-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-btn-active,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-toggle-chip.on,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-mk-pill.on,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item .dp-mk-chip.on,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-sheet .dp-mk-chip.on {
  background: var(--dp-l-accent-tint);
  border-color: var(--dp-l-accent-border);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-tools-tab.on {
  color: var(--dp-l-accent);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.10), 0 0 0 1px var(--dp-l-accent-border);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-switch-row.on {
  background: var(--dp-l-accent-tint);
  border-color: var(--dp-l-accent-border);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-pref-group .dp-switch-row.on {
  background: var(--dp-l-tag-bar-bg);
  border-color: transparent;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-switch-row.on .dp-switch-title,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-switch-row.on .dp-switch-icon,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-delay-live-badge,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-form-card .dp-inline-badge,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item .dp-inline-badge {
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-action-tile:hover:not(:disabled) {
  background: var(--dp-l-accent-tint);
  border-color: var(--dp-l-accent-border);
  color: var(--dp-l-accent-hover);
  box-shadow: 0 3px 10px var(--dp-l-accent-tint);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-action-tile:hover:not(:disabled) .dp-action-tile-ico {
  background: var(--dp-l-accent-tint-strong);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-delay-num-box:focus-within,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inline-textarea:focus {
  border-color: var(--dp-l-accent);
  box-shadow: 0 0 0 2px var(--dp-l-accent-tint-strong);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-zoom-row input[type="range"] {
  accent-color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-note-line.hi {
  background: var(--dp-l-accent-tint-strong);
  border-left-color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-toast.ok {
  background: var(--dp-l-toast-bg);
  border-color: var(--dp-l-accent-border);
  border-left-color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item.is-editing {
  border-color: var(--dp-l-accent-border-strong);
  box-shadow: 0 3px 14px var(--dp-l-accent-tint), 0 0 0 1px var(--dp-l-accent-border);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inplace-editor.is-list .dp-inplace-input {
  caret-color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inplace-editor.is-list .dp-inplace-chip-input:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inplace-editor.is-list .dp-inplace-chip-input:focus {
  border-color: var(--dp-l-accent-border-strong);
  background: var(--dp-l-accent-tint);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inplace-editor.is-list .dp-inplace-status-chip:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inplace-editor.is-list .dp-inplace-status-chip.is-open,
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inplace-editor.is-list .dp-inplace-mk-btn.on {
  border-color: var(--dp-l-accent-border-strong);
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inplace-editor.is-list .dp-inplace-save-btn {
  background: var(--dp-l-accent-tint-strong);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-inplace-editor.is-list .dp-inplace-save-btn:hover {
  background: var(--dp-l-accent);
  color: #ffffff;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item .dp-inline-editor {
  border-color: var(--dp-l-accent-border);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item .dp-inline-embed-hint {
  background: var(--dp-l-accent-tint);
}
/* # danger-approved: Light Mode Axis Jump-to-Now pill uses unified Plan B translucent liquid glass across all themes (classic teal / blue / violet) so no dark-surface or cobalt-dot tint overrides it */

/* # danger-approved: Native Sub-Todos UI (List Light/Dark, DOING Light/Dark, & Timeline tall/short checklist) */
.dp-sub-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 7px;
  border-radius: 999px;
  corner-shape: round;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
  background: rgba(0, 129, 131, 0.10);
  color: #007476;
  border: 1px solid rgba(0, 129, 131, 0.24);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}
.dp-sub-pill:hover {
  background: rgba(0, 129, 131, 0.18);
}
.dp-sub-pill.is-all-done {
  background: rgba(16, 185, 129, 0.14);
  color: #047857;
  border-color: rgba(16, 185, 129, 0.36);
}
/* # danger-approved: crisp frosted-white sub-todo pill on light-yellow DOING card (zero brown-yellow) */
.dp-list-item.is-doing .dp-sub-pill {
  background: rgba(255, 255, 255, 0.84);
  color: #334155;
  border-color: rgba(15, 23, 42, 0.10);
}
.dp-list-item.is-doing .dp-sub-pill:hover {
  background: #ffffff;
}
/* # danger-approved: unify Light Mode sub-todo pills (open, hover, & all-done) across blue/violet/teal */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-pill {
  background: var(--dp-l-accent-tint);
  color: var(--dp-l-accent);
  border-color: var(--dp-l-accent-border);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-pill:hover {
  background: var(--dp-l-accent-tint-hover);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-pill.is-all-done {
  background: var(--dp-l-accent-tint-strong);
  color: var(--dp-l-accent-hover);
  border-color: var(--dp-l-accent-border-strong);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-pill {
  background: var(--dp-d-accent-tint);
  color: var(--dp-d-accent-soft);
  border-color: var(--dp-d-accent-border);
}
/* # danger-approved: harmonize List dark all-done pill & mini-bar with active theme accent (no neon teal clash) */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-pill.is-all-done {
  background: var(--dp-d-accent-tint-hover, var(--dp-d-accent-tint));
  color: var(--dp-d-accent-soft);
  border-color: var(--dp-d-accent-border);
}
/* # danger-approved: silky asymmetric accordion choreography (no Frame-1 snap, no translateY bleed/AA flicker, fast fade-out before collapse, zero collapsed List flex-gap) */
.dp-sub-chev {
  display: inline-block;
  font-size: 10px;
  line-height: 1;
  transition: transform 0.26s cubic-bezier(0.32, 0.72, 0, 1);
}
.dp-sub-chev.is-open {
  transform: rotate(90deg);
}
.dp-sub-drawer {
  display: grid;
  grid-template-rows: 0fr;
  overflow-anchor: none;
  pointer-events: none;
  visibility: hidden;
  transition:
    grid-template-rows 0.24s cubic-bezier(0.4, 0, 0.2, 1),
    visibility 0s linear 0.24s;
}
.dp-sub-drawer.is-open {
  grid-template-rows: 1fr;
  pointer-events: auto;
  visibility: visible;
  transition:
    grid-template-rows 0.28s cubic-bezier(0.32, 0.72, 0, 1),
    visibility 0s linear 0s;
}
.dp-sub-drawer.is-axis {
  margin-left: -16px;
  text-indent: 0;
}
.dp-list-item > .dp-sub-drawer {
  margin-top: -6px;
}
.dp-sub-drawer-inner {
  min-height: 0;
  overflow: hidden;
  opacity: 0;
  transition: opacity 0.13s ease-out 0s;
}
.dp-sub-drawer.is-open > .dp-sub-drawer-inner {
  opacity: 1;
  transition: opacity 0.22s ease-out 0.04s;
}
@media (prefers-reduced-motion: reduce) {
  .dp-sub-drawer,
  .dp-sub-drawer-inner,
  .dp-sub-chev {
    transition: none !important;
  }
}
.dp-sub-mini-bar {
  width: 22px;
  height: 3.5px;
  border-radius: 999px;
  background: color-mix(in srgb, currentColor 22%, transparent);
  overflow: hidden;
  display: inline-block;
}
.dp-sub-mini-bar > i {
  display: block;
  height: 100%;
  background: currentColor;
  border-radius: 999px;
  transition: width 0.22s ease;
}
.dp-sublist {
  /* # danger-approved: own full 9px top spacing inside drawer-inner so collapsed List cards have 0px phantom gap */
  margin-top: 9px;
  margin-left: 24px;
  padding: 7px 2px 2px 10px;
  border-top: 1px dashed rgba(15, 23, 42, 0.10);
  border-left: 2px solid rgba(0, 129, 131, 0.26);
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
}
.dp-list-item.is-doing .dp-sublist {
  border-top-color: rgba(217, 119, 6, 0.24);
  border-left-color: rgba(217, 119, 6, 0.48);
}
/* # danger-approved: unify Light Mode sublist border across blue/violet/teal */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sublist {
  border-left-color: var(--dp-l-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sublist {
  border-top-color: rgba(255, 255, 255, 0.08);
  border-left-color: var(--dp-d-accent-border);
}
.dp-sub-row {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 3px 5px;
  border-radius: 5px;
  font-size: 12.2px;
  line-height: 1.42;
  transition: background-color 0.14s ease;
}
.dp-sub-row:hover {
  background: rgba(15, 23, 42, 0.045);
}
.dp-list-item.is-doing .dp-sub-row:hover {
  background: rgba(217, 119, 6, 0.10);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-row:hover {
  background: rgba(255, 255, 255, 0.05);
}
/* # danger-approved: delicate circular sub-todo checkboxes matching parent task rings */
.dp-sub-chk {
  width: 14px;
  height: 14px;
  margin-top: 2px;
  padding: 0;
  border-radius: 50%;
  corner-shape: round;
  flex: none;
  border: 1.4px solid #94a3b8;
  background: transparent;
  color: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}
.dp-sub-chk:hover {
  border-color: #008183;
  transform: scale(1.08);
}
.dp-sub-chk.done {
  background: #0d9488;
  border-color: #0d9488;
  color: #ffffff;
}
.dp-list-item.is-doing .dp-sub-chk {
  border-color: rgba(180, 83, 9, 0.56);
}
.dp-list-item.is-doing .dp-sub-chk.done {
  background: #d97706;
  border-color: #d97706;
  color: #ffffff;
}
/* # danger-approved: unify Light & Dark sub-todo checkbox hover/done states across blue/violet/teal */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-chk:hover {
  border-color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-chk.done {
  background: var(--dp-l-accent);
  border-color: var(--dp-l-accent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-chk {
  border-color: rgba(255, 255, 255, 0.36);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-chk:hover {
  border-color: var(--dp-d-accent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-chk.done {
  background: var(--dp-d-accent);
  border-color: var(--dp-d-accent);
  color: #14161c;
}
.dp-sub-txt {
  flex: 1;
  min-width: 0;
  word-break: break-word;
  cursor: text;
  color: #1f2937;
}
/* # danger-approved: seamless borderless in-place editor styles for Sub-Todos (List & Axis) */
.dp-sub-row.is-sub-editing {
  background: rgba(0, 129, 131, 0.06);
  box-shadow: inset 0 0 0 1px rgba(0, 129, 131, 0.28);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-row.is-sub-editing {
  background: var(--dp-l-accent-tint);
  box-shadow: inset 0 0 0 1px var(--dp-l-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-row.is-sub-editing {
  background: var(--dp-d-accent-tint);
  box-shadow: inset 0 0 0 1px var(--dp-d-accent-border);
}
.dp-sub-edit-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: flex-start;
  gap: 4px;
}
.dp-sub-edit-input {
  flex: 1;
  min-width: 0;
  display: block;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  box-shadow: none;
  resize: none;
  overflow: hidden;
  word-break: break-word;
  font: inherit;
  line-height: inherit;
  color: inherit;
  caret-color: #008183;
}
/* # danger-approved: unify Light Mode sub-todo editor caret & save button across blue/violet/teal */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-edit-input {
  caret-color: var(--dp-l-accent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-edit-input {
  color: #f1f5f9;
  caret-color: var(--dp-d-accent-soft);
}
.dp-sub-edit-actions {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding-top: 1px;
}
.dp-sub-edit-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  opacity: 0.72;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition: opacity 0.12s ease, background-color 0.12s ease;
} /* # danger-approved: exact 18px slot matching .dp-sub-del */
.dp-sub-edit-btn:hover {
  opacity: 1;
  background: rgba(15, 23, 42, 0.08);
}
.dp-sub-edit-btn.is-save {
  background: rgba(0, 129, 131, 0.14);
  color: #007476;
  opacity: 1;
}
.dp-sub-edit-btn.is-save:hover {
  background: #008183;
  color: #ffffff;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-edit-btn.is-save {
  background: var(--dp-l-accent-tint-strong);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-edit-btn.is-save:hover {
  background: var(--dp-l-accent);
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-edit-btn:hover {
  background: rgba(255, 255, 255, 0.10);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-edit-btn.is-save {
  background: var(--dp-d-accent-tint-hover, var(--dp-d-accent-tint));
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-edit-btn.is-save:hover {
  background: var(--dp-d-accent-strong);
  color: #ffffff;
}
.dp-list-item.is-doing .dp-sub-txt {
  color: #451a03;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-txt {
  color: #e4e7f0;
}
.dp-sub-txt.done {
  text-decoration: line-through;
  opacity: 0.56;
}
/* # danger-approved: identical 18px right slot for delete/save buttons so sub-todo text width & line breaks NEVER shift when entering edit mode */
.dp-sub-del {
  flex: none;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  opacity: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  line-height: 1;
  border-radius: 4px;
  cursor: pointer;
  transition: opacity 0.14s ease, background-color 0.14s ease;
}
.dp-sub-row:hover .dp-sub-del,
.dp-sub-del:focus-visible {
  opacity: 0.58;
}
.dp-sub-del:hover {
  opacity: 1 !important;
  background: rgba(239, 68, 68, 0.14);
  color: #dc2626;
}
/* # danger-approved: quiet borderless ghost quick-add row (illuminates cleanly on focus; zero clunky dashed box) */
.dp-sub-add-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 3px;
  padding: 2px 3px;
  border-radius: 4px;
  border: none;
  border-bottom: 1px solid transparent;
  background: transparent;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.dp-sub-add-row:focus-within {
  border-bottom-color: rgba(15, 23, 42, 0.24);
  background: rgba(15, 23, 42, 0.025);
}
.dp-list-item.is-doing .dp-sub-add-row:focus-within {
  border-bottom-color: rgba(180, 83, 9, 0.34);
  background: rgba(255, 255, 255, 0.45);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-add-row:focus-within {
  border-bottom-color: rgba(255, 255, 255, 0.24);
  background: rgba(255, 255, 255, 0.04);
}
.dp-sub-add-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 11.8px;
  color: inherit;
  padding: 2px 0;
}
.dp-sub-add-input::placeholder {
  color: currentColor;
  opacity: 0.46;
}
.dp-sub-collapse-btn {
  align-self: flex-start;
  border: none;
  background: transparent;
  font-size: 11px;
  color: #64748b;
  padding: 1px 4px;
  cursor: pointer;
}
.dp-list-item.is-doing .dp-sub-collapse-btn {
  color: #92400e;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-collapse-btn {
  color: #9ca3af;
}
/* # danger-approved: quiet hairline-separated sub-todo completion strip + true round capsule CTA (List Light / DOING / Blue-Violet / Dark) */
.dp-sub-alldone {
  margin-top: 4px;
  margin-left: 24px;
  padding: 6px 2px 2px;
  border: none;
  border-top: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 0;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 11.2px;
  font-weight: 500;
  color: #475569;
}
.dp-list-item.is-doing .dp-sub-alldone {
  border-top-color: rgba(180, 83, 9, 0.20);
  color: #92400e;
}
/* # danger-approved: unify Light Mode sub-todo all-done strip & CTA button across blue/violet/teal */
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-alldone {
  border-top-color: var(--dp-l-accent-border);
  color: var(--dp-l-accent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-alldone {
  border-top-color: rgba(255, 255, 255, 0.09);
  background: transparent;
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-sub-alldone {
  border-top-color: rgba(251, 191, 36, 0.24);
  color: #fde68a;
}
.dp-sub-alldone-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 11px;
  border-radius: 999px;
  corner-shape: round;
  border: 1px solid rgba(0, 129, 131, 0.30);
  background: rgba(0, 129, 131, 0.10);
  color: #0f766e;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.12s ease, box-shadow 0.15s ease;
}
.dp-sub-alldone-btn:hover {
  background: #008183;
  border-color: #008183;
  color: #ffffff;
  transform: translateY(-0.5px);
  box-shadow: 0 2px 8px rgba(0, 129, 131, 0.24);
}
.dp-sub-alldone-btn:active {
  transform: translateY(0) scale(0.97);
}
.dp-list-item.is-doing .dp-sub-alldone-btn {
  background: rgba(180, 83, 9, 0.12);
  border-color: rgba(180, 83, 9, 0.32);
  color: #92400e;
}
.dp-list-item.is-doing .dp-sub-alldone-btn:hover {
  background: #b45309;
  border-color: #b45309;
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(180, 83, 9, 0.26);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-alldone-btn {
  background: var(--dp-l-accent-tint);
  border-color: var(--dp-l-accent-border);
  color: var(--dp-l-accent);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-dark-theme] .dp-list-item:not(.is-doing) .dp-sub-alldone-btn:hover {
  background: var(--dp-l-accent);
  border-color: var(--dp-l-accent);
  color: #ffffff;
  box-shadow: 0 2px 8px var(--dp-l-accent-shadow);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-alldone-btn {
  background: var(--dp-d-accent-tint);
  border-color: var(--dp-d-accent-border);
  color: var(--dp-d-accent-soft);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-sub-alldone-btn:hover {
  background: var(--dp-d-accent-strong);
  border-color: var(--dp-d-accent);
  color: #ffffff;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-sub-alldone-btn {
  background: rgba(251, 191, 36, 0.16);
  border-color: rgba(251, 191, 36, 0.42);
  color: #fef08a;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme] .dp-list-item.is-doing .dp-sub-alldone-btn:hover {
  background: #fde047;
  border-color: #fde047;
  color: #1c1917;
  box-shadow: 0 2px 10px rgba(253, 224, 71, 0.24);
}

/* Timeline Sub-Todos badge & inline checklist */
/* # danger-approved: bottom breathing room lives inside .dp-tl-sublist (unified inside grid-template-rows instead of secondary padding-bottom animation) */
/* # danger-approved: S3 Axis Sub-Todos — frosted-glass inline progress capsule, matte luminous pearl done-state (zero neon clash), smooth branch rail, & in-place sub-todo editing */
.dp-tl-sub-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: 7px;
  padding: 1px 7px;
  border-radius: 999px;
  corner-shape: round;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
  vertical-align: 2px;
  text-indent: 0;
  background: rgba(255, 255, 255, 0.13);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: rgba(255, 255, 255, 0.94);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}
.dp-tl-sub-badge:hover {
  background: rgba(255, 255, 255, 0.22);
  border-color: rgba(255, 255, 255, 0.36);
}
.dp-tl-sub-badge.is-all-done {
  background: rgba(255, 255, 255, 0.22);
  border-color: rgba(255, 255, 255, 0.44);
  color: #ffffff;
}
.dp-tl-item.is-doing-tl .dp-tl-sub-badge.is-all-done {
  background: rgba(254, 240, 138, 0.22);
  border-color: rgba(254, 240, 138, 0.48);
  color: #fef9c3;
}
.dp-tl-sub-mbar {
  width: 22px;
  height: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  overflow: hidden;
  display: inline-block;
}
.dp-tl-sub-mbar > i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.88);
  transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.dp-tl-item.is-doing-tl .dp-tl-sub-mbar > i {
  background: #fde047;
}
.dp-tl-sublist {
  /* # danger-approved: include 4px bottom breathing room directly inside animated drawer */
  margin: 7px 0 4px 0;
  padding: 5px 8px 5px 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.10);
  border-left: 2px solid rgba(255, 255, 255, 0.28);
  border-radius: 0 7px 7px 0;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.055) 0%, transparent 100%);
  display: flex;
  flex-direction: column;
  font-family: "STFangsong", Georgia, "Noto Serif CJK SC", serif;
  font-size: 14.5px;
  line-height: 1.48;
  text-indent: 0;
}
.dp-tl-item.is-doing-tl .dp-tl-sublist {
  border-top-color: rgba(254, 240, 138, 0.22);
  border-left-color: rgba(254, 240, 138, 0.56);
}
.dp-tl-sub-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 4.5px 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.075);
  border-radius: 4px;
  cursor: default;
  transition: background-color 0.12s ease, box-shadow 0.12s ease;
}
.dp-tl-sub-row:last-of-type {
  border-bottom-color: transparent;
}
.dp-tl-sub-row:hover {
  background: rgba(255, 255, 255, 0.055);
}
.dp-tl-sub-row.is-sub-editing {
  background: rgba(255, 255, 255, 0.10);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.28);
}
.dp-tl-sub-row .dp-sub-edit-input {
  color: #ffffff;
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.20);
  caret-color: #fef08a;
}
.dp-tl-sub-row .dp-sub-edit-btn {
  color: rgba(255, 255, 255, 0.76);
}
.dp-tl-sub-row .dp-sub-edit-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}
.dp-tl-sub-row .dp-sub-edit-btn.is-save {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}
.dp-tl-sub-row .dp-sub-edit-btn.is-save:hover {
  background: rgba(255, 255, 255, 0.36);
  color: #ffffff;
}
.dp-tl-sub-chk {
  width: 14px;
  height: 14px;
  margin-top: 3.5px;
  padding: 0;
  border-radius: 50%;
  corner-shape: round;
  flex: none;
  border: 1.4px solid rgba(255, 255, 255, 0.56);
  background: transparent;
  color: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.12s ease;
}
.dp-tl-sub-chk:hover {
  border-color: #ffffff;
  background: rgba(255, 255, 255, 0.12);
  transform: scale(1.08);
}
.dp-tl-sub-chk.done {
  background: rgba(236, 242, 248, 0.90);
  border-color: rgba(236, 242, 248, 0.94);
  color: color-mix(in srgb, var(--dp-ev-bg) 72%, #0a0e16 28%);
}
.dp-tl-item.is-doing-tl .dp-tl-sub-chk.done {
  background: #fef08a;
  border-color: #fef08a;
  color: #422006;
}
.dp-tl-sub-txt {
  flex: 1;
  min-width: 0;
  cursor: text;
  color: rgba(255, 255, 255, 0.94);
}
.dp-tl-sub-txt.done {
  text-decoration: line-through;
  text-decoration-color: rgba(255, 255, 255, 0.42);
  color: rgba(255, 255, 255, 0.54);
}
/* # danger-approved: identical 18px right slot on Axis sub-todo rows so text wrapping stays pixel-identical in read & edit modes */
.dp-tl-sub-del {
  flex: none;
  width: 18px;
  height: 18px;
  margin-top: 2px;
  padding: 0;
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.62);
  opacity: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 10.5px;
  line-height: 1;
  border-radius: 4px;
  cursor: pointer;
  transition: opacity 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}
.dp-tl-sub-row:hover .dp-tl-sub-del,
.dp-tl-sub-del:focus-visible {
  opacity: 0.65;
}
.dp-tl-sub-del:hover {
  opacity: 1 !important;
  color: #fecaca;
  background: rgba(239, 68, 68, 0.22);
}
.dp-tl-sublist .dp-sub-add-row {
  margin-top: 3px;
  padding: 3px 2px 2px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  color: rgba(255, 255, 255, 0.88);
}
.dp-tl-sublist .dp-sub-add-row:focus-within {
  border-bottom-color: rgba(255, 255, 255, 0.44);
  background: rgba(255, 255, 255, 0.05);
}
.dp-tl-sublist .dp-sub-add-input::placeholder {
  color: rgba(255, 255, 255, 0.50);
  opacity: 1;
}
/* # danger-approved: borderless hairline-integrated Axis all-done footer + translucent frosted capsule CTA matching ✓ N/N badge & Plan B glass */
.dp-tl-sub-alldone {
  margin-top: 2px;
  padding: 7px 4px 5px 4px;
  border: none;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 0;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 11.2px;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: rgba(255, 255, 255, 0.76);
}
.dp-tl-item.is-doing-tl .dp-tl-sub-alldone {
  border-top-color: rgba(254, 240, 138, 0.24);
  background: transparent;
  color: rgba(254, 249, 195, 0.84);
}
.dp-tl-sub-alldone-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 11px;
  border-radius: 999px;
  corner-shape: round;
  border: 1px solid rgba(255, 255, 255, 0.36);
  background: rgba(255, 255, 255, 0.15);
  color: rgba(255, 255, 255, 0.96);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 10.8px;
  font-weight: 600;
  letter-spacing: 0.015em;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.12s ease, box-shadow 0.15s ease;
}
.dp-tl-sub-alldone-btn:hover {
  background: rgba(255, 255, 255, 0.28);
  border-color: rgba(255, 255, 255, 0.60);
  color: #ffffff;
  transform: translateY(-0.5px);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.34);
}
.dp-tl-sub-alldone-btn:active {
  transform: translateY(0) scale(0.97);
}
.dp-tl-item.is-doing-tl .dp-tl-sub-alldone-btn {
  background: rgba(254, 240, 138, 0.22);
  border-color: rgba(254, 240, 138, 0.50);
  color: #fef9c3;
  box-shadow: inset 0 1px 0 rgba(254, 249, 195, 0.26);
}
.dp-tl-item.is-doing-tl .dp-tl-sub-alldone-btn:hover {
  background: #fef08a;
  border-color: #fef08a;
  color: #422006;
  transform: translateY(-0.5px);
  box-shadow: 0 3px 12px rgba(254, 240, 138, 0.28);
}
.dp-tl-sub-more {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 11px;
  text-align: left;
  padding: 4px 2px 1px;
  cursor: pointer;
}
.dp-tl-sub-more:hover {
  color: #ffffff;
}

/* # danger-approved: Axis DOING 3-Way Glow Engine (no clunky left-edge stripe colliding with ruler ticks / now-flag) */
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="aura"] .dp-tl-item.is-doing-tl:not(.is-end-tl),
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="aura"] .dp-tl-item.is-doing-tl:not(.is-end-tl) {
  background-color: var(--dp-ev-bg);
  background-image:
    radial-gradient(ellipse 46% 110% at 62px 24px, rgba(254, 240, 138, 0.22) 0%, rgba(251, 191, 36, 0.06) 46%, transparent 78%),
    linear-gradient(96deg, rgba(254, 240, 138, 0.08) 0%, rgba(255, 255, 255, 0.03) 48%, rgba(0, 0, 0, 0.04) 100%);
  color: #ffffff;
  text-shadow: none;
  box-shadow:
    inset 0 1px 0 rgba(254, 240, 138, 0.26),
    inset 0 -1px 0 rgba(254, 240, 138, 0.14);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="aura"] .dp-tl-item.is-doing-tl:not(.is-end-tl):hover,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="aura"] .dp-tl-item.is-doing-tl:not(.is-end-tl):hover {
  background-color: var(--dp-ev-bg);
  background-image:
    radial-gradient(ellipse 52% 115% at 62px 24px, rgba(254, 240, 138, 0.28) 0%, rgba(251, 191, 36, 0.08) 50%, transparent 80%),
    linear-gradient(96deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="dusk"] .dp-tl-item.is-doing-tl:not(.is-end-tl),
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="dusk"] .dp-tl-item.is-doing-tl:not(.is-end-tl) {
  background-color: var(--dp-ev-bg);
  background-image:
    radial-gradient(ellipse 68% 140% at 56px 26px, rgba(251, 191, 36, 0.34) 0%, rgba(217, 119, 6, 0.52) 32%, rgba(168, 74, 10, 0.36) 56%, rgba(132, 52, 14, 0.08) 76%, transparent 94%),
    linear-gradient(96deg, rgba(180, 83, 9, 0.72) 0%, rgba(146, 64, 14, 0.32) 44%, transparent 82%);
  color: #ffffff;
  text-shadow: none;
  box-shadow:
    inset 0 1px 0 rgba(254, 240, 138, 0.28),
    inset 0 -1px 0 rgba(254, 240, 138, 0.14);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="dusk"] .dp-tl-item.is-doing-tl:not(.is-end-tl):hover,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="dusk"] .dp-tl-item.is-doing-tl:not(.is-end-tl):hover {
  background-color: var(--dp-ev-bg);
  background-image:
    radial-gradient(ellipse 72% 145% at 56px 26px, rgba(253, 224, 71, 0.40) 0%, rgba(217, 119, 6, 0.58) 34%, rgba(168, 74, 10, 0.40) 58%, rgba(132, 52, 14, 0.10) 78%, transparent 95%),
    linear-gradient(96deg, rgba(196, 92, 12, 0.78) 0%, rgba(154, 68, 14, 0.36) 46%, transparent 84%);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="aura"] .dp-tl-item.is-doing-tl .dp-tl-dot.dot-doing,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="aura"] .dp-tl-item.is-doing-tl .dp-tl-dot.dot-doing,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="dusk"] .dp-tl-item.is-doing-tl .dp-tl-dot.dot-doing,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="dusk"] .dp-tl-item.is-doing-tl .dp-tl-dot.dot-doing {
  background-color: #fef9c3;
  box-shadow: 0 0 0 4px rgba(254, 240, 138, 0.36), 0 0 12px rgba(251, 191, 36, 0.62);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="aura"] .dp-tl-item.is-doing-tl .dp-sec-tag,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="aura"] .dp-tl-item.is-doing-tl .dp-sec-tag,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="dusk"] .dp-tl-item.is-doing-tl .dp-sec-tag,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="dusk"] .dp-tl-item.is-doing-tl .dp-sec-tag {
  background: rgba(255, 255, 255, 0.16);
  color: rgba(255, 255, 255, 0.94);
  text-shadow: none;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="aura"] .dp-tl-item.is-doing-tl .dp-doing-badge,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="aura"] .dp-tl-item.is-doing-tl .dp-doing-badge,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="dusk"] .dp-tl-item.is-doing-tl .dp-doing-badge,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="dusk"] .dp-tl-item.is-doing-tl .dp-doing-badge {
  background: rgba(255, 253, 245, 0.96);
  color: #78350f;
  text-shadow: none;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="aura"] .dp-tl-item.is-doing-tl .dp-doing-badge-dot,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="aura"] .dp-tl-item.is-doing-tl .dp-doing-badge-dot,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="dusk"] .dp-tl-item.is-doing-tl .dp-doing-badge-dot,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="dusk"] .dp-tl-item.is-doing-tl .dp-doing-badge-dot {
  background: #d97706;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="aura"] .dp-swipe-wrap.is-tl.is-doing-tl,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="aura"] .dp-swipe-wrap.is-tl.is-doing-tl,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="dusk"] .dp-swipe-wrap.is-tl.is-doing-tl,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="dusk"] .dp-swipe-wrap.is-tl.is-doing-tl {
  background: color-mix(in srgb, var(--dp-ev-bg) 82%, #000000 18%);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="aura"] .dp-swipe-wrap.is-tl.is-doing-tl .dp-swipe-tray,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="aura"] .dp-swipe-wrap.is-tl.is-doing-tl .dp-swipe-tray,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-doing-light="dusk"] .dp-swipe-wrap.is-tl.is-doing-tl .dp-swipe-tray,
body[data-ds-dark-theme] .dp-root[data-dp-axis-doing-dark="dusk"] .dp-swipe-wrap.is-tl.is-doing-tl .dp-swipe-tray {
  background: linear-gradient(90deg, color-mix(in srgb, var(--dp-ev-bg) 76%, #000000 24%) 0%, var(--dp-ev-bg) 100%);
}
/* # danger-approved: Light Mode Axis DONE/TODO contrast presets — graphite (Tune A #2d3542 + 0.80 clear text), steel (Tune B #3f4a59 + 0.84 silver text, default), smoked (Tune C 14% theme + 86% #3c4654 + 0.84 silver text); classic preserves untouched original CSS */

/* Tune A: Deep Graphite (#2d3542 + 0.80 clear silver text) */
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) {
  background-color: #2d3542;
  color: rgba(236, 242, 248, 0.82);
  border-bottom-color: rgba(255, 255, 255, 0.085);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl):hover {
  background-color: #353f4e;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-title {
  color: rgba(241, 245, 249, 0.84);
  text-shadow: none;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-endtime {
  color: rgba(203, 213, 225, 0.68);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy {
  color: rgba(232, 238, 245, 0.80);
  text-shadow: none;
  text-decoration: line-through;
  text-decoration-color: rgba(203, 213, 225, 0.46);
  text-decoration-thickness: 1.15px;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sup,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sub {
  color: rgba(203, 213, 225, 0.72);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link {
  color: rgba(241, 245, 249, 0.84);
  background-color: rgba(255, 255, 255, 0.08);
  text-decoration: line-through;
  text-decoration-color: rgba(203, 213, 225, 0.44);
  text-decoration-thickness: 1.1px;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link:hover {
  color: #ffffff;
  background-color: rgba(255, 255, 255, 0.16);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.day-planner-embed-link {
  background-color: rgba(255, 255, 255, 0.08);
  border-left-color: rgba(203, 213, 225, 0.45);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-sec-tag {
  background: rgba(255, 255, 255, 0.11);
  color: rgba(226, 232, 240, 0.82);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-more-btn {
  color: rgba(226, 232, 240, 0.66);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done {
  background-color: #a8b7be;
  color: #242b36;
  box-shadow: 0 0 0 1.5px #2d3542;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done:hover {
  background-color: #dbe4e8;
  color: #1a202a;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-swipe-wrap.is-tl.is-done-tl {
  background: #242b36;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="graphite"] .dp-swipe-wrap.is-tl.is-done-tl .dp-swipe-tray {
  background: linear-gradient(90deg, #212832 0%, #2d3542 100%);
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

/* Tune B: Steel Graphite (#3f4a59 + 0.84 crisp silver text — Default) */
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) {
  background-color: #3f4a59;
  color: rgba(244, 247, 250, 0.86);
  border-bottom-color: rgba(255, 255, 255, 0.10);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl):hover {
  background-color: #485465;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-title {
  color: rgba(248, 250, 252, 0.88);
  text-shadow: none;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-endtime {
  color: rgba(216, 225, 235, 0.74);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy {
  color: rgba(241, 245, 249, 0.84);
  text-shadow: none;
  text-decoration: line-through;
  text-decoration-color: rgba(226, 232, 240, 0.48);
  text-decoration-thickness: 1.15px;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sup,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sub {
  color: rgba(216, 225, 235, 0.78);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link {
  color: rgba(248, 250, 252, 0.88);
  background-color: rgba(255, 255, 255, 0.10);
  text-decoration: line-through;
  text-decoration-color: rgba(226, 232, 240, 0.46);
  text-decoration-thickness: 1.1px;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link:hover {
  color: #ffffff;
  background-color: rgba(255, 255, 255, 0.18);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.day-planner-embed-link {
  background-color: rgba(255, 255, 255, 0.10);
  border-left-color: rgba(226, 232, 240, 0.48);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-sec-tag {
  background: rgba(255, 255, 255, 0.14);
  color: rgba(241, 245, 249, 0.88);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-more-btn {
  color: rgba(226, 232, 240, 0.72);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done {
  background-color: #c3d0d6;
  color: #2e3744;
  box-shadow: 0 0 0 1.5px #3f4a59;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done:hover {
  background-color: #e9f0f4;
  color: #232b36;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-swipe-wrap.is-tl.is-done-tl {
  background: #333d4a;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="steel"] .dp-swipe-wrap.is-tl.is-done-tl .dp-swipe-tray {
  background: linear-gradient(90deg, #303946 0%, #3f4a59 100%);
  border-bottom-color: rgba(255, 255, 255, 0.10);
}

/* Tune C: Smoked Teal-Steel (14% axis ramp + 86% #3c4654 + 0.84 crisp silver text) */
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 14%, #3c4654 86%);
  color: rgba(244, 247, 250, 0.86);
  border-bottom-color: rgba(255, 255, 255, 0.10);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl):hover {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 20%, #455161 80%);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-title {
  color: rgba(248, 250, 252, 0.88);
  text-shadow: none;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-endtime {
  color: rgba(216, 228, 232, 0.74);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy {
  color: rgba(241, 247, 249, 0.84);
  text-shadow: none;
  text-decoration: line-through;
  text-decoration-color: rgba(220, 234, 236, 0.48);
  text-decoration-thickness: 1.15px;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sup,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sub {
  color: rgba(216, 228, 232, 0.78);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link {
  color: rgba(248, 250, 252, 0.88);
  background-color: rgba(255, 255, 255, 0.10);
  text-decoration: line-through;
  text-decoration-color: rgba(220, 234, 236, 0.46);
  text-decoration-thickness: 1.1px;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link:hover,
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link:hover {
  color: #ffffff;
  background-color: rgba(255, 255, 255, 0.18);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.day-planner-embed-link {
  background-color: rgba(255, 255, 255, 0.10);
  border-left-color: rgba(220, 234, 236, 0.48);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-sec-tag {
  background: rgba(255, 255, 255, 0.14);
  color: rgba(241, 247, 249, 0.88);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-more-btn {
  color: rgba(220, 234, 236, 0.72);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done {
  background-color: color-mix(in srgb, #bdd1d3 82%, var(--dp-ev-bg) 18%);
  color: color-mix(in srgb, var(--dp-ev-bg) 22%, #26313d 78%);
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--dp-ev-bg) 14%, #3c4654 86%);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done:hover {
  background-color: #e4f0f1;
  color: #1f2b34;
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-swipe-wrap.is-tl.is-done-tl {
  background: color-mix(in srgb, var(--dp-ev-bg) 12%, #313a46 88%);
}
body:not([data-ds-dark-theme]) .dp-root[data-dp-axis-light-tone="smoked"] .dp-swipe-wrap.is-tl.is-done-tl .dp-swipe-tray {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dp-ev-bg) 12%, #2d3642 88%) 0%,
    color-mix(in srgb, var(--dp-ev-bg) 14%, #3c4654 86%) 100%
  );
  border-bottom-color: rgba(255, 255, 255, 0.10);
}
/* # danger-approved: leave TODO cards 100% original gradient/border untouched under all Light Tone presets */

/* # danger-approved: Dark Mode Axis DONE/TODO contrast presets — slate (Pure Matte Charcoal Slate, no bright far-left stripe) & obsidian (Recessed Obsidian); classic preserves untouched original CSS */
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) {
  background-color: #161920;
  color: rgba(203, 213, 225, 0.56);
  border-bottom-color: rgba(255, 255, 255, 0.055);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl):hover {
  background-color: #1c2029;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.045);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-title {
  color: rgba(203, 213, 225, 0.56);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-endtime {
  color: rgba(148, 163, 184, 0.45);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy {
  color: rgba(203, 213, 225, 0.54);
  text-decoration: line-through;
  text-decoration-color: rgba(148, 163, 184, 0.30);
  text-decoration-thickness: 1px;
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sup,
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy sub {
  color: rgba(148, 163, 184, 0.52);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link,
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link {
  color: rgba(203, 213, 225, 0.58);
  background-color: rgba(255, 255, 255, 0.045);
  text-decoration: line-through;
  text-decoration-color: rgba(148, 163, 184, 0.30);
  text-decoration-thickness: 1px;
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link:hover,
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link:hover {
  color: rgba(241, 245, 249, 0.90);
  background-color: rgba(255, 255, 255, 0.11);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-sec-tag {
  background: rgba(255, 255, 255, 0.065);
  color: rgba(190, 202, 218, 0.58);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done {
  /* # danger-approved: D3 cool matte silver-grey bead matching timeline stem with crisp dark cutout check */
  background-color: #737b7e;
  color: #13161c;
  box-shadow: 0 0 0 1.5px #161920;
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done:hover {
  background-color: #b4bec2;
  color: #101318;
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-swipe-wrap.is-tl.is-done-tl {
  background: #12151b;
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="slate"] .dp-swipe-wrap.is-tl.is-done-tl .dp-swipe-tray {
  background: linear-gradient(90deg, #101319 0%, #161920 100%);
}
/* # danger-approved: leave TODO cards 100% original gradient/border untouched under slate tone */

body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl) {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 14%, #13161c 86%);
  color: rgba(203, 213, 225, 0.56);
  border-bottom-color: rgba(255, 255, 255, 0.06);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl):hover {
  background-color: color-mix(in srgb, var(--dp-ev-bg) 22%, #171b23 78%);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-title {
  color: rgba(196, 208, 224, 0.56);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-endtime {
  color: rgba(148, 163, 184, 0.46);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy {
  color: rgba(203, 213, 225, 0.54);
  text-decoration: line-through;
  text-decoration-color: rgba(148, 163, 184, 0.30);
  text-decoration-thickness: 1px;
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.internal-link,
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-ei-copy a.external-link {
  color: rgba(203, 213, 225, 0.58);
  background-color: rgba(255, 255, 255, 0.04);
  text-decoration: line-through;
  text-decoration-color: rgba(148, 163, 184, 0.30);
  text-decoration-thickness: 1px;
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-sec-tag {
  background: rgba(255, 255, 255, 0.06);
  color: rgba(186, 198, 214, 0.58);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-tl-item.is-done-tl:not(.is-end-tl) .dp-tl-dot.dot-done {
  background-color: color-mix(in srgb, #8ea4a8 60%, var(--dp-ev-bg) 40%);
  color: #12151b;
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--dp-ev-bg) 14%, #13161c 86%);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-swipe-wrap.is-tl.is-done-tl {
  background: color-mix(in srgb, var(--dp-ev-bg) 10%, #101318 90%);
}
body[data-ds-dark-theme] .dp-root[data-dp-axis-dark-tone="obsidian"] .dp-swipe-wrap.is-tl.is-done-tl .dp-swipe-tray {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dp-ev-bg) 10%, #0e1116 90%) 0%,
    color-mix(in srgb, var(--dp-ev-bg) 14%, #13161c 86%) 100%
  );
}
/* # danger-approved: leave TODO cards 100% original gradient/border untouched under obsidian tone */

/* # danger-approved: luminous hairline focus ring on DOING & DONE Axis cards during in-place editing without disturbing glow/bg */
body .dp-root .dp-tl-item.is-editing.is-doing-tl:not(.is-end-tl) {
  box-shadow:
    inset 0 1px 0 rgba(254, 240, 138, 0.56),
    inset 0 -1px 0 rgba(254, 240, 138, 0.48);
}
body .dp-root .dp-tl-item.is-editing.is-done-tl:not(.is-end-tl) {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.36),
    inset 0 -1px 0 rgba(255, 255, 255, 0.36);
}

/* ===== # danger-approved: Dark List 3-way style presets (aura default | dusk | accent) + shared micro-fixes ===== */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"],
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] {
  --dp-d-urgent: #f87171;
  --dp-d-done-strike: rgba(131, 140, 160, 0.5);
  --dp-d-doing-bead-glow: 0 0 0 2.5px rgba(254, 240, 138, 0.18), 0 0 6px rgba(251, 191, 36, 0.26);
  --dp-d-doing-bg: #21242b;
  --dp-d-doing-border: rgba(251, 191, 36, 0.22);
  --dp-d-oneoff-bg: #1e2432;
  --dp-d-oneoff-hover: #242c3d;
  --dp-d-oneoff-bar: #6e9bf2;
  --dp-d-oneoff-border: rgba(110, 155, 242, 0.28);
  --dp-d-oneoff-badge-bg: rgba(110, 155, 242, 0.18);
  --dp-d-oneoff-badge-fg: #a3c3ff;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] {
  --dp-d-doing-bar: #fbbf24;
  --dp-d-doing-badge-bg: rgba(251, 191, 36, 0.16);
  --dp-d-doing-badge-fg: #fde68a;
  --dp-d-doing-title: #fef9e7;
  --dp-d-doing-sub: rgba(254, 243, 199, 0.72);
  --dp-d-doing-bead: #fcd34d;
  --dp-d-doing-bead-check: #451a03;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] {
  --dp-d-doing-bar: #f59e0b;
  --dp-d-doing-badge-bg: rgba(245, 158, 11, 0.16);
  --dp-d-doing-badge-fg: #fcd34d;
  --dp-d-doing-title: #fffaf0;
  --dp-d-doing-sub: rgba(253, 230, 186, 0.74);
  --dp-d-doing-bead: #fbbf24;
  --dp-d-doing-bead-check: #451a03;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] {
  --dp-d-urgent: #f87171;
  --dp-d-done-strike: rgba(131, 140, 160, 0.5);
  --dp-d-doing-bg: color-mix(in srgb, var(--dp-d-accent) 14%, var(--dp-d-card));
  --dp-d-doing-hover: color-mix(in srgb, var(--dp-d-accent) 20%, var(--dp-d-card-hover));
  --dp-d-doing-bar: var(--dp-d-accent);
  --dp-d-doing-border: color-mix(in srgb, var(--dp-d-accent) 28%, transparent);
  --dp-d-doing-badge-bg: color-mix(in srgb, var(--dp-d-accent) 19%, transparent);
  --dp-d-doing-badge-fg: var(--dp-d-accent-soft);
  --dp-d-doing-title: color-mix(in srgb, var(--dp-d-accent-soft) 38%, #ffffff);
  --dp-d-doing-sub: color-mix(in srgb, var(--dp-d-accent-soft) 76%, transparent);
  --dp-d-doing-bead: var(--dp-d-accent);
  --dp-d-doing-bead-check: #0d1117;
  --dp-d-doing-bead-glow: 0 0 0 2.5px color-mix(in srgb, var(--dp-d-accent) 20%, transparent), 0 0 6px color-mix(in srgb, var(--dp-d-accent) 24%, transparent);
  --dp-d-oneoff-bg: #1e2128;
  --dp-d-oneoff-hover: #23262e;
  --dp-d-oneoff-bar: #7c8798;
  --dp-d-oneoff-border: rgba(148, 163, 184, 0.26);
  --dp-d-oneoff-badge-bg: rgba(148, 163, 184, 0.14);
  --dp-d-oneoff-badge-fg: #cbd5e1;
}

/* Aura / Dusk base TODO card tokens (dark blue baseline) */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item {
  background: #21242b;
  border-color: rgba(134, 178, 255, 0.085);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item:hover {
  background: #282c35;
  border-color: rgba(110, 155, 242, 0.22);
}

/* Aura / Dusk DONE tokens */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-done,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-done {
  background: #1b1e25;
  border-color: rgba(110, 155, 242, 0.07);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-done:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-done:hover {
  background: #20242d;
  border-color: rgba(134, 178, 255, 0.085);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-done .dp-list-title,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-done .dp-list-title {
  color: #838ca0;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-done .dp-check-btn,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-done .dp-check-btn {
  color: #5e88d6;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-done .dp-check-btn:hover:not(:disabled),
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-done .dp-check-btn:hover:not(:disabled) {
  color: #7ea5ef;
}

/* Aura / Dusk One-off CalDAV tokens */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-oneoff-cal,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-oneoff-cal {
  background: #1e2432;
  border-color: rgba(110, 155, 242, 0.28);
  box-shadow: inset 2.5px 0 0 #6e9bf2;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-oneoff-cal:hover,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-oneoff-cal:hover {
  background: #242c3d;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-oneoff-cal .dp-check-btn,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-oneoff-cal .dp-check-btn {
  color: #6e9bf2;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-oneoff-badge,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-oneoff-badge {
  background: rgba(110, 155, 242, 0.18);
  color: #a3c3ff;
}

/* Accent One-off CalDAV neutral gray tokens */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-list-item.is-oneoff-cal {
  background: #1e2128;
  border-color: rgba(148, 163, 184, 0.26);
  box-shadow: inset 2.5px 0 0 #7c8798;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-list-item.is-oneoff-cal:hover {
  background: #23262e;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-list-item.is-oneoff-cal .dp-check-btn {
  color: #94a3b8;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-list-item.is-oneoff-cal .dp-check-btn:hover:not(:disabled) {
  color: #cbd5e1;
  background: rgba(148, 163, 184, 0.14);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-oneoff-badge {
  background: rgba(148, 163, 184, 0.14);
  color: #cbd5e1;
}

/* Shared DONE strikethrough & just-done/editing preservation across all 3 styles */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-done .dp-list-title,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-just-done .dp-list-title {
  text-decoration-color: rgba(131, 140, 160, 0.5);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-just-done {
  background: var(--dp-d-accent-tint);
  border-color: var(--dp-d-accent-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-editing {
  border-color: var(--dp-d-accent-border);
  box-shadow: 0 4px 16px var(--dp-d-accent-tint);
}

/* Shared DOING typography, tag chips, badge pill & bead glow across all 3 styles */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-title {
  color: var(--dp-d-doing-title);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-sub,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-sub-meta {
  color: var(--dp-d-doing-sub);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-sub-meta.is-cal {
  color: var(--dp-d-doing-sub);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-rich a.internal-link,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-rich a.day-planner-embed-link {
  color: var(--dp-d-doing-title);
  border-bottom-color: var(--dp-d-doing-border);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-embed-chip {
  background: var(--dp-d-doing-badge-bg);
  color: var(--dp-d-doing-badge-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-star-btn,
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-more-btn {
  color: var(--dp-d-doing-sub);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-list-star-btn.is-starred {
  color: var(--dp-d-doing-bar);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-doing-badge {
  border-radius: 999px;
  box-shadow: none;
  background: var(--dp-d-doing-badge-bg);
  color: var(--dp-d-doing-badge-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-doing-badge-dot {
  background: var(--dp-d-doing-bar);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-tag-chip {
  background: rgba(255, 255, 255, 0.065);
  color: #cfd5e3;
  border: none;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-tag-chip:hover {
  background: rgba(255, 255, 255, 0.11);
  color: #e6ebf5;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-doing .dp-check-btn.doing {
  background: var(--dp-d-doing-bead);
  color: var(--dp-d-doing-bead-check);
  box-shadow: var(--dp-d-doing-bead-glow);
}

/* Aura DOING background (star-aura radial glow) */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-doing {
  background-color: #21242b;
  background-image:
    radial-gradient(ellipse 58% 122% at 36px 50%, rgba(254, 240, 138, 0.22) 0%, rgba(251, 191, 36, 0.07) 46%, transparent 78%),
    linear-gradient(96deg, rgba(254, 240, 138, 0.06), rgba(255, 255, 255, 0.02) 48%, rgba(0, 0, 0, 0.04));
  border-color: transparent;
  box-shadow:
    inset 2.5px 0 0 #fbbf24,
    inset 0 1px 0 rgba(254, 240, 138, 0.20),
    inset 0 -1px 0 rgba(254, 240, 138, 0.08);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-list-item.is-doing:hover {
  background-color: #21242b;
  background-image:
    radial-gradient(ellipse 58% 122% at 36px 50%, rgba(254, 240, 138, 0.28) 0%, rgba(251, 191, 36, 0.08) 46%, transparent 78%),
    linear-gradient(96deg, rgba(254, 240, 138, 0.07), rgba(255, 255, 255, 0.025) 48%, rgba(0, 0, 0, 0.04));
}

/* Dusk DOING background (low-saturation warm dusk wash) */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-doing {
  background: linear-gradient(100deg, rgba(180, 83, 9, 0.28) 0%, rgba(120, 53, 15, 0.12) 42%, #21242b 78%);
  border-color: rgba(251, 191, 36, 0.22);
  box-shadow: inset 2.5px 0 0 #f59e0b;
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-list-item.is-doing:hover {
  background: linear-gradient(100deg, rgba(180, 83, 9, 0.36) 0%, rgba(120, 53, 15, 0.16) 42%, #282c35 78%);
}

/* Accent DOING background (theme accent tint) */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-list-item.is-doing {
  background: color-mix(in srgb, var(--dp-d-accent) 14%, var(--dp-d-card));
  border-color: color-mix(in srgb, var(--dp-d-accent) 28%, transparent);
  box-shadow: inset 2.5px 0 0 var(--dp-d-accent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-list-item.is-doing:hover {
  background: color-mix(in srgb, var(--dp-d-accent) 20%, var(--dp-d-card-hover));
}

/* Urgent [!] card tokens across all 3 styles */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-urgent {
  background: #21242b;
  border-color: rgba(248, 113, 113, 0.16);
  box-shadow: inset 2.5px 0 0 var(--dp-d-urgent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-urgent:hover {
  background: #282c35;
  border-color: rgba(248, 113, 113, 0.24);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-list-item.is-urgent .dp-check-btn {
  color: var(--dp-d-urgent);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-list-item.is-urgent {
  border-color: rgba(248, 113, 113, 0.22);
}

/* Sticky DOING dock synchronized to selected Dark List style */
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-doing-dock {
  border-bottom: 1px solid var(--dp-d-doing-border);
  box-shadow: inset 2.5px 0 0 var(--dp-d-doing-bar), 0 2px 10px rgba(0, 0, 0, 0.28);
  color: var(--dp-d-doing-title);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-doing-dock-title {
  color: var(--dp-d-doing-title);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-doing-dock-count {
  border-color: var(--dp-d-doing-border);
  background: var(--dp-d-doing-badge-bg);
  color: var(--dp-d-doing-badge-fg);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-doing-dock-count:hover {
  background: var(--dp-d-doing-badge-bg);
  border-color: var(--dp-d-doing-bar);
  color: var(--dp-d-doing-title);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-doing-dock-dot {
  background: var(--dp-d-doing-bead);
  box-shadow: var(--dp-d-doing-bead-glow);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-doing-dock-meta {
  color: var(--dp-d-doing-sub);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme]:is([data-dp-list-dark-style="aura"],[data-dp-list-dark-style="dusk"],[data-dp-list-dark-style="accent"]) .dp-doing-dock-btn {
  border-color: var(--dp-d-doing-border);
  background: rgba(255, 255, 255, 0.08);
  color: var(--dp-d-doing-title);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="aura"] .dp-doing-dock {
  background-color: #21242b;
  background-image:
    radial-gradient(ellipse 58% 122% at 36px 50%, rgba(254, 240, 138, 0.22) 0%, rgba(251, 191, 36, 0.07) 46%, transparent 78%),
    linear-gradient(96deg, rgba(254, 240, 138, 0.06), rgba(255, 255, 255, 0.02) 48%, rgba(0, 0, 0, 0.04));
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="dusk"] .dp-doing-dock {
  background: linear-gradient(100deg, rgba(180, 83, 9, 0.28) 0%, rgba(120, 53, 15, 0.12) 42%, #21242b 78%);
}
body[data-ds-dark-theme] .dp-root[data-dp-dark-theme][data-dp-list-dark-style="accent"] .dp-doing-dock {
  background: color-mix(in srgb, var(--dp-d-accent) 14%, var(--dp-d-card));
}
`;

function injectStyles() {
  if (typeof document === "undefined") return;
  const existing = document.querySelector('style[data-plugin="dsh-day-planner"][data-path="src/client.tsx"]');
  if (existing) {
    existing.textContent = CSS;
    return;
  }
  const el = document.createElement("style");
  el.dataset.plugin = PLUGIN_ID;
  el.dataset.path = "src/client.tsx";
  el.textContent = CSS;
  document.head.appendChild(el);
}

function PlannerIcon({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 2v4" />
      <path d="M16 2v4" />
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M3 10h18" />
      <path d="m9 16 2 2 4-4" />
    </svg>
  );
}

function fmtDuration(mins: number): string {
  if (!mins || mins <= 0) return "0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

// # danger-approved: pure UTC date-range math helpers (31-day cap)
function isoToUtcMs(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || "").trim());
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function diffIsoDaysClient(a: string, b: string): number {
  const ma = isoToUtcMs(a);
  const mb = isoToUtcMs(b);
  if (!Number.isFinite(ma) || !Number.isFinite(mb)) return 0;
  return Math.round((mb - ma) / 86_400_000);
}

function clampRangeToMax(
  anchorIso: string,
  targetIso: string,
  maxDays = MAX_RANGE_DAYS,
): { start: string; end: string; days: number; clamped: boolean } {
  const diff = diffIsoDaysClient(anchorIso, targetIso);
  const maxOffset = Math.max(0, maxDays - 1);
  if (Math.abs(diff) <= maxOffset) {
    const start = diff >= 0 ? anchorIso : targetIso;
    const end = diff >= 0 ? targetIso : anchorIso;
    return { start, end, days: Math.abs(diff) + 1, clamped: false };
  }
  const signed = diff > 0 ? maxOffset : -maxOffset;
  const clampedTarget = shiftDate(anchorIso, signed);
  const start = signed >= 0 ? anchorIso : clampedTarget;
  const end = signed >= 0 ? clampedTarget : anchorIso;
  return { start, end, days: maxDays, clamped: true };
}

function formatCompactRangeLabel(start: string, end: string): string {
  if (!start) return "--";
  if (!end || start === end) return start.slice(5);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const sameMonth = sameYear && start.slice(5, 7) === end.slice(5, 7);
  if (sameMonth) return `${start.slice(5)}~${end.slice(8)}`;
  return `${start.slice(5)}~${end.slice(5)}`;
}

// # danger-approved: pure UTC calendar grid helpers (Monday-first, zero timezone drift)
function parseIsoDateParts(iso: string): { year: number; month: number; day: number; weekdayMon0: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || "").trim());
  if (!m) return null;
  const year = Number.parseInt(m[1], 10);
  const month = Number.parseInt(m[2], 10);
  const day = Number.parseInt(m[3], 10);
  const dt = new Date(Date.UTC(year, month - 1, day));
  const sun0 = dt.getUTCDay();
  const weekdayMon0 = (sun0 + 6) % 7;
  return { year, month, day, weekdayMon0 };
}

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const m = /^(\d{4})-(\d{2})$/.exec((ym || "").trim());
  const now = new Date();
  const y = m ? Number.parseInt(m[1], 10) : now.getUTCFullYear();
  const mo = m ? Number.parseInt(m[2], 10) : now.getUTCMonth() + 1;
  const dt = new Date(Date.UTC(y, mo - 1 + deltaMonths, 1));
  return dt.toISOString().slice(0, 7);
}

interface CalCell {
  iso: string;
  day: number;
  inMonth: boolean;
  isWeekend: boolean;
}

function buildCalendarCells(viewYear: number, viewMonth: number): CalCell[] {
  const firstDt = new Date(Date.UTC(viewYear, viewMonth - 1, 1));
  const firstMon0 = (firstDt.getUTCDay() + 6) % 7;
  const cells: CalCell[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(Date.UTC(viewYear, viewMonth - 1, 1 - firstMon0 + i));
    const iso = dt.toISOString().slice(0, 10);
    const mon0 = (dt.getUTCDay() + 6) % 7;
    cells.push({
      iso,
      day: dt.getUTCDate(),
      inMonth: dt.getUTCFullYear() === viewYear && dt.getUTCMonth() + 1 === viewMonth,
      isWeekend: mon0 >= 5,
    });
  }
  return cells;
}

function readLocal(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, val: string): void {
  try {
    window.localStorage.setItem(key, val);
  } catch {
    /* ignore */
  }
}

function applyGlobalFont(enabled: boolean) {
  if (typeof document === "undefined") return;
  let el = document.querySelector('style[data-plugin="dsh-day-planner-global-font"][data-path="src/client.tsx"]');
  if (!enabled) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("style");
    (el as HTMLStyleElement).dataset.plugin = "dsh-day-planner-global-font";
    (el as HTMLStyleElement).dataset.path = "src/client.tsx";
    document.head.appendChild(el);
  }
  el.textContent = `
    :root, body {
      --dsw-font-family: "STFangsong", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif !important;
      font-family: "STFangsong", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif !important;
    }
  `;
}

// # danger-approved: play official kapishdima/soundcn CC0 audio samples via soundcn Web Audio engine
function playDoneChime(soundId: DoneSoundId = "success-chime"): void {
  try {
    if (typeof window === "undefined") return;
    const preset = SOUNDCN_PRESETS.find((p) => p.id === soundId) || SOUNDCN_PRESETS[0];
    void playSoundcn(preset.asset.dataUri, { volume: 0.72 }).catch(() => {
      /* ignore playback errors so task completion is never affected */
    });
  } catch {
    /* ignore audio errors */
  }
}

function isDarkTheme(): boolean {
  try {
    return typeof document !== "undefined" && document.body.hasAttribute("data-ds-dark-theme");
  } catch {
    return false;
  }
}

// # danger-approved: animated CheckGlyph & deterministic task identity/progress helpers
function CheckGlyph({ size = 12, strokeWidth = 2.6 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg
      className="dp-check-svg"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.2 8.4 L6.5 11.7 L12.8 4.4" />
    </svg>
  );
}

// # danger-approved: authentic Obsidian alternate-checkbox rich-text SVG glyphs (matching user's exact Obsidian theme)
function ObsidianStatusGlyph({
  status,
  size = 16,
}: {
  status: string;
  size?: number;
}) {
  const s = status || " ";
  if (s === "all") {
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <path d="M2.6 4.2h10.8M2.6 8h10.8M2.6 11.8h7.2" />
      </svg>
    );
  }
  if (s === "x" || s === "X") {
    return (
      <svg className="dp-check-svg" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
        <circle cx="8" cy="8" r="6.8" fill="currentColor" />
        <path
          d="M4.8 8.3 7.1 10.6 11.4 5.6"
          fill="none"
          stroke="var(--dsw-alias-bg-base, #141619)"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (s === "<") {
    // Exact minimal filled calendar glyph matching Obsidian alternate checkboxes (no outer circle)
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
        <rect x="2.2" y="3.3" width="11.6" height="10.4" rx="2.1" fill="currentColor" opacity="0.88" />
        <path d="M5.2 2v2.2M10.8 2v2.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="2.2" y="6.1" width="11.6" height="1.15" fill="var(--dsw-alias-bg-base, #1e2024)" opacity="0.72" />
      </svg>
    );
  }
  if (s === ">") {
    // Exact crisp solid paper-plane / push glyph matching Obsidian alternate checkboxes
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
        <path d="M2.4 3.1 13.9 8 2.4 12.9l2.3-4.9-2.3-4.9Z" fill="currentColor" opacity="0.88" />
      </svg>
    );
  }
  if (s === "-") {
    // Clean bare minus dash matching Obsidian cancel checkbox
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
        <path d="M3.6 8h8.8" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" opacity="0.82" />
      </svg>
    );
  }
  if (s === "?") {
    // Exact warm soft-yellow circle with dark ? cutout
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
        <circle cx="8" cy="8" r="6.8" fill="#d4b857" />
        <path
          d="M6.3 6.2a1.8 1.8 0 1 1 2.7 1.55c-.6.35-1 .72-1 1.45v.25"
          fill="none"
          stroke="#1b1c1f"
          strokeWidth="1.55"
          strokeLinecap="round"
        />
        <circle cx="8" cy="11.6" r="0.85" fill="#1b1c1f" />
      </svg>
    );
  }
  if (s === "!") {
    // Warm amber carry-over / past-debt warning glyph matching Obsidian
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
        {/* # danger-approved: urgent triangle uses currentColor so dark urgent style can tint it */}
        <path
          d="M7.14 2.45a1 1 0 0 1 1.72 0l5.58 9.75a1 1 0 0 1-.86 1.5H2.42a1 1 0 0 1-.86-1.5l5.58-9.75Z"
          fill="currentColor"
        />
        <rect x="7.3" y="5.6" width="1.4" height="4.1" rx="0.7" fill="#1b1c1f" />
        <circle cx="8" cy="11.35" r="0.85" fill="#1b1c1f" />
      </svg>
    );
  }
  if (s === "/") {
    // # danger-approved: theme-aware DOING dot (warm gold in Light Mode, active theme accent in Dark Mode)
    return (
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
        <circle className="dp-glyph-doing-circle" cx="8" cy="8" r="5.6" strokeWidth="1.2" />
      </svg>
    );
  }
  // Default open [ ]: clean thin hollow circle
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <circle cx="8" cy="8" r="6.2" />
    </svg>
  );
}

function LoopFilterGlyph({ filtered = true, size = 13 }: { filtered?: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12.8 5.2A5.2 5.2 0 0 0 3.5 5.4M3.2 10.8a5.2 5.2 0 0 0 9.3-.2" />
      <path d="M10.8 5.2h2.2V3M5.2 10.8H3V13" />
      {filtered && <path d="M2.6 13.4 13.4 2.6" strokeWidth="1.6" />}
    </svg>
  );
}

function formatEmbedOriginLabel(embedTarget: string | null): string {
  if (!embedTarget) return "";
  const notePart = embedTarget.split("#")[0].trim();
  const base = notePart.split("/").pop()?.replace(/\.md$/i, "") || "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(base)) return base.slice(5);
  const wk = /(\d+周)/.exec(base);
  if (wk) return wk[1];
  return base.slice(0, 12);
}

function ClockMicroGlyph({ size = 11 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.8V8l2.2 1.4" />
    </svg>
  );
}

function LoopMicroGlyph({ size = 11 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.8 5.2A5.2 5.2 0 0 0 3.5 5.4M3.2 10.8a5.2 5.2 0 0 0 9.3-.2" />
      <path d="M10.8 5.2h2.2V3M5.2 10.8H3V13" />
    </svg>
  );
}

// # danger-approved: strip redundant leading 📅 emoji both outside and inside leading embed anchor tags
function formatListTitleHtml(rawHtml: string): string {
  let s = String(rawHtml || "");
  s = s.replace(/&lt;!--[\s\S]*?--&gt;/g, "");
  s = s.replace(/(?:^|\s)\^[A-Za-z0-9_-]{4,}(?=\s|$|<)/g, "");
  s = s.replace(/^\s*(?:<sub>[\s\S]*?<\/sub>\s*)*/i, "");
  s = s.replace(/^\s*(?:TODO|DOING|DONE|CAL)\b\s*/i, "");
  s = s.replace(/^\s*📅[\ufe0e\ufe0f]?\s*/u, "");
  s = s.replace(/^(\s*<a\b[^>]*>)\s*📅[\ufe0e\ufe0f]?\s*/iu, "$1");
  s = s.replace(/(?:\s*<sup>[\s\S]*?<\/sup>)+\s*$/i, "");
  return s.trim() || rawHtml;
}

// # danger-approved: prioritize open standalone one-off CalDAV at Tier 0 for strong visibility; keep Plan B in-place DOING anchor
function listTierOf(st: string, item?: { hasCaldav?: boolean; hasEmbed?: boolean; isRecurring?: boolean }): number {
  const isOneOffCal = Boolean(item?.hasCaldav && !item?.isRecurring);
  if (st === "/") {
    if (isOneOffCal) return 0;
    if (item?.hasCaldav) return 2;
    if (item?.hasEmbed) return 1;
    return 4;
  }
  if (isOneOffCal && st === "<") return 0;
  if (st === "!") return 1;
  if (st === "<") return 2;
  if (st === ">") return 3;
  if (st === " ") return 4;
  if (st === "x" || st === "X") return 5;
  return 6;
}

function inferRestoreMarker(
  item: { status: string; hasCaldav?: boolean; hasEmbed?: boolean },
  anchor?: { prevMarker: string; prevTime: string },
): string {
  if (anchor && anchor.prevMarker && anchor.prevMarker !== "/" && anchor.prevMarker !== "x" && anchor.prevMarker !== "X" && anchor.prevMarker !== "-") {
    return anchor.prevMarker;
  }
  if (item.hasCaldav) return "<";
  if (item.hasEmbed) return "!";
  return " ";
}

function extractCleanPlainTitle(rawHtml: string): string {
  const html = formatListTitleHtml(rawHtml);
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function addMinutesHhmmClient(minsOfDay: number, delta: number): string {
  const total = minsOfDay + delta;
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// # danger-approved: exact click-coordinate caret hit-testing & rendered-to-source offset mapper for true in-place editing
function getClickedCharOffsetInElement(
  container: Element | null,
  clientX: number,
  clientY: number,
  excludeSelector?: string,
): number | null {
  if (!container || typeof document === "undefined") return null;
  let rangeNode: Node | null = null;
  let rangeOffset = 0;
  const docAny = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (typeof docAny.caretRangeFromPoint === "function") {
    const r = docAny.caretRangeFromPoint(clientX, clientY);
    if (r) {
      rangeNode = r.startContainer;
      rangeOffset = r.startOffset;
    }
  } else if (typeof docAny.caretPositionFromPoint === "function") {
    const p = docAny.caretPositionFromPoint(clientX, clientY);
    if (p) {
      rangeNode = p.offsetNode;
      rangeOffset = p.offset;
    }
  }
  if (!rangeNode || !container.contains(rangeNode)) return null;
  if (excludeSelector) {
    const el = rangeNode.nodeType === 1 ? (rangeNode as Element) : rangeNode.parentElement;
    if (el?.closest?.(excludeSelector)) return null;
  }
  try {
    const preRange = document.createRange();
    preRange.selectNodeContents(container);
    preRange.setEnd(rangeNode, rangeOffset);
    return preRange.toString().length;
  } catch {
    return null;
  }
}

function mapRenderedOffsetToSource(
  source: string,
  rendered: string,
  renderedOffset: number,
  rangeStart = 0,
  rangeEnd = source.length,
): number {
  const lo = Math.max(0, Math.min(rangeStart, source.length));
  const hi = Math.max(lo, Math.min(rangeEnd, source.length));
  const slice = source.slice(lo, hi);
  const clamp = (n: number) => Math.max(lo, Math.min(hi, n));

  if (slice === rendered) {
    return clamp(lo + renderedOffset);
  }
  const rOff = Math.max(0, Math.min(renderedOffset, rendered.length));
  for (let win = 5; win >= 2; win--) {
    const before = rendered.slice(Math.max(0, rOff - win), rOff);
    const after = rendered.slice(rOff, Math.min(rendered.length, rOff + win));
    if (before && after) {
      const idx = slice.indexOf(before + after);
      if (idx >= 0) return clamp(lo + idx + before.length);
    }
  }
  for (let win = 6; win >= 2; win--) {
    const before = rendered.slice(Math.max(0, rOff - win), rOff);
    if (before.trim().length >= 2) {
      const idx = slice.indexOf(before);
      if (idx >= 0) return clamp(lo + idx + before.length);
    }
    const after = rendered.slice(rOff, Math.min(rendered.length, rOff + win));
    if (after.trim().length >= 2) {
      const idx = slice.indexOf(after);
      if (idx >= 0) return clamp(lo + idx);
    }
  }
  const singleBefore = rendered.slice(Math.max(0, rOff - 1), rOff);
  if (singleBefore.trim()) {
    const idx = slice.indexOf(singleBefore);
    if (idx >= 0) return clamp(lo + idx + 1);
  }
  const singleAfter = rendered.slice(rOff, rOff + 1);
  if (singleAfter.trim()) {
    const idx = slice.indexOf(singleAfter);
    if (idx >= 0) return clamp(lo + idx);
  }
  const ratio = rendered.length > 0 ? rOff / rendered.length : 1;
  return clamp(lo + Math.round(ratio * slice.length));
}

function computeTaskBaseKey(item: PlanItem): string {
  if (item.isEnd) return `end:${item.rawTime}`;
  const raw = item.rawLine || "";
  const anc = /(?:^|\s)\^([A-Za-z0-9_-]+)(?=\s|$)/.exec(raw);
  if (anc) return `anc:${anc[1]}`;
  const emb = /!\[\[([^\]]+#\^[A-Za-z0-9_-]+)\]\]/.exec(raw);
  if (emb) return `emb:${emb[1].trim()}`;
  const cleaned = (item.text || "")
    .replace(/<sub>[\s\S]*?<\/sub>/gi, " ")
    .replace(/<sup>[\s\S]*?<\/sup>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\b(?:TODO|DOING|DONE)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `txt:${cleaned || item.rawTime}`;
}

// # danger-approved: support optional datePrefix so multi-day range items never collide on uiId
function assignUiIds(items: PlanItem[], datePrefix?: string): UiPlanItem[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = item.source === "caldav" ? `cal:${item.caldavUid || item.rawTime}:${item.text}` : computeTaskBaseKey(item);
    const idx = seen.get(base) ?? 0;
    seen.set(base, idx + 1);
    const key = datePrefix ? `${datePrefix}::${base}#${idx}` : `${base}#${idx}`;
    return { ...item, date: item.date || datePrefix, uiId: key };
  });
}

// # danger-approved: projected CalDAV cards (line <= 0) are materialized into the daily note on first interaction
function isProjectedCalItem(item: PlanItem): boolean {
  return item.source === "caldav" || item.line <= 0;
}

// # danger-approved: client mirror of server normalizeCalKey for projected-vs-note dedup after materialization
function normalizeCalSummaryClient(s: string): string {
  if (!s) return "";
  let text = String(s);
  text = text.replace(/<(?:sup|sub)[^>]*>[\s\S]*?<\/(?:sup|sub)>/gi, "");
  text = text.replace(/<\/?[a-zA-Z0-9]+[^>]*>/g, "");
  text = text.replace(/^\s*-\s*\[[^\]]*\]\s*/, "");
  text = text.replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*/, "");
  text = text.replace(/\b(?:DONE|TODO|DOING|CANCELLED|CAL)\b/gi, "");
  text = text.replace(/^\d{4}\s+/, "");
  text = text.replace(/[（(]上次[^）)]*[）)]/g, "");
  text = text.replace(/【循环例外】/g, "");
  text = text.replace(/\^[a-zA-Z0-9_-]+/g, "");
  text = text.replace(/[\ufe00-\ufe0f]/g, "");
  text = text.replace(
    /[\u{10000}-\u{10ffff}\u2300-\u23ff\u2600-\u27bf\s()（）\-_—[\].,!?:：，。！·`~#*+^/\\|<>]+/gu,
    "",
  );
  return text.toLowerCase();
}

function caldavProjMatchesNoteItem(proj: PlanItem, note: PlanItem): boolean {
  const evKey = normalizeCalSummaryClient(proj.displayText || proj.text || proj.rawLine);
  const itKey = normalizeCalSummaryClient(note.displayText || note.rawLine);
  if (!evKey || !itKey) return false;
  if (evKey === itKey) return true;
  if (evKey.length >= 4 && itKey.length >= 4 && (itKey.includes(evKey) || evKey.includes(itKey))) return true;
  if (proj.rawTime === note.rawTime && evKey.length >= 3 && itKey.length >= 3) {
    if (evKey.slice(0, 2) === itKey.slice(0, 2) || evKey.slice(-2) === itKey.slice(-2)) return true;
  }
  return false;
}

// # danger-approved: canonical `- [<] HH:MM TODO <summary> <sup>..</sup>` line for materializing a projected CalDAV card
function buildMaterializeRawLine(item: PlanItem): string {
  const time = item.rawTime || "09:00";
  let body = String(item.rawLine || "").trim();
  body = body.replace(/^\s*-\s*\[[^\]]\]\s*/, "").replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*/, "").trim();
  body = body.replace(/^(?:TODO|DOING|DONE)\s+/i, "").trim();
  if (!body) body = String(item.text || "").trim();
  if (item.supLabel && !/<sup>[\s\S]*?<\/sup>/i.test(body)) {
    body = `${body} <sup>${item.supLabel}</sup>`;
  }
  return `- [<] ${time} TODO ${body}`.replace(/[ \t]+/g, " ").trim();
}

// # danger-approved: extract a safe non-dash keyword for CLI mark_done (anchor id or cleaned task body)
function extractDoneKeywordClient(rawLine: string, fallbackLine?: number): string | null {
  const raw = String(rawLine || "").trim();
  const anchor = /#\^([A-Za-z0-9_-]+)/.exec(raw) || /(?<!#)\^([A-Za-z0-9_-]+)/.exec(raw);
  if (anchor) return anchor[1];
  let body = raw
    .replace(/^\s*-\s*\[[^\]]\]\s*/, "")
    .replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*/, "")
    .replace(/^<sub>[\s\S]*?<\/sub>\s*/i, "")
    .replace(/^(?:TODO|DOING|DONE)\s+/i, "")
    .replace(/\s*<sup>[\s\S]*?<\/sup>\s*/i, "")
    .trim();
  if (!body || /^[Xx\-\s]/.test(body)) {
    return fallbackLine && fallbackLine > 0 ? String(fallbackLine) : null;
  }
  return body;
}

function applyStatusWordToHtml(html: string, word: string): string {
  const stripped = html.replace(/^\s*(?:<sub>[\s\S]*?<\/sub>\s*)?(?:TODO|DOING|DONE)\s+/i, "");
  return word ? `${word} ${stripped}` : stripped;
}

// # danger-approved: task draft parser, roundtrip serializer, and optimistic preview helpers
function parseDurationMinsClient(tagText: string): number {
  if (!tagText) return 0;
  let total = 0;
  const hM = /(\d+(?:\.\d+)?)\s*h/i.exec(tagText);
  const mM = /(\d+(?:\.\d+)?)\s*m/i.exec(tagText);
  if (hM) total += Math.round(Number.parseFloat(hM[1]) * 60);
  if (mM) total += Math.round(Number.parseFloat(mM[1]));
  if (!hM && !mM && /^\d+$/.test(tagText.trim())) {
    total = Number.parseInt(tagText.trim(), 10);
  }
  return total;
}

function hhmmToMinsClient(hhmm: string, fallback = 0): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallback;
  return Number.parseInt(m[1], 10) * 60 + Number.parseInt(m[2], 10);
}

function formatSupTagValue(rawSup: string): string {
  const s = rawSup.trim();
  if (!s) return "";
  if (/^\d+$/.test(s)) return `${s}m`;
  return s;
}

function statusWordForMarker(mk: string): string {
  if (mk === "x" || mk === "X") return "DONE";
  if (mk === "/") return "DOING";
  if (mk === "-") return "";
  return "TODO";
}

// # danger-approved: live bidirectional sync & submit normalization between hand-typed DOING/DONE keywords and [/]/[x] markers
const RAW_STATUS_RE =
  /^(\s*-\s*\[)(.)(\]\s*)((?:\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s+)?(?:<sub>[\s\S]*?<\/sub>\s+)?)?(TODO|DOING|DONE)(?=\s|$)([\s\S]*)$/i;

function normalizeRawTaskLine(rawLine: string): string {
  const s = String(rawLine || "").replace(/\r?\n/g, " ").trim();
  const m = RAW_STATUS_RE.exec(s);
  if (!m) return s;
  let [, pre, mk, mid, timeSub, word, rest] = m;
  timeSub = timeSub || "";
  let wUp = word.toUpperCase();
  if (wUp === "DOING" && mk !== "/" && mk !== "x" && mk !== "X" && mk !== "-") {
    mk = "/";
  } else if (wUp === "DONE" && mk !== "x" && mk !== "X") {
    mk = "x";
  } else if (mk === "/" && wUp === "TODO") {
    wUp = "DOING";
  } else if ((mk === "x" || mk === "X") && (wUp === "TODO" || wUp === "DOING")) {
    wUp = "DONE";
  }
  return `${pre}${mk}${mid}${timeSub}${wUp}${rest}`;
}

function syncRawStatusWithMarker(
  prev: string,
  nextRaw: string,
  caret: number | null,
): { text: string; caret: number | null } {
  const next = nextRaw.replace(/\r?\n/g, " ");
  const nm = RAW_STATUS_RE.exec(next);
  if (!nm) return { text: next, caret };
  const pm = RAW_STATUS_RE.exec(prev);
  const prevMk = pm ? pm[2] : (/^\s*-\s*\[(.)\]/.exec(prev)?.[1] ?? "");
  const prevWord = pm ? pm[5].toUpperCase() : "";

  let [, pre, mk, mid, timeSub, word, rest] = nm;
  timeSub = timeSub || "";
  const wUp = word.toUpperCase();
  let nextCaret = caret;

  if (wUp !== prevWord) {
    // User typed or changed the status keyword -> sync bracket marker live (0-length delta, zero caret jump)
    if (wUp === "DOING" && mk !== "/" && mk !== "x" && mk !== "X" && mk !== "-") {
      mk = "/";
      word = "DOING";
    } else if (wUp === "DONE" && mk !== "x" && mk !== "X") {
      mk = "x";
      word = "DONE";
    } else if (wUp === "TODO" && (mk === "/" || mk === "x" || mk === "X")) {
      mk = " ";
      word = "TODO";
    }
  } else if (mk !== prevMk) {
    // User edited the bracket marker -> sync status keyword live
    const wordStart = (pre + mk + mid + timeSub).length;
    const oldWordEnd = wordStart + word.length;
    let targetWord = word;
    if (mk === "/" && wUp !== "DOING") {
      targetWord = "DOING";
    } else if ((mk === "x" || mk === "X") && wUp !== "DONE") {
      targetWord = "DONE";
    } else if ((mk === " " || mk === ">" || mk === "!" || mk === "<") && (wUp === "DOING" || wUp === "DONE")) {
      targetWord = "TODO";
    }
    if (targetWord !== word) {
      const delta = targetWord.length - word.length;
      word = targetWord;
      if (nextCaret !== null && nextCaret >= oldWordEnd) {
        nextCaret += delta;
      }
    }
  }
  return { text: `${pre}${mk}${mid}${timeSub}${word}${rest}`, caret: nextCaret };
}

function parseLineToDraft(rawLine: string): TaskLineDraft {
  const normalized = normalizeRawTaskLine(rawLine);
  const m = /^(\s*-\s*)\[(.)\]\s*(?:(TODO|DOING|DONE)\s+)?(\d{1,2}:\d{2})(?:\s*-(\d{1,2}:\d{2}))?\s*(.*)$/i.exec(normalized);
  if (!m) {
    return { ok: false, indent: "- ", status: " ", time: "", endTime: "", subChunk: "", body: rawLine, sup: "", anchor: "" };
  }
  const indent = m[1] || "- ";
  const status = m[2] || " ";
  const rawTime = m[4].padStart(5, "0");
  const endTime = m[5] ? m[5].padStart(5, "0") : "";
  let rest = (m[6] || "").trim();

  let subChunk = "";
  const subM = /^(<sub>[\s\S]*?<\/sub>)\s*/i.exec(rest);
  if (subM) {
    subChunk = subM[1].trim();
    rest = rest.slice(subM[0].length).trim();
  }
  rest = rest.replace(/^(?:TODO|DOING|DONE)\s+/i, "").trim();

  let anchor = "";
  const ancTrail = /\s+(\^[A-Za-z0-9_-]+)\s*$/.exec(rest);
  if (ancTrail) {
    anchor = ancTrail[1];
    rest = rest.slice(0, ancTrail.index).trim();
  }

  let sup = "";
  const supM = /\s*<sup>([\s\S]*?)<\/sup>\s*$/i.exec(rest);
  if (supM) {
    sup = supM[1].trim();
    rest = rest.slice(0, supM.index).trim();
  }

  if (!anchor) {
    const ancAfterSup = /\s+(\^[A-Za-z0-9_-]+)\s*$/.exec(rest);
    if (ancAfterSup) {
      anchor = ancAfterSup[1];
      rest = rest.slice(0, ancAfterSup.index).trim();
    }
  }

  return { ok: true, indent, status, time: rawTime, endTime, subChunk, body: rest, sup, anchor };
}

function buildRawLineFromDraft(draft: TaskLineDraft, fallbackTime = "09:00"): string {
  const mk = draft.status === "" ? " " : draft.status;
  const word = statusWordForMarker(mk);
  const timeVal = /^\d{1,2}:\d{2}$/.test(draft.time.trim()) ? draft.time.trim().padStart(5, "0") : fallbackTime;
  const isDone = mk === "x" || mk === "X";
  const timePart = isDone && draft.endTime ? `${timeVal} -${draft.endTime}` : timeVal;
  const subPart = isDone && draft.subChunk ? ` ${draft.subChunk}` : "";
  const wordPart = word ? ` ${word}` : "";
  const bodyPart = draft.body.replace(/\r?\n/g, " ").trim();
  const supFmt = formatSupTagValue(draft.sup);
  const supPart = supFmt ? ` <sup>${supFmt}</sup>` : "";
  const ancPart = draft.anchor ? ` ${draft.anchor}` : "";
  return `${draft.indent || "- "}[${mk}] ${timePart}${subPart}${wordPart}${bodyPart ? ` ${bodyPart}` : ""}${supPart}${ancPart}`;
}

function escapeHtmlClient(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildOptimisticDisplayHtml(item: UiPlanItem, oldDraft: TaskLineDraft, nextDraft: TaskLineDraft): string {
  const word = statusWordForMarker(nextDraft.status);
  const supFmt = formatSupTagValue(nextDraft.sup);
  if (oldDraft.ok && nextDraft.ok && oldDraft.body.trim() === nextDraft.body.trim()) {
    let html = applyStatusWordToHtml(item.displayHtml, word);
    const trailingSupRe = /\s*<sup>[\s\S]*?<\/sup>\s*$/i;
    if (trailingSupRe.test(html)) {
      html = html.replace(trailingSupRe, supFmt ? ` <sup>${escapeHtmlClient(supFmt)}</sup>` : "");
    } else if (supFmt) {
      html = `${html} <sup>${escapeHtmlClient(supFmt)}</sup>`;
    }
    return html;
  }
  const subInner = /^<sub>([\s\S]*?)<\/sub>$/i.exec(nextDraft.subChunk || "");
  const safeSub =
    (nextDraft.status === "x" || nextDraft.status === "X") && subInner
      ? `<sub>${escapeHtmlClient(subInner[1])}</sub> `
      : "";
  const bodyEscaped = escapeHtmlClient(nextDraft.body.trim());
  const supHtml = supFmt ? ` <sup>${escapeHtmlClient(supFmt)}</sup>` : "";
  return `${safeSub}${word ? `${word} ` : ""}${bodyEscaped}${supHtml}`;
}

// # danger-approved: Obsidian Page Preview hover popover render helpers
function HoverTaskGlyph({ status }: { status: string }) {
  const s = (status || " ").trim();
  if (s === "!") {
    return (
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <path
          d="M7.13 2.5a1 1 0 0 1 1.74 0l5.6 9.8A1 1 0 0 1 13.6 13.8H2.4a1 1 0 0 1-.87-1.5l5.6-9.8Z"
          fill="#d97706"
        />
        <rect x="7.3" y="5.6" width="1.4" height="4.2" rx="0.7" fill="#1f2328" />
        <circle cx="8" cy="11.4" r="0.85" fill="#1f2328" />
      </svg>
    );
  }
  if (s === "x" || s === "X") {
    // # danger-approved: inherit active Light & Dark theme DONE/DOING/CalDAV accent variables in hover preview
    return (
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="var(--dp-d-done-fg, var(--dp-l-done-fg, #008b8d))" />
        <path d="M4.5 8.2 7 10.6 11.6 5.6" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (s === "/") {
    return (
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" fill="var(--dp-d-accent, var(--dp-l-accent, #008183))" />
        <path d="M6.6 5.2 11.2 8 6.6 10.8Z" fill="#ffffff" />
      </svg>
    );
  }
  if (s === "<") {
    return (
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <rect x="1.8" y="2.6" width="12.4" height="11.4" rx="2.5" fill="none" stroke="var(--dp-d-accent, var(--dp-l-accent, #008183))" strokeWidth="1.4" />
        <path d="M1.8 6.2h12.4M5.2 1.6v2.2M10.8 1.6v2.2" stroke="var(--dp-d-accent, var(--dp-l-accent, #008183))" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (s === "?") {
    return (
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" fill="#eab308" />
        <text x="8" y="11.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1f2328">?</text>
      </svg>
    );
  }
  if (s === ">") {
    return (
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--dp-d-accent-soft, var(--dp-l-accent-soft, #00a396))" strokeWidth="1.4" />
        <path d="M6 5.2 10.2 8 6 10.8" fill="none" stroke="var(--dp-d-accent-soft, var(--dp-l-accent-soft, #00a396))" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (s === "-") {
    return (
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <rect x="2" y="2" width="12" height="12" rx="3" fill="none" stroke="#9ca3af" strokeWidth="1.3" />
        <path d="M4.8 8h6.4" stroke="#9ca3af" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="3" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.4" />
    </svg>
  );
}

function renderInlinePreviewHtml(raw: string): string {
  const cleaned = String(raw || "")
    .replace(/(?:\s+\^[A-Za-z0-9-]+)+\s*$/, "")
    .replace(/!?\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/!?\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .trim();
  const tokens: string[] = [];
  const pushTok = (html: string) => {
    const idx = tokens.length;
    tokens.push(html);
    return `\uE001HV${idx}\uE001`;
  };
  let s = cleaned.replace(/<(sup|sub)>([\s\S]*?)<\/\1>/gi, (_m, tag, inner) =>
    pushTok(`<${String(tag).toLowerCase()}>${escapeHtmlClient(String(inner))}</${String(tag).toLowerCase()}>`),
  );
  s = escapeHtmlClient(s);
  s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  return s.replace(/\uE001HV(\d+)\uE001/g, (_m, i) => tokens[Number.parseInt(i, 10)] ?? "");
}

function extractHoverPreview(data: NotePreviewPayload): {
  kind: "task" | "lines";
  marker?: string;
  bodyHtml?: string;
  subLines?: string[];
  lines?: Array<{ text: string; isHeading: boolean; marker?: string; bodyHtml?: string }>;
} {
  const rawLines = String(data.content || "").split(/\r?\n/);
  const isBlockRef = Boolean(data.subpath && data.subpath.startsWith("#^") && data.highlightLine);
  if (isBlockRef && data.highlightLine && data.highlightLine >= 1 && data.highlightLine <= rawLines.length) {
    const idx = data.highlightLine - 1;
    const targetLine = rawLines[idx] || "";
    const subLines: string[] = [];
    for (let j = idx + 1; j < Math.min(rawLines.length, idx + 5); j++) {
      const nxt = rawLines[j];
      if (!nxt || !/^\s+\S/.test(nxt)) break;
      subLines.push(nxt.trim());
    }
    const tm = /^\s*-\s*\[(.)\]\s*(.*)$/.exec(targetLine);
    if (tm) {
      return {
        kind: "task",
        marker: tm[1],
        bodyHtml: renderInlinePreviewHtml(tm[2]),
        subLines,
      };
    }
    return {
      kind: "lines",
      lines: [
        { text: targetLine.replace(/(?:\s+\^[A-Za-z0-9-]+)+\s*$/, "").trim(), isHeading: false },
        ...subLines.map((sl) => ({ text: sl, isHeading: false })),
      ],
    };
  }

  let startIdx = 0;
  if (data.highlightLine && data.highlightLine >= 1) {
    startIdx = data.highlightLine - 1;
  } else if (rawLines[0]?.trim() === "---") {
    for (let i = 1; i < Math.min(rawLines.length, 40); i++) {
      if (rawLines[i].trim() === "---") {
        startIdx = i + 1;
        break;
      }
    }
  }
  const out: Array<{ text: string; isHeading: boolean; marker?: string; bodyHtml?: string }> = [];
  for (let i = startIdx; i < rawLines.length && out.length < 14; i++) {
    const line = rawLines[i];
    if (!line.trim()) {
      if (out.length > 0) out.push({ text: "", isHeading: false });
      continue;
    }
    const hm = /^#{1,6}\s+(.*)$/.exec(line);
    if (hm) {
      out.push({ text: hm[1].trim(), isHeading: true });
      continue;
    }
    const tm = /^\s*-\s*\[(.)\]\s*(.*)$/.exec(line);
    if (tm) {
      out.push({ text: tm[2], isHeading: false, marker: tm[1], bodyHtml: renderInlinePreviewHtml(tm[2]) });
      continue;
    }
    out.push({ text: line.replace(/(?:\s+\^[A-Za-z0-9-]+)+\s*$/, ""), isHeading: false });
  }
  return { kind: "lines", lines: out };
}

function extractFirstEmbedTarget(rawLine: string): string | null {
  const m = /!\[\[([^\]]+)\]\]/.exec(rawLine);
  if (!m) return null;
  return m[1].split("|")[0].trim() || null;
}

function computeProgressFromItems(items: PlanItem[], nowMins: number): PlanPayload["progress"] {
  const taskItems = items.filter((it) => !it.isEnd);
  const counts = { done: 0, doing: 0, cal: 0, urgent: 0, pushed: 0, todo: 0, other: 0 };
  let doneMins = 0;
  let actualMins = 0;
  let remainingMins = 0;

  for (const it of taskItems) {
    const st = it.status;
    if (st === "x" || st === "X") {
      counts.done += 1;
      doneMins += it.supMins;
      actualMins += it.subMins;
    } else if (st === "/") {
      counts.doing += 1;
      remainingMins += it.supMins;
    } else if (st === "<") {
      counts.cal += 1;
      remainingMins += it.supMins;
    } else if (st === "!") {
      counts.urgent += 1;
      remainingMins += it.supMins;
    } else if (st === ">") {
      counts.pushed += 1;
      remainingMins += it.supMins;
    } else if (st === " ") {
      counts.todo += 1;
      remainingMins += it.supMins;
    } else {
      counts.other += 1;
    }
  }

  const totalCount = taskItems.length;
  const doneCount = counts.done;
  const itemsPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 1000) / 10 : 0;
  const totalPlanMins = doneMins + remainingMins;
  const timePct = totalPlanMins > 0 ? Math.round((doneMins / totalPlanMins) * 1000) / 10 : 0;
  const etaHhmm = addMinutesHhmmClient(nowMins, remainingMins);

  return {
    doneCount,
    totalCount,
    itemsPct,
    doneMins,
    actualMins,
    remainingMins,
    totalPlanMins,
    timePct,
    etaHhmm,
    counts,
  };
}

function markerGlyph(status: string): string {
  if (status === "x" || status === "X") return "✓";
  if (status === "/") return "▶";
  if (status === "<") return "📅";
  if (status === "!") return "!";
  if (status === ">") return "⤵";
  if (status === "-") return "−";
  return "";
}

// # danger-approved: gracefully parse text/JSON in postJson so empty/502 responses never show raw "Unexpected end of JSON input"
async function postJson<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  if (!raw || !raw.trim()) {
    throw new Error(res.ok ? "服务返回空响应，请稍后重试" : `服务连接中断 (HTTP ${res.status})，请稍后重试`);
  }
  let data: (T & { ok?: boolean; error?: string }) | null = null;
  try {
    data = JSON.parse(raw) as T & { ok?: boolean; error?: string };
  } catch {
    throw new Error(`服务响应异常 (HTTP ${res.status})，请稍后重试`);
  }
  if (!res.ok || (data && data.ok === false)) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

// # danger-approved: server-backed Day Planner preferences (survives reloads, updates, origin & device switches)
interface DayPlannerPrefs {
  autoScroll?: boolean;
  trackDelaySec?: number;
  trackCustomSec?: number;
  viewMode?: "timeline" | "list";
  zoom?: number;
  hideDone?: boolean;
  dblClickEdit?: boolean;
  defaultEditMode?: "form" | "raw";
  darkTheme?: DarkThemeId;
  // # danger-approved: include 3-way Dark List style preset in server prefs type
  listDarkStyle?: ListDarkStyle;
  // # danger-approved: include independent Axis DOING & Light/Dark Axis DONE/TODO tone styles in server prefs type
  axisDoingLight?: AxisDoingStyle;
  axisDoingDark?: AxisDoingStyle;
  axisLightTone?: AxisLightToneStyle;
  axisDarkTone?: AxisDarkToneStyle;
  globalFont?: boolean;
  doneSound?: boolean;
  doneSoundId?: DoneSoundId;
  listCalOpen?: boolean;
  hideRecurring?: boolean;
}

async function fetchServerPrefs(): Promise<DayPlannerPrefs | null> {
  try {
    const res = await fetch("api/dsh-day-planner/prefs", {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; prefs?: DayPlannerPrefs };
    if (data && data.ok !== false && data.prefs && typeof data.prefs === "object") {
      return data.prefs;
    }
  } catch {
    /* ignore offline/bootstrap race */
  }
  return null;
}

function pushServerPrefs(patch: DayPlannerPrefs): void {
  try {
    void fetch("api/dsh-day-planner/prefs", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ prefs: patch }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

// # danger-approved: decoupled FastNoteSync & CalDAV Calendar integration API helpers
interface DayPlannerIntegrationsPublic {
  fastnotesync: {
    enabled: boolean;
    baseUrl: string;
    fallbackUrl: string;
    vault: string;
    dailyNoteDir: string;
    hasCustomToken: boolean;
    hasEffectiveToken: boolean;
    tokenHint: string;
  };
  caldav: {
    enabled: boolean;
    url: string;
    username: string;
    calendarName: string;
    reverseReconcile: boolean;
    reconcileAllTodos: boolean;
    hasCustomPassword: boolean;
    hasEffectivePassword: boolean;
    passwordHint: string;
  };
}

async function fetchServerIntegrations(): Promise<DayPlannerIntegrationsPublic | null> {
  try {
    const res = await fetch("api/dsh-day-planner/integrations", {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; config?: DayPlannerIntegrationsPublic };
    return data?.ok && data.config ? data.config : null;
  } catch {
    return null;
  }
}

async function saveServerIntegrations(payload: Record<string, unknown>): Promise<{ ok: boolean; config?: DayPlannerIntegrationsPublic; error?: string }> {
  const res = await fetch("api/dsh-day-planner/integrations", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ config: payload }),
  });
  return (await res.json()) as { ok: boolean; config?: DayPlannerIntegrationsPublic; error?: string };
}

async function testServerIntegration(
  target: "fastnotesync" | "caldav",
  draft?: Record<string, unknown>,
): Promise<{ ok: boolean; latencyMs?: number; endpoint?: string; collectionUrl?: string; eventCount?: number; hasTodayNote?: boolean; error?: string }> {
  const res = await fetch("api/dsh-day-planner/integrations/test", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ target, draft }),
  });
  return (await res.json()) as { ok: boolean; latencyMs?: number; endpoint?: string; collectionUrl?: string; eventCount?: number; hasTodayNote?: boolean; error?: string };
}

async function runManualCaldavReconcile(date: string): Promise<{ ok: boolean; count?: number; alreadyExcludedCount?: number; error?: string }> {
  const res = await fetch("api/dsh-day-planner/caldav/reconcile", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ date }),
  });
  return (await res.json()) as { ok: boolean; count?: number; alreadyExcludedCount?: number; error?: string };
}

// # danger-approved: Harness native Tooltip/Button bridge, per-session reactive visibility + shortcut catalog store, & smart docked/floating toggle helper
type ShortcutCatalogEntryLite = {
  readonly id: string;
  readonly label?: string;
  readonly keys?: readonly string[];
  readonly aria?: string;
};

type DayPlannerCmd = "openAdd" | "switchView";

const dayPlannerRuntime = (() => {
  const sessionTabs = new Map<string, Map<string, boolean>>();
  let shortcuts: readonly ShortcutCatalogEntryLite[] = [];
  let catalogUnsub: (() => void) | null = null;
  const pendingCmdBySession = new Map<string, DayPlannerCmd>();
  const visListeners = new Set<() => void>();
  const scListeners = new Set<() => void>();
  const cmdListeners = new Map<string, Set<(cmd: DayPlannerCmd) => void>>();

  const sessKey = (sessionId?: string) => (sessionId ? String(sessionId) : "__default__");

  const isSessionVisible = (sessionId?: string): boolean => {
    const map = sessionTabs.get(sessKey(sessionId));
    if (!map) return false;
    for (const v of map.values()) {
      if (v) return true;
    }
    return false;
  };

  const getVisibleTabId = (sessionId?: string): string | undefined => {
    const map = sessionTabs.get(sessKey(sessionId));
    if (!map) return undefined;
    for (const [tid, v] of map.entries()) {
      if (v && tid !== "__anon__") return tid;
    }
    return undefined;
  };

  return {
    getVisible: (sessionId?: string) => isSessionVisible(sessionId),
    getVisibleTabId,
    setTabVisible: (sessionId: string | undefined, tabId: string | undefined, visible: boolean) => {
      const sk = sessKey(sessionId);
      const tk = tabId ? String(tabId) : "__anon__";
      let map = sessionTabs.get(sk);
      if (!map) {
        map = new Map();
        sessionTabs.set(sk, map);
      }
      if (map.get(tk) === visible) return;
      map.set(tk, visible);
      visListeners.forEach((fn) => fn());
    },
    clearTab: (sessionId: string | undefined, tabId: string | undefined) => {
      const sk = sessKey(sessionId);
      const tk = tabId ? String(tabId) : "__anon__";
      const map = sessionTabs.get(sk);
      if (!map || !map.has(tk)) return;
      map.delete(tk);
      if (map.size === 0) sessionTabs.delete(sk);
      visListeners.forEach((fn) => fn());
    },
    subscribeVisible: (fn: () => void) => {
      visListeners.add(fn);
      return () => {
        visListeners.delete(fn);
      };
    },
    getShortcuts: () => shortcuts,
    subscribeShortcuts: (fn: () => void) => {
      scListeners.add(fn);
      return () => {
        scListeners.delete(fn);
      };
    },
    bindShortcutsCatalog: (catalog: { getSnapshot: () => readonly ShortcutCatalogEntryLite[]; subscribe: (fn: () => void) => () => void } | undefined) => {
      if (catalogUnsub) {
        catalogUnsub();
        catalogUnsub = null;
      }
      if (!catalog || typeof catalog.getSnapshot !== "function") {
        shortcuts = [];
        scListeners.forEach((fn) => fn());
        return () => {};
      }
      const sync = () => {
        try {
          shortcuts = catalog.getSnapshot() || [];
        } catch {
          shortcuts = [];
        }
        scListeners.forEach((fn) => fn());
      };
      sync();
      const unsub = typeof catalog.subscribe === "function" ? catalog.subscribe(sync) : () => {};
      catalogUnsub = () => {
        try { unsub(); } catch { /* ignore */ }
        shortcuts = [];
        scListeners.forEach((fn) => fn());
      };
      return () => {
        if (catalogUnsub) {
          catalogUnsub();
          catalogUnsub = null;
        }
      };
    },
    dispatch: (cmd: DayPlannerCmd, sessionId?: string) => {
      const sk = sessKey(sessionId);
      const listeners = cmdListeners.get(sk);
      if (!listeners || listeners.size === 0) {
        pendingCmdBySession.set(sk, cmd);
        return;
      }
      listeners.forEach((fn) => fn(cmd));
    },
    subscribeCommand: (sessionId: string | undefined, fn: (cmd: DayPlannerCmd) => void) => {
      const sk = sessKey(sessionId);
      let set = cmdListeners.get(sk);
      if (!set) {
        set = new Set();
        cmdListeners.set(sk, set);
      }
      set.add(fn);
      const queued = pendingCmdBySession.get(sk);
      if (queued !== undefined) {
        pendingCmdBySession.delete(sk);
        window.requestAnimationFrame(() => fn(queued));
      }
      return () => {
        set?.delete(fn);
        if (set && set.size === 0) cmdListeners.delete(sk);
      };
    },
  };
})();

function useDayPlannerVisible(sessionId?: string): boolean {
  return useSyncExternalStore(
    dayPlannerRuntime.subscribeVisible,
    () => dayPlannerRuntime.getVisible(sessionId),
    () => false,
  );
}

function useShortcutEntry(id: string): ShortcutCatalogEntryLite | undefined {
  const rows = useSyncExternalStore(dayPlannerRuntime.subscribeShortcuts, dayPlannerRuntime.getShortcuts, () => []);
  return useMemo(() => rows.find((r) => r.id === id), [rows, id]);
}

function toggleDayPlannerPane(sidebarRight: any, sessionId?: string) {
  try {
    const sid = sessionId ?? sidebarRight?.mounted?.getSnapshot?.();
    const visibleTabId = dayPlannerRuntime.getVisibleTabId(sid);
    if (visibleTabId && typeof sidebarRight?.hide === "function") {
      sidebarRight.hide(visibleTabId);
      return;
    }
    const isExp = typeof sidebarRight?.isExpanded === "function" ? sidebarRight.isExpanded() : false;
    const activeTab = typeof sidebarRight?.active === "function" ? sidebarRight.active() : undefined;
    if (isExp && activeTab?.kind === TAB_KIND) {
      if (activeTab.id && typeof sidebarRight?.hide === "function") {
        sidebarRight.hide(activeTab.id);
        return;
      }
      if (typeof sidebarRight?.toggleExpanded === "function") {
        sidebarRight.toggleExpanded();
        return;
      }
    }
    sidebarRight?.openTab?.(TAB_KIND);
  } catch {
    try {
      sidebarRight?.openTab?.(TAB_KIND);
    } catch {
      /* ignore */
    }
  }
}

function DpTooltip({
  label,
  shortcutKeys,
  side = "bottom",
  delayMs = 450,
  disabled = false,
  children,
}: {
  label: string;
  shortcutKeys?: readonly string[];
  side?: "top" | "bottom" | "left" | "right";
  delayMs?: number;
  disabled?: boolean;
  children: React.ReactElement;
}) {
  const NativeTooltip = (UiPrimitives as any)?.Tooltip;
  if (NativeTooltip && label && !disabled) {
    return (
      <NativeTooltip
        portal
        label={label}
        shortcutKeys={shortcutKeys && shortcutKeys.length > 0 ? shortcutKeys : undefined}
        side={side}
        delayMs={delayMs}
      >
        {children}
      </NativeTooltip>
    );
  }
  return children;
}

function DayPlannerTitle({ useTabInfo }: { useTabInfo: () => { tab: { title: string } } }) {
  const { tab } = useTabInfo();
  return (
    <span className="dp-title-wrap">
      <PlannerIcon size={15} />
      <span>{tab.title}</span>
    </span>
  );
}

function DayPlannerHeaderButton({
  sidebarRight,
  sessionId,
  t,
}: {
  sidebarRight: {
    openTab: (kind: string) => void;
    hide?: (tabId: string) => void;
    isExpanded?: () => boolean;
    active?: () => { id?: string; kind?: string } | undefined;
    toggleExpanded?: () => void;
    mounted?: { getSnapshot?: () => string | undefined };
  };
  sessionId?: string;
  t: (k: string) => string;
}) {
  const isVisible = useDayPlannerVisible(sessionId);
  const shortcut = useShortcutEntry("dayPlanner.toggle");
  const tip = isVisible ? t("header.collapseTitle") : t("header.btnTitle");
  const NativeButton = (UiPrimitives as any)?.Button;

  const trigger = NativeButton ? (
    <NativeButton
      size="sm"
      className="dp-header-btn"
      aria-label={tip}
      aria-pressed={isVisible}
      aria-keyshortcuts={shortcut?.aria}
      data-day-planner-header=""
      onClick={() => toggleDayPlannerPane(sidebarRight, sessionId)}
    >
      <PlannerIcon size={15} />
      <span className="dp-header-btn-label">{t("header.btn")}</span>
    </NativeButton>
  ) : (
    <button
      type="button"
      className="dp-header-btn"
      aria-label={tip}
      aria-pressed={isVisible}
      aria-keyshortcuts={shortcut?.aria}
      data-day-planner-header=""
      onClick={() => toggleDayPlannerPane(sidebarRight, sessionId)}
    >
      <PlannerIcon size={15} />
      <span className="dp-header-btn-label">{t("header.btn")}</span>
    </button>
  );

  return (
    <DpTooltip label={tip} shortcutKeys={shortcut?.keys} side="bottom" delayMs={450}>
      {trigger}
    </DpTooltip>
  );
}

function DayPlannerBody({
  useTabInfo,
  sessionId,
  t,
}: {
  useTabInfo: () => {
    tab: {
      id?: string;
      visible: boolean;
      actions: { bindCommands: (cmds: { refresh?: () => void }) => () => void };
    };
  };
  sessionId?: string;
  t: (k: string, vars?: Record<string, string | number>) => string;
}) {
  const { tab } = useTabInfo();
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [plan, setPlan] = useState<PlanPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyKey, setBusyKey] = useState<string>("");
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [viewMode, setViewMode] = useState<"timeline" | "list">(() =>
    readLocal(VIEW_KEY, "timeline") === "list" ? "list" : "timeline",
  );
  const [zoom, setZoom] = useState<number>(() => {
    const n = Number.parseFloat(readLocal(ZOOM_KEY, "4"));
    return Number.isFinite(n) && n >= 1 && n <= 5 ? Math.round(n) : 4;
  });
  const [hideDone, setHideDone] = useState<boolean>(() => readLocal(HIDE_DONE_KEY, "0") === "1");
  // # danger-approved: configurable Track time auto-recenter delay (15s/45s/90s/Custom Xm Ys/Off) & Tools dual-tab state
  const [autoScroll, setAutoScroll] = useState<boolean>(() => readLocal(AUTO_SCROLL_KEY, "1") === "1");
  const [trackDelaySec, setTrackDelaySec] = useState<number>(() => {
    const raw = Number.parseInt(readLocal(TRACK_DELAY_KEY, "45"), 10);
    return Number.isFinite(raw) && raw >= 0 && raw <= 3600 ? raw : 45;
  });
  const trackDelaySecRef = useRef<number>(trackDelaySec);
  trackDelaySecRef.current = trackDelaySec;
  const [trackCustomOpen, setTrackCustomOpen] = useState<boolean>(() => {
    const raw = Number.parseInt(readLocal(TRACK_DELAY_KEY, "45"), 10);
    return Number.isFinite(raw) && raw > 0 && !TRACK_DELAY_PRESETS.includes(raw);
  });
  const [customDelayMins, setCustomDelayMins] = useState<string>(() => {
    const saved = Number.parseInt(readLocal(TRACK_DELAY_KEY, "45"), 10);
    const base =
      Number.isFinite(saved) && saved > 0 && !TRACK_DELAY_PRESETS.includes(saved)
        ? saved
        : Number.parseInt(readLocal(TRACK_CUSTOM_KEY, "120"), 10) || 120;
    return String(Math.floor(Math.max(0, Math.min(3600, base)) / 60));
  });
  const [customDelaySecs, setCustomDelaySecs] = useState<string>(() => {
    const saved = Number.parseInt(readLocal(TRACK_DELAY_KEY, "45"), 10);
    const base =
      Number.isFinite(saved) && saved > 0 && !TRACK_DELAY_PRESETS.includes(saved)
        ? saved
        : Number.parseInt(readLocal(TRACK_CUSTOM_KEY, "120"), 10) || 120;
    return String(Math.max(0, Math.min(3600, base)) % 60);
  });
  // # danger-approved: add 3rd "sync" tab & decoupled FastNoteSync/CalDAV/Reverse-Reconcile state
  const [toolsTab, setToolsTab] = useState<"overview" | "settings" | "sync">("overview");
  const [integMeta, setIntegMeta] = useState<DayPlannerIntegrationsPublic | null>(null);
  const [fnsEnabled, setFnsEnabled] = useState<boolean>(true);
  const [fnsBaseUrl, setFnsBaseUrl] = useState<string>("");
  const [fnsFallbackUrl, setFnsFallbackUrl] = useState<string>("");
  const [fnsVault, setFnsVault] = useState<string>("obsidian");
  const [fnsDailyDir, setFnsDailyDir] = useState<string>("notes/dailynotes");
  const [fnsTokenInput, setFnsTokenInput] = useState<string>("");
  const [caldavEnabled, setCaldavEnabled] = useState<boolean>(true);
  const [caldavUrl, setCaldavUrl] = useState<string>("");
  const [caldavUser, setCaldavUser] = useState<string>("");
  const [caldavPassInput, setCaldavPassInput] = useState<string>("");
  const [caldavName, setCaldavName] = useState<string>("");
  const [revReconcile, setRevReconcile] = useState<boolean>(true);
  const [revAllTodos, setRevAllTodos] = useState<boolean>(true);
  const [syncSaving, setSyncSaving] = useState<boolean>(false);
  const [fnsTestState, setFnsTestState] = useState<{ busy: boolean; ok?: boolean; text?: string }>({ busy: false });
  const [calTestState, setCalTestState] = useState<{ busy: boolean; ok?: boolean; text?: string }>({ busy: false });
  const [revBusy, setRevBusy] = useState<boolean>(false);

  const hydrateIntegrations = useCallback(async () => {
    const cfg = await fetchServerIntegrations();
    if (!cfg) return;
    setIntegMeta(cfg);
    setFnsEnabled(cfg.fastnotesync.enabled);
    setFnsBaseUrl(cfg.fastnotesync.baseUrl);
    setFnsFallbackUrl(cfg.fastnotesync.fallbackUrl);
    setFnsVault(cfg.fastnotesync.vault);
    setFnsDailyDir(cfg.fastnotesync.dailyNoteDir);
    setFnsTokenInput("");
    setCaldavEnabled(cfg.caldav.enabled);
    setCaldavUrl(cfg.caldav.url);
    setCaldavUser(cfg.caldav.username);
    setCaldavName(cfg.caldav.calendarName);
    setCaldavPassInput("");
    setRevReconcile(cfg.caldav.reverseReconcile);
    setRevAllTodos(cfg.caldav.reconcileAllTodos);
  }, []);
  // # danger-approved: hydrateIntegrations effect moved below showTools declaration to prevent TDZ ReferenceError
  const [listFilter, setListFilter] = useState<"all" | "pending" | "doing" | "cal" | "urgent" | "done">("all");
  // # danger-approved: interactive Tag Aggregation state (active tag filter, collapsible tag cloud, and Axis return target)
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [tagBarOpen, setTagBarOpen] = useState<boolean>(false);
  const [tagOriginView, setTagOriginView] = useState<"timeline" | "list" | null>(null);
  // # danger-approved: native Sub-Todos interactive expand/hide-done/draft/adding & in-place double-click edit state
  const [subtodoOpenMap, setSubtodoOpenMap] = useState<Record<string, boolean>>({});
  const [subtodoHideDoneMap, setSubtodoHideDoneMap] = useState<Record<string, boolean>>({});
  const [subtodoDraftMap, setSubtodoDraftMap] = useState<Record<string, string>>({});
  const [subtodoAddingUiId, setSubtodoAddingUiId] = useState<string | null>(null);
  const [editingSubKey, setEditingSubKey] = useState<string | null>(null);
  const [editingSubDraft, setEditingSubDraft] = useState<string>("");
  const editingSubMetaRef = useRef<{ item: UiPlanItem; sub: SubTodoItem } | null>(null);
  const editingSubDraftRef = useRef<string>("");
  editingSubDraftRef.current = editingSubDraft;
  const subEditRef = useRef<HTMLTextAreaElement | null>(null);
  // # danger-approved: toggleable double-click inline editor state, default mode (Form/Raw), completion chime, & Dark Mode theme preset (Plan C Ice Blue / Plan B Mist Violet)
  const [dark, setDark] = useState<boolean>(() => isDarkTheme());
  // # danger-approved: restore saved Dark Mode theme preset among blue | violet | teal
  // # danger-approved: restore saved Theme accent & independent 3-way Light/Dark Axis DOING styles (aura | dusk | copper)
  const [darkTheme, setDarkTheme] = useState<DarkThemeId>(() => {
    const saved = readLocal(DARK_THEME_KEY, "blue");
    return saved === "violet" || saved === "teal" ? saved : "blue";
  });
  const [axisDoingLight, setAxisDoingLight] = useState<AxisDoingStyle>(() => {
    const saved = readLocal(AXIS_DOING_LIGHT_KEY, "aura");
    return saved === "dusk" || saved === "copper" ? saved : "aura";
  });
  const [axisDoingDark, setAxisDoingDark] = useState<AxisDoingStyle>(() => {
    const saved = readLocal(AXIS_DOING_DARK_KEY, "dusk");
    return saved === "aura" || saved === "copper" ? saved : "dusk";
  });
  // # danger-approved: Light Mode Axis DONE/TODO tone state defaulting to Tune B ('steel'), with Tune A ('graphite'), Tune C ('smoked'), & 'classic' rollback
  const [axisLightTone, setAxisLightTone] = useState<AxisLightToneStyle>(() => {
    const saved = readLocal(AXIS_LIGHT_TONE_KEY, "steel");
    return saved === "graphite" || saved === "smoked" || saved === "classic" ? saved : "steel";
  });
  // # danger-approved: Dark Mode Axis DONE/TODO tone state defaulting to Plan B ('slate') with instant 'classic' rollback
  const [axisDarkTone, setAxisDarkTone] = useState<AxisDarkToneStyle>(() => {
    const saved = readLocal(AXIS_DARK_TONE_KEY, "slate");
    return saved === "obsidian" || saved === "classic" ? saved : "slate";
  });
  // # danger-approved: restore saved 3-way Dark List style preset (aura default | dusk | accent)
  const [listDarkStyle, setListDarkStyle] = useState<ListDarkStyle>(() => {
    const saved = readLocal(LIST_DARK_STYLE_KEY, "aura");
    return saved === "dusk" || saved === "accent" ? saved : "aura";
  });
  const [globalFont, setGlobalFont] = useState<boolean>(() => readLocal(GLOBAL_FONT_KEY, "0") === "1");
  const [dblClickEdit, setDblClickEdit] = useState<boolean>(() => readLocal(DBLCLICK_EDIT_KEY, "1") !== "0");
  const [defaultEditMode, setDefaultEditMode] = useState<"form" | "raw">(() =>
    readLocal(DEFAULT_EDIT_MODE_KEY, "form") === "raw" ? "raw" : "form",
  );
  const [doneSound, setDoneSound] = useState<boolean>(() => readLocal(DONE_SOUND_KEY, "1") !== "0");
  const doneSoundRef = useRef<boolean>(doneSound);
  doneSoundRef.current = doneSound;
  // # danger-approved: persist selected soundcn completion chime preset
  const [doneSoundId, setDoneSoundId] = useState<DoneSoundId>(() => {
    const saved = readLocal(DONE_SOUND_ID_KEY, "success-chime");
    return SOUNDCN_PRESETS.some((p) => p.id === saved) ? (saved as DoneSoundId) : "success-chime";
  });
  const doneSoundIdRef = useRef<DoneSoundId>(doneSoundId);
  doneSoundIdRef.current = doneSoundId;

  // # danger-approved: true in-place edit state & refs (auto-resize textarea, smart field focus, click-outside auto-commit)
  const [expandedUiId, setExpandedUiId] = useState<string | null>(null);
  const [inlineRawMode, setInlineRawMode] = useState<boolean>(false);
  const [inlineStatusOpen, setInlineStatusOpen] = useState<boolean>(false);
  const [editDraft, setEditDraft] = useState<TaskLineDraft | null>(null);
  const [rawDraft, setRawDraft] = useState<string>("");
  const inlineBodyRef = useRef<HTMLTextAreaElement | null>(null);
  const inlineTimeRef = useRef<HTMLInputElement | null>(null);
  const inlineSupRef = useRef<HTMLInputElement | null>(null);
  const editingItemRef = useRef<UiPlanItem | null>(null);
  const inlineStateRef = useRef({ inlineRawMode: false, rawDraft: "", editDraft: null as TaskLineDraft | null });
  inlineStateRef.current = { inlineRawMode, rawDraft, editDraft };
  // # danger-approved: protect both parent and sub-todo in-place edits from live poll overwrite
  const isEditingRef = useRef<boolean>(false);
  isEditingRef.current = expandedUiId !== null || editingSubKey !== null;

  const [showAdd, setShowAdd] = useState(false);
  const [showTools, setShowTools] = useState(false);
  // # danger-approved: hydrate decoupled FastNoteSync & CalDAV settings when Sync tab opens (placed after showTools declaration)
  useEffect(() => {
    if (showTools && toolsTab === "sync") {
      void hydrateIntegrations();
    }
  }, [showTools, toolsTab, hydrateIntegrations]);
  // # danger-approved: bespoke Day Planner calendar popover, collapsible List mini-calendar drawer, Google Calendar drag-range, & default recurring filter state
  const [showCal, setShowCal] = useState(false);
  const [calMode, setCalMode] = useState<"days" | "months">("days");
  const [calCursorYm, setCalCursorYm] = useState<string>("");
  const [dateNoteCache, setDateNoteCache] = useState<Record<string, { exists: boolean; pct: number }>>({});
  const [calOneOffDates, setCalOneOffDates] = useState<Record<string, true>>({});
  const [listCalOpen, setListCalOpen] = useState<boolean>(() => readLocal(LIST_CAL_OPEN_KEY, "0") === "1");
  const [hideRecurring, setHideRecurring] = useState<boolean>(() => readLocal(HIDE_RECURRING_KEY, "1") !== "0");
  // # danger-approved: track locally modified pref keys so async server hydration never clobbers fresh user edits
  const dirtyPrefsRef = useRef<Set<keyof DayPlannerPrefs>>(new Set());
  const isHydratingPrefsRef = useRef<boolean>(false);
  const persistPrefs = useCallback((patch: DayPlannerPrefs) => {
    for (const k of Object.keys(patch) as Array<keyof DayPlannerPrefs>) {
      dirtyPrefsRef.current.add(k);
    }
    pushServerPrefs(patch);
  }, []);
  const [selectedRange, setSelectedRange] = useState<{ start: string; end: string } | null>(null);
  const selectedRangeRef = useRef<{ start: string; end: string } | null>(null);
  selectedRangeRef.current = selectedRange;
  const [rangeData, setRangeData] = useState<RangePayload | null>(null);
  const rangeDataRef = useRef<RangePayload | null>(null);
  rangeDataRef.current = rangeData;
  const [rangeLoading, setRangeLoading] = useState<boolean>(false);
  const [rangeAnimDir, setRangeAnimDir] = useState<"left" | "right" | "expand" | "none">("none");
  const [rangeAnimKey, setRangeAnimKey] = useState<number>(0);
  const rangeCacheRef = useRef<Map<string, { at: number; data: RangePayload }>>(new Map());
  const rangeReqSeqRef = useRef<number>(0);
  const [calDragPreview, setCalDragPreview] = useState<{
    start: string;
    end: string;
    days: number;
    clamped: boolean;
    variant: "popover" | "drawer";
  } | null>(null);
  const calDragRef = useRef<{
    anchorIso: string;
    currentIso: string;
    variant: "popover" | "drawer";
    moved: boolean;
  } | null>(null);
  const calDragCleanupRef = useRef<(() => void) | null>(null);
  // # danger-approved: Add popover Form/Raw state with pre-filled raw template and smart caret placement
  const [addTitle, setAddTitle] = useState("");
  const [addTime, setAddTime] = useState("");
  const [addDur, setAddDur] = useState("10");
  // # danger-approved: support TODO [ ] / DOING [/] / Push [>] status selector in New Task modal
  const [addStatus, setAddStatus] = useState<" " | "/" | ">">(" ");
  const [addRawMode, setAddRawMode] = useState<boolean>(() => defaultEditMode === "raw");
  const [addRawText, setAddRawText] = useState<string>("");
  const addRawRef = useRef<HTMLTextAreaElement | null>(null);
  const addRawCaretRef = useRef<number | null>(null);

  // # danger-approved: optimistic state, smooth exit pins, & serial mutation queue
  const [activeTask, setActiveTask] = useState<UiPlanItem | null>(null);
  const [subMode, setSubMode] = useState<"menu" | "edit" | "postpone" | "customDone">("menu");
  const [flashKey, setFlashKey] = useState<string>("");
  const listCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [editText, setEditText] = useState("");
  const [postponeReason, setPostponeReason] = useState("");
  const [doneTime, setDoneTime] = useState("");
  const [doneDur, setDoneDur] = useState("");
  const [doneLoop, setDoneLoop] = useState("");

  const [optimisticMap, setOptimisticMap] = useState<Record<string, OptimisticPatch>>({});
  const [justDoneIds, setJustDoneIds] = useState<Record<string, number>>({});
  const [justDoingIds, setJustDoingIds] = useState<Record<string, number>>({});
  const [exitingPins, setExitingPins] = useState<Record<string, ExitingPin>>({});
  const [justEnteredIds, setJustEnteredIds] = useState<Record<string, boolean>>({});
  // # danger-approved: Plan B in-place DOING visual slot lock + original marker/time memory
  const [doingAnchorMap, setDoingAnchorMap] = useState<
    Record<string, { tier: number; startMins: number; line: number; prevMarker: string; prevTime: string }>
  >({});
  const doingAnchorMapRef = useRef(doingAnchorMap);
  doingAnchorMapRef.current = doingAnchorMap;
  const lastDockedDoingRef = useRef<{ item: UiPlanItem; dir: "up" | "down" } | null>(null);
  // # danger-approved: Plan D sync indicators & Plan E axis spine + bead commit pulse state
  const [syncingUiIds, setSyncingUiIds] = useState<Record<string, number>>({});
  const [spinePulses, setSpinePulses] = useState<Array<{ id: number; y: number; tone: "sage" | "amber" }>>([]);
  const [listCommittedIds, setListCommittedIds] = useState<Record<string, number>>({});
  const [hairlinePulseKey, setHairlinePulseKey] = useState<number>(0);
  const [statBumped, setStatBumped] = useState<boolean>(false);
  const pulseSeqRef = useRef<number>(1);
  const pulseTimersRef = useRef<Set<number>>(new Set());
  const hairlineTimerRef = useRef<number | null>(null);
  const statBumpTimerRef = useRef<number | null>(null);
  const timelineWrapRef = useRef<HTMLDivElement | null>(null);
  const dotRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const viewModeRef = useRef<"timeline" | "list">(viewMode);
  viewModeRef.current = viewMode;
  // # danger-approved: swipe-left reveal state & gesture tracking + non-passive wheel trap against browser Back gesture
  const SWIPE_REVEAL_PX = 92;
  const dpRootRef = useRef<HTMLDivElement | null>(null);
  const [swipedUiId, setSwipedUiId] = useState<string | null>(null);
  const [swipeDrag, setSwipeDrag] = useState<{ uiId: string; offset: number } | null>(null);
  const swipeSessionRef = useRef<{
    uiId: string;
    pointerId: number;
    startX: number;
    startY: number;
    baseOffset: number;
    locked: "h" | "v" | null;
    lastOffset: number;
    startTs: number;
  } | null>(null);
  const swipeSuppressClickUntilRef = useRef<number>(0);

  useEffect(() => {
    const el = dpRootRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.1 && Math.abs(e.deltaX) > 1) {
        e.preventDefault();
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  const pendingByUiIdRef = useRef<Map<string, number>>(new Map());
  const inFlightCountRef = useRef<number>(0);
  const exitingCountRef = useRef<number>(0);
  const mutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const animTimersRef = useRef<Map<string, number[]>>(new Map());
  // # danger-approved: replace one-shot lock with user-intent-aware live Track time state machine
  const trackPausedByUserRef = useRef<boolean>(false);
  const programmaticScrollUntilRef = useRef<number>(0);
  const idleRecenterTimerRef = useRef<number | null>(null);
  const hasInitialTrackedRef = useRef<boolean>(false);
  const prevTabVisibleRef = useRef<boolean>(Boolean(tab.visible));
  const [offNowDir, setOffNowDir] = useState<"up" | "down" | null>(null);

  const [preview, setPreview] = useState<{
    loading: boolean;
    target: string;
    data: NotePreviewPayload | null;
    error: string | null;
    copied: boolean;
  } | null>(null);

  // # danger-approved: Obsidian-style hover Page Preview popover state, timers, & 60s client cache
  const [hoverPreview, setHoverPreview] = useState<{
    target: string;
    displayTarget: string;
    top: number;
    left: number;
    placeAbove: boolean;
    loading: boolean;
    data: NotePreviewPayload | null;
    error: string | null;
  } | null>(null);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const hoverTargetRef = useRef<string | null>(null);
  const hoverNoteCacheRef = useRef<Map<string, { at: number; data: NotePreviewPayload }>>(new Map());

  // # danger-approved: dedicated scroll refs per view pane + List DOING focus tracking & smooth scroll helper
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const listScrollBodyRef = useRef<HTMLDivElement | null>(null);
  const listCardUiRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const activeListDoingUiIdRef = useRef<string | null>(null);
  const [dockDoingIdx, setDockDoingIdx] = useState<number>(0);
  const [listOffDoingDir, setListOffDoingDir] = useState<"up" | "down" | null>(null);
  const eventsRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const nowLineRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLDivElement | null>(null);
  const planRef = useRef<PlanPayload | null>(null);
  planRef.current = plan;

  // # danger-approved: smooth center-aligned scroll back to the in-place DOING card when user clicks the 36px Now-Doing dock
  const scrollListToDoing = useCallback((targetUiId?: string, behavior: ScrollBehavior = "smooth") => {
    const body = listScrollBodyRef.current;
    if (!body) return;
    const id = targetUiId || activeListDoingUiIdRef.current;
    const el = id ? listCardUiRefs.current.get(id) : null;
    if (el) {
      const bRect = body.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      if (bRect.height > 0 && eRect.height > 0) {
        const desiredTop = Math.max(48, Math.round((bRect.height - eRect.height) * 0.34));
        const targetTop = Math.max(0, Math.round(eRect.top - bRect.top + body.scrollTop - desiredTop));
        body.scrollTo({ top: targetTop, behavior });
      }
    }
  }, []);
  // # danger-approved: live refs for Track time & zero-rerender direct DOM sync during accordion ResizeObserver frames
  const [domNowTop, setDomNowTop] = useState<number>(0);
  const domNowTopRef = useRef<number>(0);
  const asideFilledRef = useRef<HTMLDivElement | null>(null);
  const domNowSyncTimerRef = useRef<number | null>(null);
  const domNowResizeOnlyRef = useRef<boolean>(false);
  const subtodoToggleUntilRef = useRef<number>(0);
  const tlSubFullModeRef = useRef<Record<string, boolean>>({});
  const autoScrollRef = useRef<boolean>(autoScroll);
  autoScrollRef.current = autoScroll;
  // # danger-approved: ref mirror of hideDone so scroll callbacks/timers never act on stale closure
  const hideDoneRef = useRef<boolean>(hideDone);
  hideDoneRef.current = hideDone;
  const [liveClock, setLiveClock] = useState<{ hhmm: string; mins: number } | null>(null);

  exitingCountRef.current = Object.keys(exitingPins).length;

  const clearItemTimers = useCallback((uiId: string) => {
    const timers = animTimersRef.current.get(uiId);
    if (timers) {
      for (const tid of timers) window.clearTimeout(tid);
      animTimersRef.current.delete(uiId);
    }
  }, []);

  useEffect(() => {
    // # danger-approved: pause 10s poll while inline editing & clear timers on unmount
    return () => {
      for (const timers of animTimersRef.current.values()) {
        for (const tid of timers) window.clearTimeout(tid);
      }
      animTimersRef.current.clear();
      for (const tid of pulseTimersRef.current.values()) {
        window.clearTimeout(tid);
      }
      pulseTimersRef.current.clear();
      if (hairlineTimerRef.current !== null) {
        window.clearTimeout(hairlineTimerRef.current);
        hairlineTimerRef.current = null;
      }
      if (statBumpTimerRef.current !== null) {
        window.clearTimeout(statBumpTimerRef.current);
        statBumpTimerRef.current = null;
      }
      // # danger-approved: clear Track time idle recenter timer, ResizeObserver sync timer, & active calendar drag listeners on unmount
      if (idleRecenterTimerRef.current !== null) {
        window.clearTimeout(idleRecenterTimerRef.current);
        idleRecenterTimerRef.current = null;
      }
      if (domNowSyncTimerRef.current !== null) {
        window.clearTimeout(domNowSyncTimerRef.current);
        domNowSyncTimerRef.current = null;
      }
      if (calDragCleanupRef.current) {
        calDragCleanupRef.current();
        calDragCleanupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof MutationObserver === "undefined" || typeof document === "undefined") return;
    const obs = new MutationObserver(() => setDark(isDarkTheme()));
    obs.observe(document.body, { attributes: true, attributeFilter: ["data-ds-dark-theme"] });
    return () => obs.disconnect();
  }, []);

  const flashToast = useCallback((kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
  }, []);

  // # danger-approved: Plan D sync refcount + Plan E axis spine/bead & hairline commit helpers
  const bumpSyncingUiId = useCallback((uiId: string, delta: 1 | -1) => {
    setSyncingUiIds((prev) => {
      const cur = prev[uiId] || 0;
      const nextVal = cur + delta;
      if (nextVal <= 0) {
        if (!prev[uiId]) return prev;
        const next = { ...prev };
        delete next[uiId];
        return next;
      }
      return { ...prev, [uiId]: nextVal };
    });
  }, []);

  const triggerHairlinePulse = useCallback(() => {
    const id = ++pulseSeqRef.current;
    setHairlinePulseKey(id);
    if (hairlineTimerRef.current !== null) {
      window.clearTimeout(hairlineTimerRef.current);
    }
    hairlineTimerRef.current = window.setTimeout(() => {
      hairlineTimerRef.current = null;
      setHairlinePulseKey((cur) => (cur === id ? 0 : cur));
    }, 740);
  }, []);

  const triggerStatBump = useCallback(() => {
    setStatBumped(true);
    if (statBumpTimerRef.current !== null) {
      window.clearTimeout(statBumpTimerRef.current);
    }
    statBumpTimerRef.current = window.setTimeout(() => {
      statBumpTimerRef.current = null;
      setStatBumped(false);
    }, 640);
  }, []);

  const triggerTaskCommitPulse = useCallback(
    (uiId: string | undefined, tone: "sage" | "amber" = "sage", bumpStat = false) => {
      if (bumpStat) triggerStatBump();
      const id = ++pulseSeqRef.current;
      window.requestAnimationFrame(() => {
        if (viewModeRef.current === "timeline" && uiId) {
          const dotEl = dotRefs.current.get(uiId);
          const wrapEl = timelineWrapRef.current;
          if (dotEl && wrapEl) {
            const dRect = dotEl.getBoundingClientRect();
            const wRect = wrapEl.getBoundingClientRect();
            if (dRect.height > 0 && wRect.height > 0) {
              const y = dRect.top - wRect.top + dRect.height / 2;
              setSpinePulses((prev) => [...prev.slice(-4), { id, y, tone }]);
              const tid = window.setTimeout(() => {
                pulseTimersRef.current.delete(tid);
                setSpinePulses((prev) => prev.filter((p) => p.id !== id));
              }, 800);
              pulseTimersRef.current.add(tid);
              return;
            }
          }
        } else if (viewModeRef.current === "list" && uiId) {
          setListCommittedIds((prev) => ({ ...prev, [uiId]: id }));
          const tid = window.setTimeout(() => {
            pulseTimersRef.current.delete(tid);
            setListCommittedIds((prev) => {
              if (prev[uiId] !== id) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
          }, 620);
          pulseTimersRef.current.add(tid);
          return;
        }
        triggerHairlinePulse();
      });
    },
    [triggerHairlinePulse, triggerStatBump],
  );

  useEffect(() => {
    if (!flashKey) return;
    const id = window.setTimeout(() => setFlashKey(""), 1600);
    return () => window.clearTimeout(id);
  }, [flashKey]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.kind === "err" ? 3600 : 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadPlan = useCallback(
    async (date?: string, forceRefresh = false, silent = false) => {
      if (!silent) setLoading(true);
      try {
        const cur = planRef.current;
        const canSkip = !forceRefresh && cur && cur.date === (date || cur.date) && cur.contentHash && cur.exists;
        const payload = await postJson<PlanPayload>("api/dsh-day-planner/plan", {
          ...(date ? { date } : {}),
          ...(forceRefresh ? { forceRefresh: true } : {}),
          ...(canSkip ? { knownHash: cur.contentHash } : {}),
        });
        if (payload.unchanged) {
          setLiveClock({ hhmm: payload.nowHhmm, mins: payload.nowMins });
          if (forceRefresh) triggerHairlinePulse();
          return;
        }
        // # danger-approved: silent minimal hairline settle on manual refresh (no ok toast)
        setPlan(payload);
        planRef.current = payload;
        setLiveClock({ hhmm: payload.nowHhmm, mins: payload.nowMins });
        if (!date && payload.date) setSelectedDate(payload.date);
        if (forceRefresh) triggerHairlinePulse();
      } catch (err) {
        if (!silent) flashToast("err", String((err as Error)?.message || err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [flashToast, triggerHairlinePulse],
  );

  // # danger-approved: range fetcher with 45s client LRU cache, zero-flash transitions, & day patch helper
  const loadRange = useCallback(
    async (
      startDate: string,
      endDate: string,
      forceRefresh = false,
      animDir: "left" | "right" | "expand" | "none" = "expand",
      silent = false,
    ) => {
      if (!startDate || !endDate) return;
      const cacheKey = `${startDate}..${endDate}`;
      const cached = !forceRefresh ? rangeCacheRef.current.get(cacheKey) : undefined;
      if (cached && Date.now() - cached.at < 45_000) {
        rangeDataRef.current = cached.data;
        setRangeData(cached.data);
        setRangeLoading(false);
        if (animDir !== "none") {
          setRangeAnimDir(animDir);
          setRangeAnimKey((k) => k + 1);
        }
        return;
      }

      const seq = ++rangeReqSeqRef.current;
      if (!silent) setRangeLoading(true);
      try {
        const data = await postJson<RangePayload>("api/dsh-day-planner/range", {
          startDate,
          endDate,
          ...(forceRefresh ? { forceRefresh: true } : {}),
        });
        if (seq !== rangeReqSeqRef.current) return;
        if (rangeCacheRef.current.size > 24) {
          const oldest = rangeCacheRef.current.keys().next().value;
          if (oldest) rangeCacheRef.current.delete(oldest);
        }
        rangeCacheRef.current.set(cacheKey, { at: Date.now(), data });
        rangeDataRef.current = data;
        setRangeData(data);
        setLiveClock({ hhmm: data.nowHhmm, mins: data.nowMins });
        if (animDir !== "none") {
          setRangeAnimDir(animDir);
          setRangeAnimKey((k) => k + 1);
        }
        if (forceRefresh) triggerHairlinePulse();
      } catch (err) {
        if (seq === rangeReqSeqRef.current && !silent) {
          flashToast("err", String((err as Error)?.message || err));
        }
      } finally {
        if (seq === rangeReqSeqRef.current && !silent) {
          setRangeLoading(false);
        }
      }
    },
    [flashToast, triggerHairlinePulse],
  );

  const patchDayInRangeState = useCallback((updatedDayPlan: PlanPayload) => {
    const targetDate = updatedDayPlan?.date;
    if (!targetDate) return;
    const patchPayload = (rp: RangePayload): RangePayload => {
      let changed = false;
      const nextDays = rp.days.map((d) => {
        if (d.date !== targetDate) return d;
        changed = true;
        const prevCalOnly = d.items.filter((x) => x.source === "caldav");
        const nextNoteItems = (updatedDayPlan.items || [])
          .filter((x) => x.source !== "caldav" && (x.line ?? 0) > 0)
          .map((x) => ({
            ...x,
            date: targetDate,
            source: x.source || ("note" as const),
          }));
        // # danger-approved: drop projected CalDAV cards once a matching note-backed item has been materialized
        const unmatchedPrevCal = prevCalOnly.filter((pc) => !nextNoteItems.some((ni) => caldavProjMatchesNoteItem(pc, ni)));
        const merged = [...nextNoteItems, ...unmatchedPrevCal].sort(
          (a, b) => a.startMins - b.startMins || a.line - b.line,
        );
        return {
          ...d,
          hasNote: Boolean(updatedDayPlan.hasNote ?? updatedDayPlan.exists),
          exists: Boolean(updatedDayPlan.exists),
          items: merged,
          progress: updatedDayPlan.progress,
        };
      });
      return changed ? { ...rp, days: nextDays } : rp;
    };

    if (rangeDataRef.current) {
      const next = patchPayload(rangeDataRef.current);
      if (next !== rangeDataRef.current) {
        rangeDataRef.current = next;
        setRangeData(next);
      }
    }
    for (const [k, entry] of rangeCacheRef.current.entries()) {
      const next = patchPayload(entry.data);
      if (next !== entry.data) {
        rangeCacheRef.current.set(k, { at: entry.at, data: next });
      }
    }
  }, []);

  // # danger-approved: clear inline edit, pins, & commit pulses when switching date/range/view/filter
  useEffect(() => {
    for (const timers of animTimersRef.current.values()) {
      for (const tid of timers) window.clearTimeout(tid);
    }
    // # danger-approved: reset in-place edit & sub-todo edit state on view/date/filter change
    animTimersRef.current.clear();
    editingItemRef.current = null;
    editingSubMetaRef.current = null;
    setExpandedUiId(null);
    setInlineStatusOpen(false);
    setEditingSubKey(null);
    setExitingPins({});
    setJustDoneIds({});
    setJustEnteredIds({});
    setSpinePulses([]);
    setListCommittedIds({});
  }, [selectedDate, selectedRange?.start, selectedRange?.end, viewMode, listFilter]);

  useEffect(() => {
    void loadPlan(selectedDate || undefined, false, false);
  }, [selectedDate, loadPlan]);

  useEffect(() => {
    return tab.actions.bindCommands({
      refresh: () => {
        const rng = selectedRangeRef.current;
        if (viewModeRef.current === "list" && rng) {
          void loadRange(rng.start, rng.end, true, "none", false);
        }
        void loadPlan(selectedDate || undefined, true, false);
      },
    });
  }, [tab.actions, loadPlan, loadRange, selectedDate]);

  // # danger-approved: pause background poll while editing inline; refresh immediately when tab becomes visible again
  useEffect(() => {
    const wasVisible = prevTabVisibleRef.current;
    prevTabVisibleRef.current = Boolean(tab.visible);
    if (!tab.visible) return;
    if (!wasVisible && inFlightCountRef.current === 0 && exitingCountRef.current === 0 && !isEditingRef.current) {
      void loadPlan(selectedDate || undefined, false, true);
    }
    const id = window.setInterval(() => {
      if (inFlightCountRef.current > 0 || exitingCountRef.current > 0 || isEditingRef.current) return;
      void loadPlan(selectedDate || undefined, false, true);
    }, 10_000);
    return () => window.clearInterval(id);
  }, [tab.visible, selectedDate, loadPlan]);

  const runAction = useCallback(
    async (key: string, payload: Record<string, unknown>, _okLabel?: string, trackText?: string) => {
      setBusyKey(key);
      inFlightCountRef.current += 1;
      let ok = false;
      const job = mutationQueueRef.current.then(async () => {
        const prevDone = planRef.current?.progress?.doneCount;
        const res = await postJson<PlanPayload>("api/dsh-day-planner/action", {
          date: planRef.current?.date || selectedDate || undefined,
          ...payload,
        });
        // # danger-approved: also sync rangeData when action mutates a day present in active multi-day range
        if (!res.date || res.date === planRef.current?.date) {
          planRef.current = res;
          setPlan(res);
        }
        patchDayInRangeState(res);
        setActiveTask(null);
        setSubMode("menu");
        const nextDone = res.progress?.doneCount;
        const statChanged = prevDone !== undefined && nextDone !== undefined && prevDone !== nextDone;
        if (trackText) {
          const added = assignUiIds(res.items || []).find(
            (x) => x.displayText.includes(trackText) || x.rawLine.includes(trackText),
          );
          if (added) {
            triggerTaskCommitPulse(added.uiId, added.status === "/" ? "amber" : "sage", statChanged);
          } else {
            if (statChanged) triggerStatBump();
            triggerHairlinePulse();
          }
        } else {
          if (statChanged) triggerStatBump();
          triggerHairlinePulse();
        }
        ok = true;
      });
      mutationQueueRef.current = job.catch(() => {});
      try {
        await job;
        return ok;
      } catch (err) {
        flashToast("err", String((err as Error)?.message || err));
        return false;
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
        setBusyKey("");
      }
    },
    [selectedDate, flashToast, triggerTaskCommitPulse, triggerHairlinePulse, triggerStatBump],
  );

  // # danger-approved: native Sub-Todos optimistic mutation handlers (toggle, add, delete) synced to both single-day & multi-day state
  const isSubtodoExpanded = useCallback(
    (item: UiPlanItem, defaultOpen: boolean) => {
      if (subtodoAddingUiId === item.uiId) return true;
      if (Object.prototype.hasOwnProperty.call(subtodoOpenMap, item.uiId)) {
        return Boolean(subtodoOpenMap[item.uiId]);
      }
      return defaultOpen;
    },
    [subtodoOpenMap, subtodoAddingUiId],
  );

  const toggleSubtodoDrawer = useCallback((uiId: string, currentlyOpen: boolean) => {
    // # danger-approved: hold Track-time auto-scroll briefly on drawer toggle so card stays pixel-locked under cursor
    subtodoToggleUntilRef.current = Date.now() + 800;
    setSubtodoOpenMap((prev) => ({ ...prev, [uiId]: !currentlyOpen }));
    if (currentlyOpen) {
      if (subtodoAddingUiId === uiId) setSubtodoAddingUiId(null);
      if (editingSubMetaRef.current?.item.uiId === uiId) {
        // # danger-approved: close active sub-todo editor cleanly when collapsing its drawer
        editingSubMetaRef.current = null;
        setEditingSubKey(null);
      }
    }
  }, [subtodoAddingUiId]);

  const mutateLocalSubtodos = useCallback(
    (targetDate: string, parentRawLine: string, updater: (subs: SubTodoItem[]) => SubTodoItem[]) => {
      const applyToItems = (items: PlanItem[]) =>
        items.map((it) => {
          if (it.rawLine !== parentRawLine) return it;
          return { ...it, subtodos: updater(it.subtodos || []) };
        });

      if (planRef.current && (!targetDate || planRef.current.date === targetDate)) {
        const nextPlan: PlanPayload = { ...planRef.current, items: applyToItems(planRef.current.items || []) };
        planRef.current = nextPlan;
        setPlan(nextPlan);
      }
      if (rangeDataRef.current && targetDate) {
        const nextDays = rangeDataRef.current.days.map((d) =>
          d.date === targetDate ? { ...d, items: applyToItems(d.items || []) } : d,
        );
        const nextRange: RangePayload = { ...rangeDataRef.current, days: nextDays };
        rangeDataRef.current = nextRange;
        setRangeData(nextRange);
      }
    },
    [],
  );

  const handleToggleSubtodo = useCallback(
    (item: UiPlanItem, sub: SubTodoItem) => {
      const targetDate = item.date || planRef.current?.date || selectedDate || "";
      const nextDone = !sub.done;
      const nextMk = nextDone ? "x" : " ";
      mutateLocalSubtodos(targetDate, item.rawLine, (subs) =>
        subs.map((s) =>
          s.index === sub.index
            ? {
                ...s,
                done: nextDone,
                status: nextMk,
                rawLine: s.rawLine.replace(/^([ \t]+-\s*\[)[^\]](\])/, `$1${nextMk}$2`),
              }
            : s,
        ),
      );
      void runAction(`sub-toggle-${item.uiId}-${sub.index}`, {
        action: "toggleSubtodo",
        date: targetDate || undefined,
        parentLine: item.line,
        parentRawLine: item.rawLine,
        subIndex: sub.index,
        subRawLine: sub.rawLine,
        done: nextDone,
      });
    },
    [selectedDate, mutateLocalSubtodos, runAction],
  );

  const handleAddSubtodo = useCallback(
    (item: UiPlanItem) => {
      const rawText = (subtodoDraftMap[item.uiId] || "").trim();
      if (!rawText) return;
      const targetDate = item.date || planRef.current?.date || selectedDate || "";
      setSubtodoDraftMap((prev) => ({ ...prev, [item.uiId]: "" }));
      setSubtodoOpenMap((prev) => ({ ...prev, [item.uiId]: true }));
      if (subtodoAddingUiId === item.uiId) setSubtodoAddingUiId(null);
      mutateLocalSubtodos(targetDate, item.rawLine, (subs) => [
        ...subs,
        {
          index: subs.length,
          line: item.line + subs.length + 1,
          indent: "  ",
          status: " ",
          done: false,
          cancelled: false,
          text: rawText,
          rawLine: `  - [ ] ${rawText}`,
          displayHtml: escapeHtmlClient(rawText),
          displayText: rawText,
        },
      ]);
      void runAction(`sub-add-${item.uiId}`, {
        action: "addSubtodo",
        date: targetDate || undefined,
        parentLine: item.line,
        parentRawLine: item.rawLine,
        text: rawText,
      });
    },
    [subtodoDraftMap, subtodoAddingUiId, selectedDate, mutateLocalSubtodos, runAction],
  );

  const handleDeleteSubtodo = useCallback(
    (item: UiPlanItem, sub: SubTodoItem) => {
      const targetDate = item.date || planRef.current?.date || selectedDate || "";
      if (editingSubMetaRef.current?.item.uiId === item.uiId && editingSubMetaRef.current?.sub.index === sub.index) {
        editingSubMetaRef.current = null;
        setEditingSubKey(null);
      }
      mutateLocalSubtodos(targetDate, item.rawLine, (subs) =>
        subs.filter((s) => s.index !== sub.index).map((s, idx) => ({ ...s, index: idx })),
      );
      void runAction(`sub-del-${item.uiId}-${sub.index}`, {
        action: "deleteSubtodo",
        date: targetDate || undefined,
        parentLine: item.line,
        parentRawLine: item.rawLine,
        subIndex: sub.index,
        subRawLine: sub.rawLine,
      });
    },
    [selectedDate, mutateLocalSubtodos, runAction],
  );

  // # danger-approved: true in-place double-click sub-todo editing (optimistic 0ms update, Frame-0 CSS autogrow, exact click-coordinate caret, click-outside auto-commit)
  const handleEditSubtodo = useCallback(
    (item: UiPlanItem, sub: SubTodoItem, nextTextRaw: string) => {
      const nextText = nextTextRaw.replace(/\r?\n/g, " ").trim();
      if (!nextText || nextText === sub.text.trim()) return;
      const targetDate = item.date || planRef.current?.date || selectedDate || "";
      mutateLocalSubtodos(targetDate, item.rawLine, (subs) =>
        subs.map((s) =>
          s.index === sub.index
            ? {
                ...s,
                text: nextText,
                displayText: nextText,
                displayHtml: escapeHtmlClient(nextText),
                rawLine: s.rawLine.replace(/^([ \t]+-\s*\[.\]\s+).*$/, `$1${nextText}`),
              }
            : s,
        ),
      );
      void runAction(`sub-edit-${item.uiId}-${sub.index}`, {
        action: "editSubtodo",
        date: targetDate || undefined,
        parentLine: item.line,
        parentRawLine: item.rawLine,
        subIndex: sub.index,
        subRawLine: sub.rawLine,
        text: nextText,
      });
    },
    [selectedDate, mutateLocalSubtodos, runAction],
  );

  const closeSubtodoEdit = useCallback(() => {
    editingSubMetaRef.current = null;
    setEditingSubKey(null);
  }, []);

  const saveSubtodoEdit = useCallback(
    (item: UiPlanItem, sub: SubTodoItem, draftText: string) => {
      const clean = draftText.replace(/\r?\n/g, " ").trim();
      closeSubtodoEdit();
      if (clean && clean !== sub.text.trim()) {
        handleEditSubtodo(item, sub, clean);
      }
    },
    [closeSubtodoEdit, handleEditSubtodo],
  );

  const openSubtodoEdit = useCallback(
    (item: UiPlanItem, sub: SubTodoItem, e?: React.MouseEvent) => {
      let caretPos = sub.text.length;
      if (e) {
        const target = e.target as Element | null;
        if (target?.closest?.("a, button, input, textarea")) return;
        // # danger-approved: capture exact clicked character offset inside sub-todo text BEFORE mounting in-place editor
        const txtEl = (e.currentTarget as Element).querySelector(".dp-tl-sub-txt, .dp-sub-txt");
        const renderedOff = getClickedCharOffsetInElement(txtEl, e.clientX, e.clientY);
        if (renderedOff !== null) {
          caretPos = mapRenderedOffsetToSource(sub.text, txtEl?.textContent || "", renderedOff);
        }
        e.stopPropagation();
      }
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        /* ignore */
      }
      editingItemRef.current = null;
      setInlineStatusOpen(false);
      setExpandedUiId(null);
      const subKey = `${item.uiId}::${sub.index}`;
      editingSubMetaRef.current = { item, sub };
      setEditingSubDraft(sub.text);
      setEditingSubKey(subKey);
      window.requestAnimationFrame(() => {
        const inp = subEditRef.current;
        if (inp) {
          inp.focus();
          try {
            const clamped = Math.max(0, Math.min(caretPos, inp.value.length));
            inp.setSelectionRange(clamped, clamped);
          } catch {
            /* ignore */
          }
        }
      });
    },
    [],
  );

  // # danger-approved: click-outside auto-commit & Esc cancel for in-place sub-todo editing (height managed synchronously by CSS .dp-autogrow)
  useEffect(() => {
    if (!editingSubKey) return;
    const onOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (target.closest?.(".is-sub-editing, .dp-toast")) return;
      const meta = editingSubMetaRef.current;
      if (!meta) {
        closeSubtodoEdit();
        return;
      }
      saveSubtodoEdit(meta.item, meta.sub, editingSubDraftRef.current);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing) {
        closeSubtodoEdit();
      }
    };
    document.addEventListener("pointerdown", onOutsidePointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onOutsidePointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [editingSubKey, closeSubtodoEdit, saveSubtodoEdit]);

  const clearHoverTimers = useCallback(() => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  const closeHoverPreviewNow = useCallback(() => {
    clearHoverTimers();
    hoverTargetRef.current = null;
    setHoverPreview(null);
  }, [clearHoverTimers]);

  const scheduleHoverClose = useCallback(() => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      hoverCloseTimerRef.current = null;
      hoverTargetRef.current = null;
      setHoverPreview(null);
    }, 220);
  }, []);

  // # danger-approved: calendar Escape handling & visited-date status cache sync
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeHoverPreviewNow();
        if (showCal) {
          setShowCal(false);
        } else if (showTools) {
          setShowTools(false);
        } else if (showAdd) {
          setShowAdd(false);
        } else if (activeTask) {
          setActiveTask(null);
        } else if (preview) {
          setPreview(null);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearHoverTimers();
    };
  }, [closeHoverPreviewNow, clearHoverTimers, showCal, showTools, showAdd, activeTask, preview]);

  useEffect(() => {
    if (!plan?.date || plan.unchanged) return;
    setDateNoteCache((prev) => ({
      ...prev,
      [plan.date]: { exists: Boolean(plan.exists), pct: plan.progress?.itemsPct ?? 0 },
    }));
    if (plan.calOneOffDates && plan.calOneOffDates.length > 0) {
      setCalOneOffDates((prev) => {
        const next = { ...prev };
        for (const d of plan.calOneOffDates || []) next[d] = true;
        return next;
      });
    }
  }, [plan]);

  // # danger-approved: populate mini-calendar dots from multi-day range payloads
  useEffect(() => {
    if (!rangeData?.days) return;
    setDateNoteCache((prev) => {
      const next = { ...prev };
      for (const d of rangeData.days) {
        next[d.date] = { exists: Boolean(d.hasNote), pct: d.progress?.itemsPct ?? 0 };
      }
      return next;
    });
    if (rangeData.calOneOffDates && rangeData.calOneOffDates.length > 0) {
      setCalOneOffDates((prev) => {
        const next = { ...prev };
        for (const d of rangeData.calOneOffDates || []) next[d] = true;
        return next;
      });
    }
  }, [rangeData]);

  useEffect(() => {
    const baseDate = plan?.date || selectedDate || plan?.today || "";
    if (baseDate && baseDate.length >= 7) {
      setCalCursorYm(baseDate.slice(0, 7));
    }
  }, [plan?.date, selectedDate, plan?.today]);

  useEffect(() => {
    if (!showTools) {
      setShowCal(false);
      setCalMode("days");
    }
  }, [showTools]);

  const openNotePreview = useCallback(
    async (target: string, sourcePathOverride?: string) => {
      closeHoverPreviewNow();
      const cached = hoverNoteCacheRef.current.get(target);
      if (cached && Date.now() - cached.at < 60_000) {
        setPreview({ loading: false, target, data: cached.data, error: null, copied: false });
        return;
      }
      setPreview({ loading: true, target, data: null, error: null, copied: false });
      try {
        const data = await postJson<NotePreviewPayload>("api/dsh-day-planner/note", {
          target,
          sourcePath: sourcePathOverride || plan?.sourcePath || "",
        });
        hoverNoteCacheRef.current.set(target, { at: Date.now(), data });
        setPreview({ loading: false, target, data, error: null, copied: false });
      } catch (err) {
        setPreview({
          loading: false,
          target,
          data: null,
          error: String((err as Error)?.message || err),
          copied: false,
        });
      }
    },
    [plan?.sourcePath, closeHoverPreviewNow],
  );

  // # danger-approved: Obsidian-style hover preview on internal wikilinks & block embeds (supports multi-day range data-source-path)
  const handleRichMouseOver = useCallback(
    (e: React.MouseEvent) => {
      const el = e.target as Element | null;
      const anchor = el?.closest?.("a.internal-link") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("data-href") || anchor.getAttribute("href");
      if (!href) return;
      const anchorSourcePath = anchor.getAttribute("data-source-path") || plan?.sourcePath || "";
      // Suppress overlapping browser native title tooltip while keeping label for popover header
      const origTitle = anchor.getAttribute("title") || anchor.getAttribute("data-orig-title") || "";
      if (anchor.hasAttribute("title")) {
        anchor.setAttribute("data-orig-title", origTitle);
        anchor.removeAttribute("title");
      }
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
        hoverCloseTimerRef.current = null;
      }
      if (hoverTargetRef.current === href && hoverPreview) return;

      const rect = anchor.getBoundingClientRect();
      const popW = Math.min(360, window.innerWidth - 24);
      const placeAbove = window.innerHeight - rect.bottom < 190 && rect.top > 160;
      const top = placeAbove ? Math.max(12, rect.top - 8) : Math.min(window.innerHeight - 80, rect.bottom + 8);
      const left = Math.max(12, Math.min(rect.left - 48, window.innerWidth - popW - 12));
      const shortDisplay =
        origTitle ||
        href.replace(/^notes\/(?:dailynotes|zettelkasten)\//i, "").replace(/\.md(?=#|$)/i, "");

      if (hoverOpenTimerRef.current !== null) {
        window.clearTimeout(hoverOpenTimerRef.current);
      }
      hoverOpenTimerRef.current = window.setTimeout(async () => {
        hoverOpenTimerRef.current = null;
        hoverTargetRef.current = href;
        const cached = hoverNoteCacheRef.current.get(href);
        if (cached && Date.now() - cached.at < 60_000) {
          setHoverPreview({
            target: href,
            displayTarget: shortDisplay,
            top,
            left,
            placeAbove,
            loading: false,
            data: cached.data,
            error: null,
          });
          return;
        }
        setHoverPreview({
          target: href,
          displayTarget: shortDisplay,
          top,
          left,
          placeAbove,
          loading: true,
          data: null,
          error: null,
        });
        try {
          const data = await postJson<NotePreviewPayload>("api/dsh-day-planner/note", {
            target: href,
            sourcePath: anchorSourcePath,
          });
          hoverNoteCacheRef.current.set(href, { at: Date.now(), data });
          if (hoverTargetRef.current === href) {
            setHoverPreview((prev) =>
              prev && prev.target === href ? { ...prev, loading: false, data, error: null } : prev,
            );
          }
        } catch (err) {
          if (hoverTargetRef.current === href) {
            setHoverPreview((prev) =>
              prev && prev.target === href
                ? { ...prev, loading: false, error: String((err as Error)?.message || err) }
                : prev,
            );
          }
        }
      }, 180);
    },
    [hoverPreview, plan?.sourcePath],
  );

  const handleRichMouseOut = useCallback(
    (e: React.MouseEvent) => {
      const el = e.target as Element | null;
      const anchor = el?.closest?.("a.internal-link");
      if (!anchor) return;
      const rel = e.relatedTarget as Element | null;
      if (rel && (anchor.contains(rel) || rel.closest?.(".dp-hover-popover"))) return;
      scheduleHoverClose();
    },
    [scheduleHoverClose],
  );

  useEffect(() => {
    if (preview?.data?.highlightLine && highlightRef.current) {
      highlightRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [preview?.data?.highlightLine, preview?.data?.path]);

  const handleRichClick = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as Element | null;
      const anchor = target?.closest?.("a");
      if (!anchor) return;
      // # danger-approved: forward data-source-path so multi-day range wikilinks resolve against their day note
      if (anchor.classList.contains("internal-link")) {
        e.preventDefault();
        e.stopPropagation();
        const href = anchor.getAttribute("data-href") || anchor.getAttribute("href");
        const srcPath = anchor.getAttribute("data-source-path") || undefined;
        if (href) void openNotePreview(href, srcPath);
      } else if (anchor.classList.contains("external-link")) {
        e.stopPropagation();
      }
    },
    [openNotePreview],
  );

  // # danger-approved: optimistic items, progress, & queued zero-stall task mutations
  const baseItems = useMemo(() => assignUiIds(plan?.items || []), [plan?.items]);

  // # danger-approved: apply extended optimistic fields for inline edits
  const effectiveItems = useMemo<UiPlanItem[]>(() => {
    const hasOpt = Object.keys(optimisticMap).length > 0;
    if (!hasOpt) return baseItems;
    return baseItems.map((it) => {
      const patch = optimisticMap[it.uiId];
      if (!patch) return it;
      return {
        ...it,
        status: patch.status,
        statusWord: patch.statusWord,
        rawTime: patch.rawTime ?? it.rawTime,
        startMins: patch.startMins ?? it.startMins,
        endTime: patch.endTime !== undefined ? patch.endTime : it.endTime,
        supMins: patch.supMins ?? it.supMins,
        supLabel: patch.supLabel ?? it.supLabel,
        subMins: patch.subMins ?? it.subMins,
        subLabel: patch.subLabel ?? it.subLabel,
        rawLine: patch.rawLine ?? it.rawLine,
        displayText: patch.displayText ?? it.displayText,
        displayHtml: patch.displayHtml ?? applyStatusWordToHtml(it.displayHtml, patch.statusWord),
      };
    });
  }, [baseItems, optimisticMap]);

  const effectiveNowMins = liveClock?.mins ?? plan?.nowMins ?? 0;
  const effectiveNowHhmm = liveClock?.hhmm ?? plan?.nowHhmm ?? "";

  const effectiveProgress = useMemo(() => {
    if (!plan) return undefined;
    if (Object.keys(optimisticMap).length === 0) return plan.progress;
    return computeProgressFromItems(effectiveItems, effectiveNowMins);
  }, [plan, optimisticMap, effectiveItems, effectiveNowMins]);

  // # danger-approved: always preserve 23:59 END sentinel in Timeline even when hideDone is enabled
  const visibleItems = useMemo(() => {
    return effectiveItems.filter((it) => {
      if (it.isEnd) return true;
      if (hideDone && (it.status === "x" || it.status === "-")) {
        if (exitingPins[it.uiId]) return true;
        return false;
      }
      return true;
    });
  }, [effectiveItems, hideDone, exitingPins]);

  const matchesListFilter = useCallback(
    (st: string, filter: "all" | "pending" | "doing" | "cal" | "urgent" | "done") => {
      if (filter === "all") return true;
      if (filter === "pending") return st !== "x" && st !== "-";
      if (filter === "doing") return st === "/";
      if (filter === "cal") return st === "<";
      if (filter === "urgent") return st === "!";
      if (filter === "done") return st === "x" || st === "-";
      return true;
    },
    [],
  );

  // # danger-approved: helper extracting unified tags (section + inline #tags) & Tag Aggregation navigation
  const getItemTags = useCallback((it: Pick<PlanItem, "section" | "tags" | "isEnd">): string[] => {
    if (it.isEnd) return [];
    if (Array.isArray(it.tags) && it.tags.length > 0) return it.tags;
    const sec = String(it.section || "").trim();
    if (sec && sec !== "CalDAV") return [sec];
    return [];
  }, []);

  const formatCompactDuration = useCallback((mins: number): string => {
    const m = Math.max(0, Math.round(mins));
    if (m <= 0) return "0m";
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (h === 0) return `${r}m`;
    return r > 0 ? `${h}h${r}m` : `${h}h`;
  }, []);

  const enterTagAggregation = useCallback(
    (tag: string, fromView?: "timeline" | "list") => {
      const clean = String(tag || "").trim();
      if (!clean) return;
      const origin = fromView || viewMode;
      if (origin === "timeline") {
        setTagOriginView("timeline");
        setViewMode("list");
        writeLocal(VIEW_KEY, "list");
      }
      setSelectedTag(clean);
      setTagBarOpen(true);
      setListFilter("all");
      if (listScrollBodyRef.current) {
        listScrollBodyRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [viewMode],
  );

  const exitTagAggregation = useCallback(() => {
    setSelectedTag(null);
    setTagBarOpen(false);
    if (tagOriginView === "timeline") {
      setViewMode("timeline");
      writeLocal(VIEW_KEY, "timeline");
      setTagOriginView(null);
    }
  }, [tagOriginView]);

  const listItems = useMemo(() => {
    return visibleItems
      .filter((it) => {
        if (it.isEnd) return false;
        if (exitingPins[it.uiId]) return true;
        if (selectedTag && !getItemTags(it).includes(selectedTag)) return false;
        return matchesListFilter(it.status, listFilter);
      })
      .slice()
      .sort((a, b) => {
        // # danger-approved: Plan B lock in-place visual slot for DOING <-> TODO toggles via doingAnchorMap
        const pa = exitingPins[a.uiId];
        const pb = exitingPins[b.uiId];
        const aa = !pa && a.status !== "x" && a.status !== "-" ? doingAnchorMap[a.uiId] : undefined;
        const ab = !pb && b.status !== "x" && b.status !== "-" ? doingAnchorMap[b.uiId] : undefined;
        const ta = pa ? pa.frozenTier : aa ? aa.tier : listTierOf(a.status, a);
        const tb = pb ? pb.frozenTier : ab ? ab.tier : listTierOf(b.status, b);
        const ma = pa ? pa.frozenStartMins : aa ? aa.startMins : a.startMins;
        const mb = pb ? pb.frozenStartMins : ab ? ab.startMins : b.startMins;
        const la = pa ? pa.frozenLine : aa ? aa.line : a.line;
        const lb = pb ? pb.frozenLine : ab ? ab.line : b.line;
        return ta - tb || ma - mb || la - lb;
      });
  }, [visibleItems, listFilter, selectedTag, getItemTags, exitingPins, doingAnchorMap, matchesListFilter]);

  const enqueueTaskMutation = useCallback(
    (
      item: UiPlanItem,
      spec:
        | { type: "done"; time?: string; duration?: number; loop?: number }
        | { type: "reopen" }
        | { type: "doing"; setStartNow?: boolean }
        | { type: "setMarker"; marker: string }
        | { type: "postpone"; reason?: string },
      trackText?: string,
    ) => {
      // # danger-approved: route task mutations by item.date for multi-day List; projected CalDAV cards materialize into the daily note first
      if (exitingPins[item.uiId]) return;
      if (isProjectedCalItem(item) && (pendingByUiIdRef.current.get(item.uiId) || 0) > 0) return;
      const targetDate = item.date || planRef.current?.date || selectedDate || undefined;
      const isRangeItem = Boolean(selectedRangeRef.current && item.date && viewMode === "list");
      const uiId = item.uiId;

      const existingAnchor = doingAnchorMapRef.current[uiId];
      let targetStatus = item.status;
      let targetWord = item.statusWord;
      let targetRawTime = item.rawTime;
      let restoreMarkerForServer: string | undefined;
      let restoreTimeForServer: string | undefined;
      let kind: "done" | "reopen" | "move" = "move";

      if (spec.type === "done" || (spec.type === "setMarker" && spec.marker === "x")) {
        targetStatus = "x";
        targetWord = "DONE";
        kind = "done";
      } else if (spec.type === "reopen" || (spec.type === "setMarker" && (spec.marker === " " || spec.marker === ""))) {
        // # danger-approved: restore original CalDAV [<] / [!] / [>] marker & time when reverting DOING back to TODO
        const restored = spec.type === "reopen" && item.status === "/"
          ? inferRestoreMarker(item, existingAnchor)
          : " ";
        targetStatus = restored;
        targetWord = "TODO";
        restoreMarkerForServer = restored;
        if (spec.type === "reopen" && item.status === "/" && existingAnchor?.prevTime) {
          targetRawTime = existingAnchor.prevTime;
          restoreTimeForServer = existingAnchor.prevTime;
        }
        kind = "reopen";
      } else if (spec.type === "doing" || (spec.type === "setMarker" && spec.marker === "/")) {
        targetStatus = "/";
        targetWord = "DOING";
        if (spec.type === "doing" && spec.setStartNow && effectiveNowHhmm) {
          targetRawTime = effectiveNowHhmm;
        }
        kind = "move";
      } else if (spec.type === "postpone") {
        targetStatus = ">";
        targetWord = "TODO";
        kind = "move";
      } else if (spec.type === "setMarker") {
        targetStatus = spec.marker;
        targetWord = spec.marker === "-" ? "" : "TODO";
        kind = spec.marker === "-" ? "done" : "move";
      }

      // # danger-approved: Plan B in-place DOING morph (never collapse/teleport in List; preserve visual slot & only auto-switch filter if hidden)
      const isStartingDoing = targetStatus === "/" && item.status !== "/";
      const isStoppingDoing = item.status === "/" && targetStatus !== "/" && targetStatus !== "x" && targetStatus !== "-";
      let didAutoSwitchFilter = false;
      if (isStartingDoing) {
        if (!existingAnchor) {
          setDoingAnchorMap((prev) => ({
            ...prev,
            [uiId]: {
              tier: listTierOf(item.status, item),
              startMins: item.startMins,
              line: item.line,
              prevMarker: item.status,
              prevTime: item.rawTime,
            },
          }));
        }
        if (viewMode === "list" && !matchesListFilter("/", listFilter)) {
          setListFilter("all");
          didAutoSwitchFilter = true;
        }
      } else if (targetStatus === "x" || targetStatus === "-") {
        if (existingAnchor) {
          setDoingAnchorMap((prev) => {
            if (!prev[uiId]) return prev;
            const next = { ...prev };
            delete next[uiId];
            return next;
          });
        }
      }

      // Compute whether this mutation leaves/moves away from its current slot in the active view
      let willCollapse = false;
      if (viewMode === "timeline") {
        willCollapse = Boolean(hideDone && (targetStatus === "x" || targetStatus === "-"));
      } else if (!isStartingDoing && !isStoppingDoing) {
        const wasVisible = !hideDone || (item.status !== "x" && item.status !== "-");
        const willBeVisible =
          (!hideDone || (targetStatus !== "x" && targetStatus !== "-")) && matchesListFilter(targetStatus, listFilter);
        if (wasVisible && !willBeVisible) {
          willCollapse = true;
        } else if (wasVisible && willBeVisible && (listFilter === "all" || listFilter === "pending")) {
          const curIdx = listItems.findIndex((x) => x.uiId === uiId);
          const nextSorted = visibleItems
            .filter((x) => !x.isEnd && (!hideDone || (x.uiId === uiId ? targetStatus !== "x" && targetStatus !== "-" : x.status !== "x" && x.status !== "-")))
            .slice()
            .sort((a, b) => {
              const sa = a.uiId === uiId ? targetStatus : a.status;
              const sb = b.uiId === uiId ? targetStatus : b.status;
              return listTierOf(sa, a) - listTierOf(sb, b) || a.startMins - b.startMins || a.line - b.line;
            });
          const nxtIdx = nextSorted.findIndex((x) => x.uiId === uiId);
          if (curIdx >= 0 && nxtIdx >= 0 && nxtIdx !== curIdx) {
            willCollapse = true;
          }
        }
      }

      // Close sheet immediately so animation on underlying card is visible right away
      setActiveTask(null);
      setSubMode("menu");

      // # danger-approved: preserve start time and populate endTime on DONE (matching backend mark_done), clear endTime on reopen
      const nowMins = effectiveNowMins || planRef.current?.nowMins || 0;
      const doneEndTime =
        (spec.type === "done" && spec.time) || effectiveNowHhmm || planRef.current?.nowHhmm || item.endTime || item.rawTime;
      const isEarlyFutureDone =
        kind === "done" && targetStatus === "x" && nowMins > 0 && item.startMins > nowMins && !(spec.type === "done" && spec.time);
      if (isEarlyFutureDone && doneEndTime) {
        targetRawTime = doneEndTime;
      }
      const diffMins = isEarlyFutureDone ? 1 : Math.max(1, nowMins - item.startMins);
      const patch: OptimisticPatch = {
        status: targetStatus,
        statusWord: targetWord,
        ...(targetRawTime !== item.rawTime ? { rawTime: targetRawTime } : {}),
        ...(kind === "done" && targetStatus === "x"
          ? {
              endTime: doneEndTime,
              subMins: spec.type === "done" && spec.duration ? spec.duration : diffMins,
              subLabel: `${spec.type === "done" && spec.duration ? spec.duration : diffMins}m`,
            }
          : targetStatus !== "x" && targetStatus !== "-"
            ? { endTime: null }
            : {}),
      };
      setOptimisticMap((prev) => ({ ...prev, [uiId]: patch }));

      clearItemTimers(uiId);
      const timers: number[] = [];

      // # danger-approved: trigger soundcn completion chime on [x] completion
      if (doneSoundRef.current && targetStatus === "x" && item.status !== "x") {
        playDoneChime(doneSoundIdRef.current);
      }

      if (kind === "done") {
        setJustDoneIds((prev) => ({ ...prev, [uiId]: (prev[uiId] || 0) + 1 }));
      }
      // # danger-approved: Plan B trigger tactile in-place spring pop-out when starting DOING in List
      if (isStartingDoing && viewMode === "list") {
        setJustDoingIds((prev) => ({ ...prev, [uiId]: (prev[uiId] || 0) + 1 }));
        timers.push(
          window.setTimeout(() => {
            setJustDoingIds((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
          }, 480),
        );
      }

      if (willCollapse) {
        setExitingPins((prev) => ({
          ...prev,
          [uiId]: {
            frozenTier: listTierOf(item.status, item),
            frozenStartMins: item.startMins,
            frozenLine: item.line,
            phase: "celebrating",
            kind,
          },
        }));
        // # danger-approved: ensure CSS collapse transition finishes completely before unpinning
        const collapseDelay = kind === "done" ? 160 : 85;
        const finishDelay = kind === "done" ? 465 : 390;
        timers.push(
          window.setTimeout(() => {
            setExitingPins((prev) => {
              const cur = prev[uiId];
              if (!cur) return prev;
              return { ...prev, [uiId]: { ...cur, phase: "collapsing" } };
            });
          }, collapseDelay),
        );
        timers.push(
          window.setTimeout(() => {
            setExitingPins((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
            setJustDoneIds((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
            setJustEnteredIds((prev) => ({ ...prev, [uiId]: true }));
            const tEnter = window.setTimeout(() => {
              setJustEnteredIds((prev) => {
                if (!prev[uiId]) return prev;
                const next = { ...prev };
                delete next[uiId];
                return next;
              });
            }, 260);
            animTimersRef.current.set(uiId, [tEnter]);
          }, finishDelay),
        );
      } else if (kind === "done") {
        timers.push(
          window.setTimeout(() => {
            setJustDoneIds((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
          }, 500),
        );
      } else if (isStartingDoing && viewMode === "list" && didAutoSwitchFilter) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            scrollListToDoing(uiId, "smooth");
          });
        });
      }
      // # danger-approved: do not re-arm Track-time auto-scroll on task-start while Hide Done suppresses jump-to-now
      if (isStartingDoing && viewMode === "timeline" && !hideDone) {
        trackPausedByUserRef.current = false;
      }
      animTimersRef.current.set(uiId, timers);

      // # danger-approved: Plan D sync indicator during FIFO mutation + Plan E spine/bead commit pulse on settle
      pendingByUiIdRef.current.set(uiId, (pendingByUiIdRef.current.get(uiId) || 0) + 1);
      inFlightCountRef.current += 1;
      bumpSyncingUiId(uiId, 1);

      mutationQueueRef.current = mutationQueueRef.current
        .then(async () => {
          const prevDone = planRef.current?.progress?.doneCount;
          const rangeDay = isRangeItem && targetDate
            ? rangeDataRef.current?.days.find((d) => d.date === targetDate)
            : undefined;
          const latestItems = rangeDay
            ? assignUiIds(rangeDay.items || [], rangeDay.date)
            : assignUiIds(planRef.current?.items || []);
          const fresh = latestItems.find((x) => x.uiId === uiId) || item;

          let body: Record<string, unknown>;
          let res: PlanPayload;
          if (isProjectedCalItem(fresh)) {
            // # danger-approved: materialize projected CalDAV card into the daily note first (action=add), then apply the mutation to that note line
            const matRawLine = buildMaterializeRawLine(fresh);
            const addRes = await postJson<PlanPayload>("api/dsh-day-planner/action", {
              date: targetDate,
              action: "add",
              rawLine: matRawLine,
              ...(fresh.section && fresh.section !== "CalDAV" ? { section: fresh.section } : {}),
            });
            const wantKey = normalizeCalSummaryClient(fresh.displayText || fresh.text || fresh.rawLine);
            const addItems = assignUiIds(
              (addRes.items || []).filter((x) => x.source !== "caldav" && (x.line ?? 0) > 0),
              isRangeItem ? targetDate : undefined,
            );
            const mat =
              addItems.find(
                (x) =>
                  x.rawTime === fresh.rawTime &&
                  normalizeCalSummaryClient(x.displayText || x.rawLine) === wantKey,
              ) ||
              addItems.find(
                (x) => wantKey.length >= 4 && normalizeCalSummaryClient(x.displayText || x.rawLine).includes(wantKey),
              ) ||
              addItems.find((x) => normalizeCalSummaryClient(x.displayText || x.rawLine) === wantKey);
            if (!mat) {
              throw new Error("CalDAV 卡片落地日记失败：未找到新写入的待办行");
            }
            if (spec.type === "done" || (spec.type === "setMarker" && spec.marker === "x")) {
              const kw = extractDoneKeywordClient(mat.rawLine, mat.line);
              body = {
                action: "done",
                ...(kw ? { keyword: kw } : { line: mat.line }),
                rawLine: mat.rawLine,
                hasEmbed: mat.hasEmbed,
                ...(spec.type === "done" && spec.time ? { time: spec.time } : {}),
                ...(spec.type === "done" && spec.duration ? { duration: spec.duration } : {}),
                ...(spec.type === "done" && spec.loop ? { loop: spec.loop } : {}),
              };
            } else if (spec.type === "doing" || (spec.type === "setMarker" && spec.marker === "/")) {
              body = {
                action: "doing",
                rawBlock: mat.rawBlock,
                hasEmbed: mat.hasEmbed,
                setStartNow: spec.type === "doing" ? Boolean(spec.setStartNow) : false,
              };
            } else if (spec.type === "postpone") {
              // # danger-approved: avoid CLI postpone which does not match `[<]` lines; rewrite marker to `[>]` directly
              const reason = spec.reason ? `（${spec.reason}）` : "";
              let newLine = String(mat.rawLine || "").replace(/^(\s*-\s*\[)[^\]](\])/, "$1>$2");
              if (reason && !newLine.includes(reason)) {
                newLine = newLine.includes("<sup>")
                  ? newLine.replace(/(\s*<sup>)/, `${reason}$1`)
                  : `${newLine}${reason}`;
              }
              body = {
                action: "editLine",
                oldLine: mat.rawLine,
                rawBlock: mat.rawBlock,
                line: mat.line,
                newLine,
                hasEmbed: mat.hasEmbed,
              };
            } else {
              const marker =
                spec.type === "reopen" ? restoreMarkerForServer || " " : spec.type === "setMarker" ? spec.marker : " ";
              body = {
                action: "setMarker",
                line: mat.line,
                rawBlock: mat.rawBlock,
                hasEmbed: mat.hasEmbed,
                marker,
                ...(restoreTimeForServer ? { time: restoreTimeForServer } : {}),
              };
            }
            res = await postJson<PlanPayload>("api/dsh-day-planner/action", {
              date: targetDate,
              ...body,
            });
          } else {
            if (spec.type === "done" || (spec.type === "setMarker" && spec.marker === "x")) {
              // # danger-approved: prefer stable keyword matching over line numbers so stale multi-day range payloads never mis-hit
              const kw = extractDoneKeywordClient(fresh.rawLine, fresh.line);
              body = {
                action: "done",
                ...(kw ? { keyword: kw } : { line: fresh.line }),
                rawLine: fresh.rawLine,
                hasEmbed: fresh.hasEmbed,
                ...(spec.type === "done" && spec.time ? { time: spec.time } : {}),
                ...(spec.type === "done" && spec.duration ? { duration: spec.duration } : {}),
                ...(spec.type === "done" && spec.loop ? { loop: spec.loop } : {}),
              };
            } else if (spec.type === "reopen") {
              // # danger-approved: preserve restored marker ([<] / [!] / [>]) & original time on server when reverting DOING
              body = {
                action: "setMarker",
                line: fresh.line,
                rawBlock: fresh.rawBlock,
                hasEmbed: fresh.hasEmbed,
                marker: restoreMarkerForServer || " ",
                ...(restoreTimeForServer ? { time: restoreTimeForServer } : {}),
              };
            } else if (spec.type === "doing") {
              body = {
                action: "doing",
                rawBlock: fresh.rawBlock,
                hasEmbed: fresh.hasEmbed,
                setStartNow: Boolean(spec.setStartNow),
              };
            } else if (spec.type === "postpone") {
              if (fresh.status === "<" && fresh.rawLine) {
                // # danger-approved: CLI postpone ignores `[<]` lines; rewrite marker to `[>]` via editLine instead
                const reason = spec.reason ? `（${spec.reason}）` : "";
                let newLine = String(fresh.rawLine).replace(/^(\s*-\s*\[)[^\]](\])/, "$1>$2");
                if (reason && !newLine.includes(reason)) {
                  newLine = newLine.includes("<sup>")
                    ? newLine.replace(/(\s*<sup>)/, `${reason}$1`)
                    : `${newLine}${reason}`;
                }
                body = {
                  action: "editLine",
                  oldLine: fresh.rawLine,
                  rawBlock: fresh.rawBlock,
                  line: fresh.line,
                  newLine,
                  hasEmbed: fresh.hasEmbed,
                };
              } else {
                body = {
                  action: "postpone",
                  line: fresh.line,
                  rawLine: fresh.rawLine,
                  hasEmbed: fresh.hasEmbed,
                  ...(spec.reason ? { reason: spec.reason } : {}),
                };
              }
            } else {
              body = {
                action: "setMarker",
                line: fresh.line,
                rawBlock: fresh.rawBlock,
                hasEmbed: fresh.hasEmbed,
                marker: spec.marker,
              };
            }
            res = await postJson<PlanPayload>("api/dsh-day-planner/action", {
              date: targetDate,
              ...body,
            });
          }
          // # danger-approved: update active single-day plan if matching date and patch rangeData seamlessly
          if (!res.date || res.date === planRef.current?.date) {
            planRef.current = res;
            setPlan(res);
          }
          patchDayInRangeState(res);
          const nextDone = res.progress?.doneCount;
          const statChanged = prevDone !== undefined && nextDone !== undefined && prevDone !== nextDone;
          const resUiItems = assignUiIds(res.items || [], isRangeItem ? targetDate : undefined);
          const matched = resUiItems.find((x) => x.uiId === uiId) || resUiItems.find((x) => x.line === fresh.line);
          const tone: "sage" | "amber" = matched?.status === "/" || spec.type === "doing" ? "amber" : "sage";
          triggerTaskCommitPulse(matched?.uiId || uiId, tone, statChanged);
        })
        .catch((err) => {
          clearItemTimers(uiId);
          setExitingPins((prev) => {
            if (!prev[uiId]) return prev;
            const next = { ...prev };
            delete next[uiId];
            return next;
          });
          setJustDoneIds((prev) => {
            if (!prev[uiId]) return prev;
            const next = { ...prev };
            delete next[uiId];
            return next;
          });
          flashToast("err", String((err as Error)?.message || err));
          void loadPlan(targetDate, true, true);
        })
        .finally(() => {
          bumpSyncingUiId(uiId, -1);
          const left = Math.max(0, (pendingByUiIdRef.current.get(uiId) || 1) - 1);
          if (left === 0) {
            pendingByUiIdRef.current.delete(uiId);
            setOptimisticMap((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
          } else {
            pendingByUiIdRef.current.set(uiId, left);
          }
          inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
        });
    },
    [
      exitingPins,
      selectedDate,
      effectiveNowHhmm,
      effectiveNowMins,
      viewMode,
      hideDone,
      listFilter,
      listItems,
      visibleItems,
      matchesListFilter,
      clearItemTimers,
      flashToast,
      loadPlan,
      bumpSyncingUiId,
      triggerTaskCommitPulse,
    ],
  );

  // # danger-approved: FIFO queued line edit with 0ms optimistic update & silent minimal Plan D/E feedback
  const enqueueLineEdit = useCallback(
    (item: UiPlanItem, nextLineRaw: string) => {
      // # danger-approved: route inline line edits by item.date for multi-day List & skip read-only CalDAV projections
      if (exitingPins[item.uiId] || item.source === "caldav" || item.line <= 0) return;
      const newLine = nextLineRaw.replace(/\r?\n/g, " ").trim();
      if (!newLine.startsWith("- [")) {
        flashToast("err", t("edit.invalidLine"));
        return;
      }
      if (newLine === item.rawLine) {
        return;
      }

      const targetDate = item.date || planRef.current?.date || selectedDate || undefined;
      const isRangeItem = Boolean(selectedRangeRef.current && item.date && viewMode === "list");
      const uiId = item.uiId;
      const oldDraft = parseLineToDraft(item.rawLine);
      const nextDraft = parseLineToDraft(newLine);
      const targetStatus = nextDraft.ok ? nextDraft.status : item.status;
      const targetWord = statusWordForMarker(targetStatus);
      const targetTime = nextDraft.ok ? nextDraft.time : item.rawTime;
      const targetStartMins = nextDraft.ok ? hhmmToMinsClient(nextDraft.time, item.startMins) : item.startMins;
      const supFmt = nextDraft.ok ? formatSupTagValue(nextDraft.sup) : item.supLabel;
      const targetSupMins = nextDraft.ok ? parseDurationMinsClient(supFmt) : item.supMins;
      const isDoneTransition =
        item.status !== "x" && item.status !== "-" && (targetStatus === "x" || targetStatus === "X");
      const kind: "done" | "reopen" | "move" = isDoneTransition
        ? "done"
        : (item.status === "x" || item.status === "-") && targetStatus !== "x" && targetStatus !== "-"
          ? "reopen"
          : "move";

      // # danger-approved: Plan B keep inline DOING toggle in place without collapse/teleport
      const isInlineStartingDoing = targetStatus === "/" && item.status !== "/";
      const isInlineStoppingDoing = item.status === "/" && targetStatus !== "/" && targetStatus !== "x" && targetStatus !== "-";
      if (isInlineStartingDoing && !doingAnchorMapRef.current[uiId]) {
        setDoingAnchorMap((prev) => ({
          ...prev,
          [uiId]: {
            tier: listTierOf(item.status, item),
            startMins: item.startMins,
            line: item.line,
            prevMarker: item.status,
            prevTime: item.rawTime,
          },
        }));
      } else if ((targetStatus === "x" || targetStatus === "-") && doingAnchorMapRef.current[uiId]) {
        setDoingAnchorMap((prev) => {
          if (!prev[uiId]) return prev;
          const next = { ...prev };
          delete next[uiId];
          return next;
        });
      }

      let willCollapse = false;
      if (viewMode === "timeline") {
        willCollapse = Boolean(hideDone && (targetStatus === "x" || targetStatus === "-"));
      } else if (!isInlineStartingDoing && !isInlineStoppingDoing) {
        const wasVisible = !hideDone || (item.status !== "x" && item.status !== "-");
        const willBeVisible =
          (!hideDone || (targetStatus !== "x" && targetStatus !== "-")) && matchesListFilter(targetStatus, listFilter);
        if (wasVisible && !willBeVisible) {
          willCollapse = true;
        } else if (wasVisible && willBeVisible && listFilter === "all") {
          const curIdx = listItems.findIndex((x) => x.uiId === uiId);
          const nextSorted = visibleItems
            .filter(
              (x) =>
                !x.isEnd &&
                (!hideDone ||
                  (x.uiId === uiId
                    ? targetStatus !== "x" && targetStatus !== "-"
                    : x.status !== "x" && x.status !== "-")),
            )
            .slice()
            .sort((a, b) => {
              const sa = a.uiId === uiId ? targetStatus : a.status;
              const sb = b.uiId === uiId ? targetStatus : b.status;
              const ma = a.uiId === uiId ? targetStartMins : a.startMins;
              const mb = b.uiId === uiId ? targetStartMins : b.startMins;
              return listTierOf(sa, a) - listTierOf(sb, b) || ma - mb || a.line - b.line;
            });
          const nxtIdx = nextSorted.findIndex((x) => x.uiId === uiId);
          if (curIdx >= 0 && nxtIdx >= 0 && nxtIdx !== curIdx) {
            willCollapse = true;
          }
        }
      }

      setActiveTask(null);
      setSubMode("menu");

      const patch: OptimisticPatch = {
        status: targetStatus,
        statusWord: targetWord,
        rawTime: targetTime,
        startMins: targetStartMins,
        supMins: targetSupMins,
        supLabel: supFmt,
        rawLine: newLine,
        displayText: nextDraft.ok ? `${targetWord ? `${targetWord} ` : ""}${nextDraft.body}`.trim() : newLine,
        displayHtml: nextDraft.ok ? buildOptimisticDisplayHtml(item, oldDraft, nextDraft) : escapeHtmlClient(newLine),
      };
      setOptimisticMap((prev) => ({ ...prev, [uiId]: patch }));

      clearItemTimers(uiId);
      const timers: number[] = [];
      // # danger-approved: trigger soundcn completion chime when inline editing marks task [x] & tactile pop-out when starting DOING in List
      if (isDoneTransition) {
        if (doneSoundRef.current && targetStatus === "x" && item.status !== "x") {
          playDoneChime(doneSoundIdRef.current);
        }
        setJustDoneIds((prev) => ({ ...prev, [uiId]: (prev[uiId] || 0) + 1 }));
      }
      if (isInlineStartingDoing && viewMode === "list") {
        setJustDoingIds((prev) => ({ ...prev, [uiId]: (prev[uiId] || 0) + 1 }));
        timers.push(
          window.setTimeout(() => {
            setJustDoingIds((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
          }, 480),
        );
      }
      if (willCollapse) {
        setExitingPins((prev) => ({
          ...prev,
          [uiId]: {
            frozenTier: listTierOf(item.status, item),
            frozenStartMins: item.startMins,
            frozenLine: item.line,
            phase: "celebrating",
            kind,
          },
        }));
        const collapseDelay = isDoneTransition ? 160 : 85;
        const finishDelay = isDoneTransition ? 465 : 390;
        timers.push(
          window.setTimeout(() => {
            setExitingPins((prev) => {
              const cur = prev[uiId];
              return cur ? { ...prev, [uiId]: { ...cur, phase: "collapsing" } } : prev;
            });
          }, collapseDelay),
        );
        timers.push(
          window.setTimeout(() => {
            setExitingPins((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
            // # danger-approved: animate moved item re-entry after collapse
            setJustDoneIds((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
            setJustEnteredIds((prev) => ({ ...prev, [uiId]: true }));
            const tEnter = window.setTimeout(() => {
              setJustEnteredIds((prev) => {
                if (!prev[uiId]) return prev;
                const next = { ...prev };
                delete next[uiId];
                return next;
              });
            }, 260);
            animTimersRef.current.set(uiId, [tEnter]);
          }, finishDelay),
        );
      } else if (isDoneTransition) {
        timers.push(
          window.setTimeout(() => {
            setJustDoneIds((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
          }, 500),
        );
      }
      animTimersRef.current.set(uiId, timers);

      // # danger-approved: Plan D sync indicator & Plan E spine/bead commit pulse for line edits
      pendingByUiIdRef.current.set(uiId, (pendingByUiIdRef.current.get(uiId) || 0) + 1);
      inFlightCountRef.current += 1;
      bumpSyncingUiId(uiId, 1);

      mutationQueueRef.current = mutationQueueRef.current
        .then(async () => {
          const prevDone = planRef.current?.progress?.doneCount;
          const rangeDay = isRangeItem && targetDate
            ? rangeDataRef.current?.days.find((d) => d.date === targetDate)
            : undefined;
          const latestItems = rangeDay
            ? assignUiIds(rangeDay.items || [], rangeDay.date)
            : assignUiIds(planRef.current?.items || []);
          const fresh = latestItems.find((x) => x.uiId === uiId) || item;
          const res = await postJson<PlanPayload>("api/dsh-day-planner/action", {
            date: targetDate,
            action: "editLine",
            line: fresh.line,
            oldLine: fresh.rawLine,
            rawBlock: fresh.rawBlock,
            hasEmbed: fresh.hasEmbed,
            newLine,
          });
          // # danger-approved: patch both active plan (if matching date) and rangeData on inline/sheet edits
          if (!res.date || res.date === planRef.current?.date) {
            planRef.current = res;
            setPlan(res);
          }
          patchDayInRangeState(res);
          const nextDone = res.progress?.doneCount;
          const statChanged = prevDone !== undefined && nextDone !== undefined && prevDone !== nextDone;
          const resUiItems = assignUiIds(res.items || [], isRangeItem ? targetDate : undefined);
          const matched =
            resUiItems.find((x) => x.uiId === uiId) ||
            resUiItems.find((x) => x.rawLine === newLine) ||
            resUiItems.find((x) => x.line === fresh.line);
          const tone: "sage" | "amber" = matched?.status === "/" || targetStatus === "/" ? "amber" : "sage";
          triggerTaskCommitPulse(matched?.uiId || uiId, tone, statChanged);
        })
        .catch((err) => {
          clearItemTimers(uiId);
          setExitingPins((prev) => {
            if (!prev[uiId]) return prev;
            const next = { ...prev };
            delete next[uiId];
            return next;
          });
          setJustDoneIds((prev) => {
            if (!prev[uiId]) return prev;
            const next = { ...prev };
            delete next[uiId];
            return next;
          });
          flashToast("err", String((err as Error)?.message || err));
          void loadPlan(targetDate, true, true);
        })
        .finally(() => {
          bumpSyncingUiId(uiId, -1);
          const left = Math.max(0, (pendingByUiIdRef.current.get(uiId) || 1) - 1);
          if (left === 0) {
            pendingByUiIdRef.current.delete(uiId);
            setOptimisticMap((prev) => {
              if (!prev[uiId]) return prev;
              const next = { ...prev };
              delete next[uiId];
              return next;
            });
          } else {
            pendingByUiIdRef.current.set(uiId, left);
          }
          inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
        });
    },
    [
      exitingPins,
      selectedDate,
      viewMode,
      hideDone,
      listFilter,
      listItems,
      visibleItems,
      matchesListFilter,
      clearItemTimers,
      flashToast,
      loadPlan,
      bumpSyncingUiId,
      triggerTaskCommitPulse,
      t,
    ],
  );

  // # danger-approved: preserve 100% original rich #008183 -> #4d194d Axis TODO gradient across all Dark Mode tones
  const colorRamp = useMemo(() => {
    const scheme = dark ? COLOR_SCHEME.dark : COLOR_SCHEME.light;
    const count = Math.max(visibleItems.length, 2);
    return {
      scheme,
      colors: chroma.scale([scheme.begin, scheme.end]).mode("lch").colors(count, "hex"),
      hoverColors: chroma.scale([scheme.hoverBegin, scheme.hoverEnd]).mode("lch").colors(count, "hex"),
    };
  }, [dark, visibleItems.length]);

  // # danger-approved: remove duplicate effectiveNowVars & prevent autoScroll scroll-hijack
  const timelineLayout = useMemo(() => {
    const rows: Array<{ item: UiPlanItem; height: number; isShort: boolean }> = [];
    const firstMins = visibleItems[0]?.startMins ?? 0;
    let activeIdx = -1;
    let activeFrac = 0;

    for (let i = 0; i < visibleItems.length; i++) {
      const item = visibleItems[i];
      const rawH = Math.round(item.durationMins * zoom);
      // # danger-approved: keep 23:59 END as a compact 34px terminator instead of inflated trailing empty space
      const h = item.isEnd ? 34 : Math.min(130, Math.max(32, rawH));
      const isShort = item.isEnd || item.durationMins < 75 / zoom;
      const nxt = visibleItems[i + 1];

      if (activeIdx === -1 && plan?.isToday) {
        if (effectiveNowMins <= item.startMins) {
          activeIdx = i;
          activeFrac = 0;
        } else if (!nxt || effectiveNowMins < nxt.startMins) {
          activeIdx = i;
          const span = Math.max(1, nxt ? nxt.startMins - item.startMins : item.durationMins);
          activeFrac = Math.min(1, Math.max(0, (effectiveNowMins - item.startMins) / span));
        }
      }

      rows.push({ item, height: h, isShort });
    }
    const meterTop = visibleItems.length > 0 ? -(firstMins % 60) * zoom - 1 : 0;
    return { rows, activeIdx, activeFrac, meterTop };
  }, [visibleItems, zoom, effectiveNowMins, plan?.isToday]);

  // # danger-approved: compute domNowTop using non-drawer base card height & direct DOM update during ResizeObserver so CSS accordion runs at 60fps with zero React re-renders
  const recomputeDomNowTop = useCallback(
    (syncReactState = true) => {
      if (!plan?.isToday) return;
      const { activeIdx, activeFrac, rows, meterTop } = timelineLayout;
      if (rows.length === 0) {
        domNowTopRef.current = 0;
        if (domNowSyncTimerRef.current !== null) {
          window.clearTimeout(domNowSyncTimerRef.current);
          domNowSyncTimerRef.current = null;
        }
        setDomNowTop(0);
        return;
      }
      const idx = activeIdx >= 0 ? activeIdx : rows.length - 1;
      const el = itemRefs.current[idx];
      const wrap = eventsRef.current;
      if (el && wrap) {
        const relTop = Math.round(el.getBoundingClientRect().top - wrap.getBoundingClientRect().top);
        const drawerEl = el.querySelector(".dp-sub-drawer") as HTMLElement | null;
        const drawerH = drawerEl ? drawerEl.offsetHeight : 0;
        const baseRowH = Math.max(rows[idx]?.height ?? 32, el.offsetHeight - drawerH);
        const exact = Math.max(0, relTop + Math.round(baseRowH * (activeIdx >= 0 ? activeFrac : 1)));
        const prev = domNowTopRef.current;
        domNowTopRef.current = exact;
        if (nowLineRef.current) {
          nowLineRef.current.style.top = `${exact}px`;
        }
        if (asideFilledRef.current) {
          asideFilledRef.current.style.height = `${Math.max(0, exact - meterTop)}px`;
        }
        if (syncReactState || (prev === 0 && exact > 0)) {
          if (domNowSyncTimerRef.current !== null) {
            window.clearTimeout(domNowSyncTimerRef.current);
            domNowSyncTimerRef.current = null;
          }
          domNowResizeOnlyRef.current = false;
          setDomNowTop(exact);
        } else if (exact !== prev) {
          if (domNowSyncTimerRef.current !== null) {
            window.clearTimeout(domNowSyncTimerRef.current);
          }
          domNowSyncTimerRef.current = window.setTimeout(() => {
            domNowSyncTimerRef.current = null;
            domNowResizeOnlyRef.current = true;
            setDomNowTop(domNowTopRef.current);
          }, 220);
        }
      }
    },
    [plan?.isToday, timelineLayout],
  );

  // # danger-approved: recompute domNowTop on wrap resize (direct DOM only, zero re-render jank), viewport resize, visibility restore, & webfont load
  useLayoutEffect(() => {
    recomputeDomNowTop(true);
    const wrap = eventsRef.current;
    const scroller = timelineScrollRef.current;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => recomputeDomNowTop(false)) : null;
    if (ro && wrap) ro.observe(wrap);
    if (ro && scroller) ro.observe(scroller);
    let cancelled = false;
    const fonts = typeof document !== "undefined" ? (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts : undefined;
    if (fonts?.ready) {
      void fonts.ready.then(() => {
        if (!cancelled) recomputeDomNowTop(true);
      });
    }
    return () => {
      cancelled = true;
      ro?.disconnect();
    };
  }, [recomputeDomNowTop, plan?.exists, tab.visible, viewMode]);

  // # danger-approved: re-sync inert when stage mounts for either single-day plan or rangeData
  useEffect(() => {
    const tlEl = timelineScrollRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    const lsEl = listScrollRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (tlEl) tlEl.inert = viewMode !== "timeline";
    if (lsEl) lsEl.inert = viewMode !== "list";
  }, [viewMode, Boolean(plan || rangeData)]);

  // # danger-approved: adaptive Track time engine (viewport-aware target, user-scroll yield, 45s idle recenter, visibility & date re-anchor)
  const computeTrackTargetTop = useCallback((nowTop: number, container: HTMLElement | null): number | null => {
    if (!container || container.clientHeight < 40 || nowTop <= 0) return null;
    const offset = Math.min(220, Math.max(96, Math.round(container.clientHeight * 0.32)));
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    return Math.min(maxScroll, Math.max(0, Math.round(nowTop - offset)));
  }, []);

  const clearIdleRecenterTimer = useCallback(() => {
    if (idleRecenterTimerRef.current !== null) {
      window.clearTimeout(idleRecenterTimerRef.current);
      idleRecenterTimerRef.current = null;
    }
  }, []);

  // # danger-approved: pause Track-time auto-scroll while editing a sub-todo in-place too
  const isOverlayOrEditBusyRef = useRef<boolean>(false);
  isOverlayOrEditBusyRef.current = Boolean(
    expandedUiId !== null || editingSubKey !== null || swipedUiId !== null || showAdd || showTools || showCal || activeTask !== null || preview !== null,
  );

  const scrollTimelineToNow = useCallback(
    (behavior: ScrollBehavior = "smooth", force = false): boolean => {
      // # danger-approved: when Hide Done is on, never auto/manual-jump timeline scroll to Now
      if (hideDone || hideDoneRef.current) return false;
      if (viewMode !== "timeline" || !tab.visible || !planRef.current?.isToday) return false;
      const el = timelineScrollRef.current;
      const nowTop = domNowTopRef.current;
      const target = computeTrackTargetTop(nowTop, el);
      if (!el || target === null) return false;
      if (!force && isOverlayOrEditBusyRef.current) return false;

      if (!force && Math.abs(el.scrollTop - target) < 10) {
        trackPausedByUserRef.current = false;
        clearIdleRecenterTimer();
        setOffNowDir(null);
        hasInitialTrackedRef.current = true;
        return true;
      }

      clearIdleRecenterTimer();
      trackPausedByUserRef.current = false;
      setOffNowDir(null);
      hasInitialTrackedRef.current = true;
      programmaticScrollUntilRef.current = Date.now() + (behavior === "auto" ? 220 : 1000);
      el.scrollTo({ top: target, behavior });
      return true;
    },
    [viewMode, tab.visible, hideDone, computeTrackTargetTop, clearIdleRecenterTimer],
  );

  // # danger-approved: stable refs so clock ticks / 10s polls never re-trigger context-transition re-anchor
  const recomputeDomNowTopRef = useRef(recomputeDomNowTop);
  recomputeDomNowTopRef.current = recomputeDomNowTop;
  const scrollTimelineToNowRef = useRef(scrollTimelineToNow);
  scrollTimelineToNowRef.current = scrollTimelineToNow;

  // # danger-approved: honor user-configurable Track time recenter delay (0 = manual only, no auto pull-back)
  const scheduleIdleRecenter = useCallback(() => {
    clearIdleRecenterTimer();
    // # danger-approved: disable idle recenter-to-now while Hide Done is enabled
    if (hideDone || hideDoneRef.current) return;
    const delaySec = trackDelaySecRef.current;
    if (!autoScrollRef.current || delaySec <= 0) return;
    idleRecenterTimerRef.current = window.setTimeout(() => {
      idleRecenterTimerRef.current = null;
      if (hideDoneRef.current || !autoScrollRef.current || !trackPausedByUserRef.current || trackDelaySecRef.current <= 0) return;
      if (isOverlayOrEditBusyRef.current) {
        scheduleIdleRecenter();
        return;
      }
      scrollTimelineToNowRef.current("smooth", false);
    }, delaySec * 1000);
  }, [hideDone, clearIdleRecenterTimer]);

  // # danger-approved: hydrate durable server prefs on mount & sync across tabs via storage events
  useEffect(() => {
    let cancelled = false;
    void fetchServerPrefs().then((srv) => {
      if (cancelled || !srv) return;
      isHydratingPrefsRef.current = true;
      try {
        const dirty = dirtyPrefsRef.current;
        if (typeof srv.autoScroll === "boolean" && !dirty.has("autoScroll")) {
          setAutoScroll(srv.autoScroll);
          autoScrollRef.current = srv.autoScroll;
          writeLocal(AUTO_SCROLL_KEY, srv.autoScroll ? "1" : "0");
        }
        if (typeof srv.trackCustomSec === "number" && srv.trackCustomSec >= 5 && srv.trackCustomSec <= 3600 && !dirty.has("trackCustomSec")) {
          writeLocal(TRACK_CUSTOM_KEY, String(srv.trackCustomSec));
        }
        if (typeof srv.trackDelaySec === "number" && srv.trackDelaySec >= 0 && srv.trackDelaySec <= 3600 && !dirty.has("trackDelaySec")) {
          const sec = Math.round(srv.trackDelaySec);
          setTrackDelaySec(sec);
          trackDelaySecRef.current = sec;
          writeLocal(TRACK_DELAY_KEY, String(sec));
          const isCustom = sec > 0 && !TRACK_DELAY_PRESETS.includes(sec);
          setTrackCustomOpen(isCustom);
          const base = isCustom
            ? sec
            : (typeof srv.trackCustomSec === "number" && srv.trackCustomSec >= 5 ? srv.trackCustomSec : 120);
          setCustomDelayMins(String(Math.floor(base / 60)));
          setCustomDelaySecs(String(base % 60));
          if (autoScrollRef.current && trackPausedByUserRef.current) {
            if (sec > 0) scheduleIdleRecenter();
            else clearIdleRecenterTimer();
          }
        }
        if ((srv.viewMode === "timeline" || srv.viewMode === "list") && !dirty.has("viewMode")) {
          setViewMode(srv.viewMode);
          writeLocal(VIEW_KEY, srv.viewMode);
        }
        if (typeof srv.zoom === "number" && srv.zoom >= 1 && srv.zoom <= 5 && !dirty.has("zoom")) {
          setZoom(Math.round(srv.zoom));
          writeLocal(ZOOM_KEY, String(Math.round(srv.zoom)));
        }
        if (typeof srv.hideDone === "boolean" && !dirty.has("hideDone")) {
          setHideDone(srv.hideDone);
          writeLocal(HIDE_DONE_KEY, srv.hideDone ? "1" : "0");
        }
        if (typeof srv.dblClickEdit === "boolean" && !dirty.has("dblClickEdit")) {
          setDblClickEdit(srv.dblClickEdit);
          writeLocal(DBLCLICK_EDIT_KEY, srv.dblClickEdit ? "1" : "0");
        }
        if ((srv.defaultEditMode === "form" || srv.defaultEditMode === "raw") && !dirty.has("defaultEditMode")) {
          setDefaultEditMode(srv.defaultEditMode);
          writeLocal(DEFAULT_EDIT_MODE_KEY, srv.defaultEditMode);
        }
        // # danger-approved: hydrate Theme accent & independent 3-way Light/Dark Axis DOING styles (aura | dusk | copper) from server prefs
        if ((srv.darkTheme === "blue" || srv.darkTheme === "violet" || srv.darkTheme === "teal") && !dirty.has("darkTheme")) {
          setDarkTheme(srv.darkTheme);
          writeLocal(DARK_THEME_KEY, srv.darkTheme);
        }
        if ((srv.axisDoingLight === "aura" || srv.axisDoingLight === "dusk" || srv.axisDoingLight === "copper") && !dirty.has("axisDoingLight")) {
          setAxisDoingLight(srv.axisDoingLight);
          writeLocal(AXIS_DOING_LIGHT_KEY, srv.axisDoingLight);
        }
        if ((srv.axisDoingDark === "aura" || srv.axisDoingDark === "dusk" || srv.axisDoingDark === "copper") && !dirty.has("axisDoingDark")) {
          setAxisDoingDark(srv.axisDoingDark);
          writeLocal(AXIS_DOING_DARK_KEY, srv.axisDoingDark);
        }
        // # danger-approved: hydrate Light Mode Axis DONE/TODO tone preference (graphite | steel | smoked | classic) from server prefs
        if ((srv.axisLightTone === "graphite" || srv.axisLightTone === "steel" || srv.axisLightTone === "smoked" || srv.axisLightTone === "classic") && !dirty.has("axisLightTone")) {
          setAxisLightTone(srv.axisLightTone);
          writeLocal(AXIS_LIGHT_TONE_KEY, srv.axisLightTone);
        }
        // # danger-approved: hydrate Dark Mode Axis DONE/TODO tone preference (slate | obsidian | classic) from server prefs
        if ((srv.axisDarkTone === "slate" || srv.axisDarkTone === "obsidian" || srv.axisDarkTone === "classic") && !dirty.has("axisDarkTone")) {
          setAxisDarkTone(srv.axisDarkTone);
          writeLocal(AXIS_DARK_TONE_KEY, srv.axisDarkTone);
        }
        // # danger-approved: hydrate 3-way Dark List style preference (aura | dusk | accent) from server prefs
        if ((srv.listDarkStyle === "aura" || srv.listDarkStyle === "dusk" || srv.listDarkStyle === "accent") && !dirty.has("listDarkStyle")) {
          setListDarkStyle(srv.listDarkStyle);
          writeLocal(LIST_DARK_STYLE_KEY, srv.listDarkStyle);
        }
        if (typeof srv.globalFont === "boolean" && !dirty.has("globalFont")) {
          setGlobalFont(srv.globalFont);
          writeLocal(GLOBAL_FONT_KEY, srv.globalFont ? "1" : "0");
          applyGlobalFont(srv.globalFont);
        }
        if (typeof srv.doneSound === "boolean" && !dirty.has("doneSound")) {
          setDoneSound(srv.doneSound);
          doneSoundRef.current = srv.doneSound;
          writeLocal(DONE_SOUND_KEY, srv.doneSound ? "1" : "0");
        }
        if (srv.doneSoundId && SOUNDCN_PRESETS.some((p) => p.id === srv.doneSoundId) && !dirty.has("doneSoundId")) {
          setDoneSoundId(srv.doneSoundId);
          doneSoundIdRef.current = srv.doneSoundId;
          writeLocal(DONE_SOUND_ID_KEY, srv.doneSoundId);
        }
        if (typeof srv.listCalOpen === "boolean" && !dirty.has("listCalOpen")) {
          setListCalOpen(srv.listCalOpen);
          writeLocal(LIST_CAL_OPEN_KEY, srv.listCalOpen ? "1" : "0");
        }
        if (typeof srv.hideRecurring === "boolean" && !dirty.has("hideRecurring")) {
          setHideRecurring(srv.hideRecurring);
          writeLocal(HIDE_RECURRING_KEY, srv.hideRecurring ? "1" : "0");
        }
      } finally {
        window.setTimeout(() => {
          isHydratingPrefsRef.current = false;
        }, 50);
      }
    });

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === TRACK_DELAY_KEY && ev.newValue !== null) {
        const parsed = Number.parseInt(ev.newValue, 10);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 3600) {
          setTrackDelaySec(parsed);
          trackDelaySecRef.current = parsed;
          const isCustom = parsed > 0 && !TRACK_DELAY_PRESETS.includes(parsed);
          setTrackCustomOpen(isCustom);
          if (isCustom) {
            setCustomDelayMins(String(Math.floor(parsed / 60)));
            setCustomDelaySecs(String(parsed % 60));
          }
          if (autoScrollRef.current && trackPausedByUserRef.current) {
            if (parsed > 0) scheduleIdleRecenter();
            else clearIdleRecenterTimer();
          }
        }
      } else if (ev.key === AUTO_SCROLL_KEY && ev.newValue !== null) {
        const enabled = ev.newValue === "1";
        setAutoScroll(enabled);
        autoScrollRef.current = enabled;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", onStorage);
    };
  }, [scheduleIdleRecenter, clearIdleRecenterTimer]);

  // Listen to manual scroll & active interaction on Axis timeline: yield immediately to user, resume only when scrolled back near NOW or after full configured idle delay
  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el || viewMode !== "timeline" || !plan?.exists || !plan?.isToday) {
      setOffNowDir(null);
      return;
    }
    // # danger-approved: when Hide Done is on, hide the off-now indicator and never trigger idle recenter
    if (hideDone) {
      setOffNowDir(null);
      clearIdleRecenterTimer();
      return;
    }
    const onScroll = () => {
      const target = computeTrackTargetTop(domNowTopRef.current, el);
      if (target === null) {
        setOffNowDir(null);
        return;
      }
      const delta = target - el.scrollTop;
      if (Date.now() < programmaticScrollUntilRef.current) {
        if (Math.abs(delta) <= 44) setOffNowDir(null);
        return;
      }
      if (Math.abs(delta) > 36) {
        trackPausedByUserRef.current = true;
        setOffNowDir(delta < 0 ? "up" : "down");
        scheduleIdleRecenter();
      } else if (Math.abs(delta) <= 24) {
        trackPausedByUserRef.current = false;
        clearIdleRecenterTimer();
        setOffNowDir(null);
      }
    };
    const onUserTouch = () => {
      if (trackPausedByUserRef.current && autoScrollRef.current) {
        scheduleIdleRecenter();
      }
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onUserTouch, { passive: true });
    el.addEventListener("touchstart", onUserTouch, { passive: true });
    el.addEventListener("pointerdown", onUserTouch, { passive: true });
    el.addEventListener("keydown", onUserTouch, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onUserTouch);
      el.removeEventListener("touchstart", onUserTouch);
      el.removeEventListener("pointerdown", onUserTouch);
      el.removeEventListener("keydown", onUserTouch);
    };
    // # danger-approved: include hideDone in deps so toggling Hide Done unmounts listeners cleanly
  }, [viewMode, plan?.exists, plan?.isToday, hideDone, computeTrackTargetTop, scheduleIdleRecenter, clearIdleRecenterTimer]);

  // # danger-approved: ONLY true user context transitions re-anchor (never clock ticks / 10s polls via recomputeDomNowTop!)
  useEffect(() => {
    if (viewMode !== "timeline" || !tab.visible || !plan?.isToday || hideDone) {
      if (!plan?.isToday || hideDone) setOffNowDir(null);
      return;
    }
    if (!autoScroll) return;
    if (isHydratingPrefsRef.current && trackPausedByUserRef.current) return;
    trackPausedByUserRef.current = false;
    clearIdleRecenterTimer();
    const raf = window.requestAnimationFrame(() => {
      recomputeDomNowTopRef.current();
      window.requestAnimationFrame(() => {
        if (autoScrollRef.current && !trackPausedByUserRef.current) {
          scrollTimelineToNowRef.current(hasInitialTrackedRef.current ? "smooth" : "auto", false);
        }
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [viewMode, plan?.isToday, plan?.date, autoScroll, zoom, hideDone, clearIdleRecenterTimer]);

  // # danger-approved: returning tab to visible respects paused reading position & restarts full idle countdown
  useEffect(() => {
    if (!tab.visible || viewMode !== "timeline" || !plan?.isToday || !autoScroll || hideDone) return;
    if (trackPausedByUserRef.current && hasInitialTrackedRef.current) {
      scheduleIdleRecenter();
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      recomputeDomNowTopRef.current();
      window.requestAnimationFrame(() => {
        if (autoScrollRef.current && !trackPausedByUserRef.current) {
          scrollTimelineToNowRef.current(hasInitialTrackedRef.current ? "smooth" : "auto", false);
        }
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [tab.visible, viewMode, plan?.isToday, autoScroll, scheduleIdleRecenter]);

  // # danger-approved: live Track-time scroll skips ResizeObserver-only layout drift & active sub-todo drawer toggles so cards never yank under cursor
  useEffect(() => {
    const liveNowTop = domNowTopRef.current || domNowTop;
    if (viewMode !== "timeline" || !tab.visible || !plan?.isToday || liveNowTop <= 0) return;
    const el = timelineScrollRef.current;
    const target = computeTrackTargetTop(liveNowTop, el);
    if (!el || target === null) return;

    if (hideDone) {
      // # danger-approved: do not auto-scroll and keep floating jump-to-now hidden under Hide Done
      setOffNowDir(null);
      return;
    }

    const fromResizeOnly = domNowResizeOnlyRef.current;
    domNowResizeOnlyRef.current = false;
    const inSubtodoCooldown = Date.now() < subtodoToggleUntilRef.current;

    if (
      autoScroll &&
      !trackPausedByUserRef.current &&
      !isOverlayOrEditBusyRef.current &&
      !inSubtodoCooldown &&
      (!fromResizeOnly || !hasInitialTrackedRef.current)
    ) {
      const behavior: ScrollBehavior = hasInitialTrackedRef.current ? "smooth" : "auto";
      scrollTimelineToNowRef.current(behavior, false);
    } else {
      const delta = target - el.scrollTop;
      setOffNowDir(Math.abs(delta) > 36 ? (delta < 0 ? "up" : "down") : null);
    }
    // # danger-approved: include hideDone in deps so live track guard updates immediately
  }, [domNowTop, effectiveNowMins, viewMode, tab.visible, plan?.isToday, autoScroll, hideDone, showTools, expandedUiId, computeTrackTargetTop]);

  const switchViewMode = useCallback(
    (next: "timeline" | "list") => {
      if (next === viewMode) return;
      setShowTools(false);
      setShowAdd(false);
      setActiveTask(null);
      // # danger-approved: clear active in-place edit on view switch
      editingItemRef.current = null;
      setInlineStatusOpen(false);
      setExpandedUiId(null);
      // # danger-approved: persist viewMode to server prefs
      setViewMode(next);
      writeLocal(VIEW_KEY, next);
      persistPrefs({ viewMode: next });
    },
    [viewMode, persistPrefs],
  );

  useEffect(() => {
    if (!flashKey) return;
    const match = (plan?.items || []).find((it) => !it.isEnd && (it.displayText.includes(flashKey) || it.rawLine.includes(flashKey)));
    if (!match) return;
    if (viewMode === "list") {
      const el = listCardRefs.current.get(String(match.line));
      if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } else {
      const idx = visibleItems.findIndex((x) => x.line === match.line);
      const el = idx >= 0 ? itemRefs.current[idx] : null;
      if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [flashKey, plan?.items, viewMode, visibleItems]);

  // # danger-approved: true in-place edit lifecycle (Frame-0 CSS autogrow, exact click-coordinate caret, click-outside auto-commit, & Esc cancel)
  const computeSmartRawSelection = useCallback((raw: string, hint: "body" | "time" | "sup" | "status"): [number, number] => {
    if (hint === "status") {
      const m = RAW_STATUS_RE.exec(raw);
      if (m) {
        const wordEnd = (m[1] + m[2] + m[3] + (m[4] || "") + m[5]).length;
        return [wordEnd, wordEnd];
      }
      const fb = /^\s*-\s*\[.\]\s*(?:\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*)?/.exec(raw);
      if (fb) {
        const pos = fb[0].length;
        return [pos, pos];
      }
    }
    if (hint === "time") {
      const tm = /(\d{1,2}:\d{2})/.exec(raw);
      if (tm && tm.index !== undefined) return [tm.index, tm.index + tm[1].length];
    }
    if (hint === "sup") {
      const sm = /<sup>([\s\S]*?)<\/sup>/i.exec(raw);
      if (sm && sm.index !== undefined) {
        const start = sm.index + 5;
        return [start, start + sm[1].length];
      }
    }
    let endPos = raw.length;
    const ancM = /\s+\^[A-Za-z0-9_-]+\s*$/.exec(raw);
    if (ancM) endPos = Math.min(endPos, ancM.index);
    const supM = /\s*<sup>[\s\S]*?<\/sup>\s*$/i.exec(raw.slice(0, endPos));
    if (supM) endPos = Math.min(endPos, supM.index);
    return [endPos, endPos];
  }, []);

  const closeInlineEdit = useCallback((_immediate = true) => {
    editingItemRef.current = null;
    setInlineStatusOpen(false);
    setExpandedUiId(null);
  }, []);

  const openInlineEdit = useCallback(
    (item: UiPlanItem, cardEl?: HTMLElement | null, clickedTarget?: Element | null, clickPt?: { x: number; y: number } | null) => {
      // # danger-approved: disable inline editing for END sentinel and read-only CalDAV projections
      if (item.isEnd || item.source === "caldav" || item.line <= 0) return;
      let focusHint: "body" | "time" | "sup" | "status" = "body";
      if (clickedTarget?.closest?.(".dp-status-word, .dp-doing-badge")) {
        focusHint = "status";
      } else if (clickedTarget?.closest?.(".dp-ei-title, .dp-ei-endtime, .dp-list-time-meta")) {
        focusHint = "time";
      } else if (clickedTarget?.closest?.("sup, .dp-list-dur-meta")) {
        focusHint = "sup";
      }
      const parsed = parseLineToDraft(item.rawLine);
      const useRaw = defaultEditMode === "raw" || !parsed.ok;

      // # danger-approved: capture exact clicked character offset inside rendered title BEFORE replacing DOM with in-place editor
      let clickedBodyCaret: number | null = null;
      if (focusHint === "body" && cardEl && clickPt) {
        const textEl = cardEl.querySelector(viewMode === "timeline" ? ".dp-ei-copy" : ".dp-list-title");
        const renderedOff = getClickedCharOffsetInElement(textEl, clickPt.x, clickPt.y, "sup, sub, .dp-status-word");
        if (renderedOff !== null && textEl) {
          const renderedStr = textEl.textContent || "";
          if (useRaw) {
            const raw = item.rawLine;
            let bodyStart = 0;
            const rm = RAW_STATUS_RE.exec(raw);
            if (rm) {
              bodyStart = (rm[1] + rm[2] + rm[3] + (rm[4] || "") + rm[5]).length;
              if (raw[bodyStart] === " ") bodyStart += 1;
            } else {
              const fb = /^\s*-\s*\[.\]\s*(?:\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*)?/.exec(raw);
              if (fb) bodyStart = fb[0].length;
            }
            const [bodyEnd] = computeSmartRawSelection(raw, "body");
            clickedBodyCaret = mapRenderedOffsetToSource(raw, renderedStr, renderedOff, bodyStart, Math.max(bodyStart, bodyEnd));
          } else {
            clickedBodyCaret = mapRenderedOffsetToSource(parsed.body, renderedStr, renderedOff, 0, parsed.body.length);
          }
        }
      }

      setShowTools(false);
      setShowAdd(false);
      setActiveTask(null);
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        /* ignore */
      }
      // # danger-approved: close any active sub-todo edit when opening parent in-place edit
      editingSubMetaRef.current = null;
      setEditingSubKey(null);
      editingItemRef.current = item;
      setEditDraft(parsed);
      setRawDraft(item.rawLine);
      setInlineRawMode(useRaw);
      setInlineStatusOpen(!useRaw && focusHint === "status");
      setExpandedUiId(item.uiId);
      window.requestAnimationFrame(() => {
        if (!useRaw && focusHint === "time" && inlineTimeRef.current) {
          inlineTimeRef.current.focus();
        } else if (!useRaw && focusHint === "sup" && inlineSupRef.current) {
          inlineSupRef.current.focus();
          try {
            inlineSupRef.current.select();
          } catch {
            /* ignore */
          }
        } else if (inlineBodyRef.current) {
          const inp = inlineBodyRef.current;
          inp.focus();
          try {
            if (clickedBodyCaret !== null) {
              const clamped = Math.max(0, Math.min(clickedBodyCaret, inp.value.length));
              inp.setSelectionRange(clamped, clamped);
            } else if (useRaw) {
              const [s, e] = computeSmartRawSelection(inp.value, focusHint);
              inp.setSelectionRange(s, e);
            } else {
              const end = inp.value.length;
              inp.setSelectionRange(end, end);
            }
          } catch {
            /* ignore */
          }
        }
        if (cardEl) {
          try {
            cardEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
          } catch {
            /* ignore */
          }
        }
      });
    },
    [defaultEditMode, viewMode, computeSmartRawSelection],
  );

  // # danger-approved: click-outside auto-commit (Obsidian Live Preview / Things 3 ergonomics) & global Esc close (height managed synchronously by CSS .dp-autogrow)
  useEffect(() => {
    if (!expandedUiId) return;
    const onOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      // # danger-approved: scope parent click-outside strictly to .dp-inplace-editor so clicking down into sub-todos commits/closes parent editor cleanly
      if (target.closest?.(".dp-inplace-editor, .dp-note-backdrop, .dp-toast")) {
        return;
      }
      const item = editingItemRef.current;
      if (!item) {
        closeInlineEdit(true);
        return;
      }
      const st = inlineStateRef.current;
      const nextLine = st.inlineRawMode
        ? normalizeRawTaskLine(st.rawDraft)
        : st.editDraft
          ? buildRawLineFromDraft(st.editDraft, item.rawTime || "09:00")
          : item.rawLine;
      const clean = nextLine.replace(/\r?\n/g, " ").trim();
      if (clean === item.rawLine.trim()) {
        closeInlineEdit(true);
        return;
      }
      if (!clean.startsWith("- [")) {
        flashToast("err", t("edit.invalidLine"));
        inlineBodyRef.current?.focus();
        return;
      }
      closeInlineEdit(true);
      enqueueLineEdit(item, clean);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing) {
        closeInlineEdit(true);
      }
    };
    document.addEventListener("pointerdown", onOutsidePointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onOutsidePointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [expandedUiId, closeInlineEdit, enqueueLineEdit, flashToast, t]);

  // # danger-approved: auto-focus + position caret directly inside pre-filled raw template title slot
  useEffect(() => {
    if (!showAdd || !addRawMode) return;
    const raf = window.requestAnimationFrame(() => {
      const el = addRawRef.current;
      if (!el) return;
      el.focus();
      const pos = addRawCaretRef.current;
      if (pos !== null) {
        try {
          const clamped = Math.max(0, Math.min(pos, el.value.length));
          el.setSelectionRange(clamped, clamped);
        } catch {
          /* ignore */
        }
        addRawCaretRef.current = null;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [showAdd, addRawMode]);

  const handleCardMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!dblClickEdit || e.detail < 2) return;
      const target = e.target as Element | null;
      if (target?.closest?.("button, a, input, textarea, select, .dp-inline-editor, .dp-inplace-editor, .dp-tl-dot, .dp-check-btn, .dp-sublist, .dp-sub-pill, .dp-sub-alldone, .dp-tl-sub-badge, .dp-tl-sublist")) return;
      e.preventDefault();
    },
    [dblClickEdit],
  );

  const handleCardDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, item: UiPlanItem) => {
      if (Date.now() < swipeSuppressClickUntilRef.current) return;
      if (!dblClickEdit || item.isEnd || exitingPins[item.uiId]) return;
      const target = e.target as Element | null;
      if (target?.closest?.("button, a, input, textarea, select, .dp-inline-editor, .dp-inplace-editor, .dp-tl-dot, .dp-check-btn, .dp-swipe-tray, .dp-sublist, .dp-sub-pill, .dp-sub-alldone, .dp-tl-sub-badge, .dp-tl-sublist")) return;
      e.stopPropagation();
      setSwipedUiId(null);
      if (expandedUiId === item.uiId) {
        return;
      }
      // # danger-approved: forward double-click clientX/clientY for exact character-level caret placement
      openInlineEdit(item, e.currentTarget, target, { x: e.clientX, y: e.clientY });
    },
    [dblClickEdit, exitingPins, expandedUiId, openInlineEdit],
  );

  // # danger-approved: swipe-left gesture handlers (touch, mouse drag, & trackpad horizontal scroll) revealing right tray
  const handleSwipePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, item: UiPlanItem) => {
      // # danger-approved: enable swipe-to-DOING tray on projected CalDAV cards too (materialized on click)
      if (item.isEnd || exitingPins[item.uiId] || expandedUiId === item.uiId) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const target = e.target as Element | null;
      if (target?.closest?.("button, a, input, textarea, select, .dp-inline-editor, .dp-inplace-editor, .dp-tl-dot, .dp-check-btn, .dp-swipe-tray, .dp-sublist, .dp-sub-pill, .dp-sub-alldone, .dp-tl-sub-badge, .dp-tl-sublist")) {
        return;
      }
      const baseOffset = swipedUiId === item.uiId ? SWIPE_REVEAL_PX : 0;
      swipeSessionRef.current = {
        uiId: item.uiId,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        baseOffset,
        locked: null,
        lastOffset: baseOffset,
        startTs: Date.now(),
      };
    },
    [exitingPins, expandedUiId, swipedUiId],
  );

  const handleSwipePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, item: UiPlanItem) => {
      const s = swipeSessionRef.current;
      if (!s || s.uiId !== item.uiId || s.pointerId !== e.pointerId) return;
      const dx = e.clientX - s.startX;
      const dy = e.clientY - s.startY;
      if (s.locked === null) {
        if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) {
          s.locked = "v";
          return;
        }
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          // Only lock horizontal swipe when opening leftward (dx < 0) or closing an already-open right tray rightward
          if (dx < 0 || s.baseOffset > 0) {
            s.locked = "h";
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* ignore */
            }
          } else {
            s.locked = "v";
            return;
          }
        } else {
          return;
        }
      }
      if (s.locked !== "h") return;
      e.preventDefault();
      let raw = s.baseOffset - dx;
      if (raw < 0) raw = 0;
      if (raw > SWIPE_REVEAL_PX) {
        raw = SWIPE_REVEAL_PX + (raw - SWIPE_REVEAL_PX) * 0.25;
      }
      const clamped = Math.min(SWIPE_REVEAL_PX + 24, raw);
      s.lastOffset = clamped;
      setSwipeDrag({ uiId: item.uiId, offset: clamped });
    },
    [],
  );

  const handleSwipePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, item: UiPlanItem) => {
      const s = swipeSessionRef.current;
      if (!s || s.uiId !== item.uiId || s.pointerId !== e.pointerId) return;
      swipeSessionRef.current = null;
      if (s.locked !== "h") return;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore */
      }
      swipeSuppressClickUntilRef.current = Date.now() + 260;
      const elapsed = Math.max(1, Date.now() - s.startTs);
      const velocity = (s.lastOffset - s.baseOffset) / elapsed;
      const shouldOpen =
        s.baseOffset === 0
          ? s.lastOffset >= 38 || velocity > 0.35
          : s.lastOffset >= SWIPE_REVEAL_PX - 26 && velocity > -0.35;
      setSwipeDrag(null);
      setSwipedUiId(shouldOpen ? item.uiId : null);
    },
    [],
  );

  const handleSwipeWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>, item: UiPlanItem) => {
      if (item.isEnd || exitingPins[item.uiId] || expandedUiId === item.uiId) return;
      if (Math.abs(e.deltaX) < 16 || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.4) return;
      if (e.deltaX > 16) {
        setSwipedUiId(item.uiId);
      } else if (e.deltaX < -16 && swipedUiId === item.uiId) {
        setSwipedUiId(null);
      }
    },
    [exitingPins, expandedUiId, swipedUiId],
  );

  const renderSwipeTray = (item: UiPlanItem, offset: number) => {
    if (item.isEnd) return null;
    const isDoing = item.status === "/";
    const isOpen = swipedUiId === item.uiId && swipeDrag?.uiId !== item.uiId;
    const opacity = offset <= 2 ? 0 : Math.min(1, offset / 44);
    const trackKey = item.displayText.replace(/^(?:TODO|DOING|DONE)\s+/i, "").slice(0, 18);
    return (
      <div
        className="dp-swipe-tray"
        style={{
          opacity,
          visibility: offset > 1 ? "visible" : "hidden",
          pointerEvents: isOpen ? "auto" : "none",
        }}
        aria-hidden={!isOpen}
      >
        <button
          type="button"
          className={`dp-swipe-btn ${isDoing ? "is-todo" : "is-doing"}`}
          title={isDoing ? t("task.reopen") : t("task.doing")}
          onClick={(e) => {
            e.stopPropagation();
            setSwipedUiId(null);
            setSwipeDrag(null);
            if (isDoing) {
              enqueueTaskMutation(item, { type: "reopen" }, trackKey);
            } else {
              enqueueTaskMutation(item, { type: "doing", setStartNow: true }, trackKey);
            }
          }}
        >
          {isDoing ? "↺ TODO" : "▶ DOING"}
        </button>
      </div>
    );
  };

  const saveInlineEdit = useCallback(
    (item: UiPlanItem) => {
      // # danger-approved: normalize hand-typed DOING/DONE keywords before submitting inline raw edit
      const nextLine = inlineRawMode
        ? normalizeRawTaskLine(rawDraft)
        : editDraft
          ? buildRawLineFromDraft(editDraft, item.rawTime || "09:00")
          : item.rawLine;
      const clean = nextLine.replace(/\r?\n/g, " ").trim();
      if (!clean.startsWith("- [")) {
        flashToast("err", t("edit.invalidLine"));
        return;
      }
      closeInlineEdit(true);
      enqueueLineEdit(item, clean);
    },
    [inlineRawMode, rawDraft, editDraft, closeInlineEdit, enqueueLineEdit, flashToast, t],
  );

  // # danger-approved: true in-place morphing editor renderer (replaces task content directly in Axis & List without spawning a box below)
  const renderInPlaceEditor = (item: UiPlanItem, surface: "axis" | "list") => {
    if (expandedUiId !== item.uiId) return null;
    const markers = [
      [" ", t("marker.todo")],
      ["/", t("marker.doing")],
      ["!", t("marker.urgent")],
      ["<", t("marker.cal")],
      [">", t("marker.pushed")],
      ["x", t("marker.done")],
      ["-", t("marker.cancel")],
    ] as const;
    const activeMk = inlineRawMode
      ? (/^\s*-\s*\[(.)\]/.exec(rawDraft)?.[1] ?? item.status)
      : (editDraft?.status ?? item.status);
    const activeMkLabel = markers.find(([mk]) => mk === activeMk)?.[1] ?? t("marker.todo");
    const embedTarget = item.hasEmbed ? extractFirstEmbedTarget(item.rawLine) : null;

    const handleFieldKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeInlineEdit(true);
      } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        saveInlineEdit(item);
      }
    };

    const toggleEditMode = () => {
      setInlineStatusOpen(false);
      if (inlineRawMode) {
        const parsed = parseLineToDraft(rawDraft);
        if (parsed.ok) {
          setEditDraft(parsed);
          setInlineRawMode(false);
          window.requestAnimationFrame(() => {
            inlineBodyRef.current?.focus();
          });
        } else {
          flashToast("err", t("edit.invalidLine"));
        }
      } else {
        const built = editDraft ? buildRawLineFromDraft(editDraft, item.rawTime || "09:00") : item.rawLine;
        setRawDraft(built);
        setInlineRawMode(true);
        window.requestAnimationFrame(() => {
          const inp = inlineBodyRef.current;
          if (inp) {
            inp.focus();
            try {
              const [s, e] = computeSmartRawSelection(inp.value, "body");
              inp.setSelectionRange(s, e);
            } catch {
              /* ignore */
            }
          }
        });
      } // # danger-approved: mode toggle focus without manual height override (handled by CSS .dp-autogrow)
    };

    const renderModeAndActions = (showHint: boolean) => (
      <>
        <div className="dp-inplace-bar-left">
          <button
            type="button"
            className="dp-inplace-ghost-btn"
            title={inlineRawMode ? t("edit.formMode") : t("edit.rawMode")}
            onClick={(e) => {
              e.stopPropagation();
              toggleEditMode();
            }}
          >
            {inlineRawMode ? t("edit.formMode") : t("edit.rawMode")}
          </button>
          {embedTarget && (
            <button
              type="button"
              className="dp-inplace-ghost-btn"
              title={embedTarget}
              onClick={(e) => {
                e.stopPropagation();
                void openNotePreview(embedTarget, item.date ? `notes/dailynotes/${item.date}.md` : undefined);
              }}
            >
              ↗ {t("edit.openPreview")}
            </button>
          )}
        </div>
        <div className="dp-inplace-bar-right">
          {showHint && <span className="dp-inplace-hint">Enter ⏎ · Esc</span>}
          <button
            type="button"
            className="dp-inplace-ghost-btn"
            style={{ width: "20px", padding: 0 }}
            title={`${t("task.cancel")} (Esc)`}
            onClick={(e) => {
              e.stopPropagation();
              closeInlineEdit(true);
            }}
          >
            ✕
          </button>
          <button
            type="button"
            className="dp-inplace-save-btn"
            title={`${t("task.save")} (Enter)`}
            onClick={(e) => {
              e.stopPropagation();
              saveInlineEdit(item);
            }}
          >
            ✓
          </button>
        </div>
      </>
    );

    const renderStatusPicker = () =>
      !inlineRawMode && editDraft && inlineStatusOpen ? (
        <div className="dp-inplace-mk-row">
          {markers.map(([mk, lbl]) => (
            <button
              key={mk}
              type="button"
              className={`dp-inplace-mk-btn ${activeMk === mk ? "on" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                const nextDraft = { ...editDraft, status: mk };
                setEditDraft(nextDraft);
                setRawDraft(buildRawLineFromDraft(nextDraft, item.rawTime || "09:00"));
                setInlineStatusOpen(false);
                window.requestAnimationFrame(() => inlineBodyRef.current?.focus());
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      ) : null;

    if (inlineRawMode || !editDraft) {
      return (
        <div
          className={`dp-inplace-editor is-${surface} is-raw`}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {/* # danger-approved: wrap Raw textarea in Frame-0 .dp-autogrow mirror so multi-line text never shrinks */}
          <div className="dp-autogrow dp-inplace-wrap is-raw" data-replicated-value={rawDraft}>
            <textarea
              ref={inlineBodyRef}
              rows={1}
              className="dp-inplace-input is-raw"
              placeholder={t("edit.rawPlaceholder")}
              value={rawDraft}
              onChange={(e) => {
                // # danger-approved: live bidirectional sync between DOING/DONE keywords and [/]/[x] markers in in-place Raw mode
                const el = e.currentTarget;
                const synced = syncRawStatusWithMarker(rawDraft, e.target.value, el.selectionStart);
                setRawDraft(synced.text);
                if (synced.text !== e.target.value && synced.caret !== null) {
                  const pos = synced.caret;
                  window.requestAnimationFrame(() => {
                    if (inlineBodyRef.current) {
                      inlineBodyRef.current.setSelectionRange(pos, pos);
                    }
                  });
                }
              }}
              onKeyDown={handleFieldKeyDown}
            />
          </div>
          <div className="dp-inplace-bar">{renderModeAndActions(true)}</div>
        </div>
      );
    }

    const metaFields = (
      <>
        <button
          type="button"
          className={`dp-inplace-status-chip ${inlineStatusOpen ? "is-open" : ""}`}
          title={t("task.statusLabel")}
          onClick={(e) => {
            e.stopPropagation();
            setInlineStatusOpen((v) => !v);
          }}
        >
          <span>{activeMkLabel}</span>
          <span style={{ fontSize: "9px", opacity: 0.72 }} aria-hidden="true">
            {inlineStatusOpen ? "▴" : "▾"}
          </span>
        </button>
        <input
          ref={inlineTimeRef}
          type="time"
          className="dp-inplace-chip-input is-time"
          title={t("edit.time")}
          value={editDraft.time}
          onChange={(e) => setEditDraft({ ...editDraft, time: e.target.value })}
          onKeyDown={handleFieldKeyDown}
        />
        <input
          ref={inlineSupRef}
          type="text"
          className="dp-inplace-chip-input is-sup"
          title={t("edit.sup")}
          placeholder="15m"
          value={editDraft.sup}
          onChange={(e) => setEditDraft({ ...editDraft, sup: e.target.value })}
          onKeyDown={handleFieldKeyDown}
        />
      </>
    );

    const bodyTextarea = (
      /* # danger-approved: wrap Form body textarea in Frame-0 .dp-autogrow mirror so multi-line titles never collapse */
      <div className="dp-autogrow dp-inplace-wrap" data-replicated-value={editDraft.body}>
        <textarea
          ref={inlineBodyRef}
          rows={1}
          className="dp-inplace-input"
          placeholder={t("edit.contentPlaceholder")}
          value={editDraft.body}
          onChange={(e) => {
            const nextDraft = { ...editDraft, body: e.target.value.replace(/\r?\n/g, " ") };
            setEditDraft(nextDraft);
          }}
          onKeyDown={handleFieldKeyDown}
        />
      </div>
    );

    if (surface === "list") {
      return (
        <div
          className="dp-inplace-editor is-list is-form"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {bodyTextarea}
          <div className="dp-inplace-meta-row">
            {metaFields}
            {embedTarget && (
              <button
                type="button"
                className="dp-inplace-ghost-btn"
                title={embedTarget}
                onClick={(e) => {
                  e.stopPropagation();
                  void openNotePreview(embedTarget, item.date ? `notes/dailynotes/${item.date}.md` : undefined);
                }}
              >
                ↗
              </button>
            )}
            <div className="dp-inplace-bar-right" style={{ marginLeft: "auto" }}>
              <button
                type="button"
                className="dp-inplace-ghost-btn"
                title={t("edit.rawMode")}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleEditMode();
                }}
              >
                {t("edit.rawMode")}
              </button>
              <button
                type="button"
                className="dp-inplace-ghost-btn"
                style={{ width: "20px", padding: 0 }}
                title={`${t("task.cancel")} (Esc)`}
                onClick={(e) => {
                  e.stopPropagation();
                  closeInlineEdit(true);
                }}
              >
                ✕
              </button>
              <button
                type="button"
                className="dp-inplace-save-btn"
                title={`${t("task.save")} (Enter)`}
                onClick={(e) => {
                  e.stopPropagation();
                  saveInlineEdit(item);
                }}
              >
                ✓
              </button>
            </div>
          </div>
          {renderStatusPicker()}
        </div>
      );
    }

    return (
      <div
        className="dp-inplace-editor is-axis is-form"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <div className="dp-inplace-meta-row">{metaFields}</div>
        {renderStatusPicker()}
        {bodyTextarea}
        <div className="dp-inplace-bar">{renderModeAndActions(true)}</div>
      </div>
    );
  };

  const openTaskSheet = (item: UiPlanItem) => {
    setShowTools(false);
    setShowAdd(false);
    closeInlineEdit(true);
    setActiveTask(item);
    setSubMode("menu");
    setEditText(item.rawLine);
    setPostponeReason("");
    setDoneTime(effectiveNowHhmm || plan?.nowHhmm || "");
    setDoneDur(item.supMins ? String(item.supMins) : "");
    setDoneLoop("");
  };

  const renderTaskActionSheet = () => {
    if (!activeTask) return null;
    const item = activeTask;
    const isDone = item.status === "x" || item.status === "-";
    const trackKey = item.displayText.replace(/^(?:TODO|DOING|DONE)\s+/i, "").slice(0, 18);
    const markers = [
      [" ", t("marker.todo")],
      ["/", t("marker.doing")],
      ["!", t("marker.urgent")],
      ["<", t("marker.cal")],
      [">", t("marker.pushed")],
      ["x", t("marker.done")],
      ["-", t("marker.cancel")],
    ] as const;

    return (
      <div className="dp-sheet-backdrop" onClick={() => setActiveTask(null)}>
        <div className="dp-sheet" onClick={(e) => e.stopPropagation()}>
          <div className="dp-sheet-head">
            <div style={{ minWidth: 0, flex: 1 }}>
              {/* # danger-approved: show CalDAV badge instead of negative synthetic line on projected cards */}
              <div style={{ fontSize: "11.5px", opacity: 0.65 }}>
                {item.rawTime} · {item.line > 0 ? `L${item.line}` : t("cal.calBadge")}{item.section ? ` · ${item.section}` : ""}
              </div>
              <div className="dp-sheet-title">{item.displayText}</div>
            </div>
            <button type="button" className="dp-btn dp-btn-icon" onClick={() => setActiveTask(null)}>
              ✕
            </button>
          </div>

          {/* # danger-approved: wire optimistic enqueueTaskMutation into action sheet */}
          <div className="dp-grid-2">
            {!isDone ? (
              <>
                <button
                  type="button"
                  className="dp-btn dp-btn-primary"
                  onClick={() => enqueueTaskMutation(item, { type: "done" }, trackKey)}
                >
                  ✓ {t("task.done")}
                </button>
                <button
                  type="button"
                  className={`dp-btn ${subMode === "customDone" ? "dp-btn-active" : ""}`}
                  onClick={() => setSubMode(subMode === "customDone" ? "menu" : "customDone")}
                >
                  ⏱ {t("task.customDone")}
                </button>
                <button
                  type="button"
                  className="dp-btn"
                  onClick={() => enqueueTaskMutation(item, { type: "doing", setStartNow: true }, trackKey)}
                >
                  ▶ {t("task.doing")} ({effectiveNowHhmm || plan?.nowHhmm})
                </button>
                <button
                  type="button"
                  className={`dp-btn ${subMode === "postpone" ? "dp-btn-active" : ""}`}
                  onClick={() => setSubMode(subMode === "postpone" ? "menu" : "postpone")}
                >
                  ↷ {t("task.postpone")}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="dp-btn dp-btn-primary"
                style={{ gridColumn: "1 / -1" }}
                onClick={() => enqueueTaskMutation(item, { type: "reopen" }, trackKey)}
              >
                ↺ {t("task.reopen")}
              </button>
            )}
            {!isProjectedCalItem(item) && (
              <button
                type="button"
                className="dp-btn"
                onClick={() => {
                  // # danger-approved: route sheet Edit directly into true in-place editing on the card
                  setSubMode("menu");
                  openInlineEdit(item);
                }}
              >
                ✎ {t("task.edit")}
              </button>
            )}
            <button
              type="button"
              className="dp-btn"
              onClick={() => {
                // # danger-approved: open inline sub-todo checklist + quick-add on any task directly from task sheet & hold Track-time auto-scroll
                subtodoToggleUntilRef.current = Date.now() + 800;
                setSubtodoOpenMap((prev) => ({ ...prev, [item.uiId]: true }));
                setSubtodoAddingUiId(item.uiId);
                setActiveTask(null);
                setSubMode("menu");
              }}
            >
              ＋ {t("sub.addAction")}
            </button>
          </div>

          <div className="dp-mk-strip">
            <span style={{ fontSize: "11.5px", opacity: 0.7 }}>{t("task.statusLabel")}</span>
            {markers.map(([mk, lbl]) => (
              <button
                key={mk}
                type="button"
                className={`dp-mk-pill ${item.status === mk ? "on" : ""}`}
                onClick={() => enqueueTaskMutation(item, { type: "setMarker", marker: mk }, trackKey)}
              >
                {lbl}
              </button>
            ))}
          </div>

          {subMode === "customDone" && (
            <div className="dp-subdrawer-row" style={{ animation: "dpExpandIn 0.16s ease-out both" }}>
              <input
                type="time"
                className="dp-date-input"
                value={doneTime}
                onChange={(e) => setDoneTime(e.target.value)}
                title={t("done.endTime")}
              />
              <input
                type="number"
                className="dp-date-input"
                style={{ width: "68px", minWidth: "68px" }}
                placeholder={t("done.durMins")}
                value={doneDur}
                onChange={(e) => setDoneDur(e.target.value)}
              />
              <input
                type="number"
                className="dp-date-input"
                style={{ width: "68px", minWidth: "68px" }}
                placeholder={t("done.loopMins")}
                value={doneLoop}
                onChange={(e) => setDoneLoop(e.target.value)}
              />
              <button
                type="button"
                className="dp-btn dp-btn-primary"
                style={{ marginLeft: "auto" }}
                onClick={() =>
                  enqueueTaskMutation(
                    item,
                    {
                      type: "done",
                      time: doneTime || undefined,
                      duration: doneDur ? Number(doneDur) : undefined,
                      loop: doneLoop ? Number(doneLoop) : undefined,
                    },
                    trackKey,
                  )
                }
              >
                {t("done.confirm")}
              </button>
            </div>
          )}

          {subMode === "postpone" && (
            <div className="dp-subdrawer-row" style={{ animation: "dpExpandIn 0.16s ease-out both" }}>
              <input
                type="text"
                className="dp-input"
                style={{ flex: 1 }}
                placeholder={t("postpone.placeholder")}
                value={postponeReason}
                onChange={(e) => setPostponeReason(e.target.value)}
                autoFocus
              />
              <button
                type="button"
                className="dp-btn dp-btn-primary"
                onClick={() =>
                  enqueueTaskMutation(
                    item,
                    {
                      type: "postpone",
                      reason: postponeReason.trim() || undefined,
                    },
                    trackKey,
                  )
                }
              >
                {t("postpone.confirm")}
              </button>
            </div>
          )}

          {/* # danger-approved: wire sheet edit through FIFO enqueueLineEdit + Enter shortcut */}
          {subMode === "edit" && (
            <div className="dp-subdrawer-row" style={{ animation: "dpExpandIn 0.16s ease-out both" }}>
              <input
                type="text"
                className="dp-input"
                style={{ flex: 1, fontFamily: "ui-monospace, monospace" }}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    enqueueLineEdit(item, editText);
                  }
                }}
                autoFocus
              />
              <button
                type="button"
                className="dp-btn dp-btn-primary"
                onClick={() => enqueueLineEdit(item, editText)}
              >
                {t("task.save")}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // # danger-approved: use optimistic effectiveProgress & reset autoScroll key on untoggle
  const prog = effectiveProgress;
  const activeDate = plan?.date || selectedDate || "";
  const todayStr = plan?.today || "";
  const zoomIdx = Math.min(5, Math.max(1, Math.round(zoom)));

  const shortDate = activeDate ? activeDate.slice(5) : "--";
  const weekdayLabels = useMemo(() => t("cal.weekdays").split(","), [t]);
  const monthLabels = useMemo(() => t("cal.months").split(","), [t]);
  const activeDateParts = useMemo(() => parseIsoDateParts(activeDate), [activeDate]);
  const viewYm = useMemo(() => {
    if (/^\d{4}-\d{2}$/.test(calCursorYm)) return calCursorYm;
    if (activeDate && activeDate.length >= 7) return activeDate.slice(0, 7);
    if (todayStr && todayStr.length >= 7) return todayStr.slice(0, 7);
    return new Date().toISOString().slice(0, 7);
  }, [calCursorYm, activeDate, todayStr]);
  const viewYear = Number.parseInt(viewYm.slice(0, 4), 10);
  const viewMonth = Number.parseInt(viewYm.slice(5, 7), 10);
  const calCells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);
  const yesterdayStr = todayStr ? shiftDate(todayStr, -1) : "";
  const tomorrowStr = todayStr ? shiftDate(todayStr, 1) : "";

  const pickCalendarDate = (iso: string) => {
    if (!iso) return;
    const prevStart = selectedRange?.start || activeDate;
    const prevEnd = selectedRange?.end || activeDate;
    const dir: "left" | "right" | "expand" | "none" =
      !prevStart || (iso === prevStart && iso === prevEnd)
        ? "none"
        : iso < prevStart
          ? "left"
          : iso > prevEnd
            ? "right"
            : "expand";
    setSelectedRange(null);
    setSelectedDate(iso);
    setCalCursorYm(iso.slice(0, 7));
    if (dir !== "none") {
      setRangeAnimDir(dir);
      setRangeAnimKey((k) => k + 1);
    }
    setShowCal(false);
    setCalMode("days");
  };

  // # danger-approved: Google Calendar-style pointer drag-range selection, quick presets, & span stepping (max 31 days)
  const formatSpanLabel = (days: number): string => {
    if (days >= 14 && days % 7 === 0) return t("cal.rangeWeeks", { n: days / 7 });
    return t("cal.rangeDays", { n: days });
  };

  const computeSlideDir = (nextStart: string, nextEnd: string): "left" | "right" | "expand" | "none" => {
    const prevStart = selectedRangeRef.current?.start || activeDate;
    const prevEnd = selectedRangeRef.current?.end || activeDate;
    if (!prevStart) return "expand";
    if (nextStart === prevStart && nextEnd === prevEnd) return "none";
    if (nextStart < prevStart && nextEnd <= prevEnd) return "left";
    if (nextStart >= prevStart && nextEnd > prevEnd) return "right";
    return "expand";
  };

  const commitCalendarRange = (
    rawStart: string,
    rawEnd: string,
    variant: "popover" | "drawer",
    autoSwitchToList = true,
  ) => {
    if (!rawStart) return;
    const res = clampRangeToMax(rawStart, rawEnd || rawStart, MAX_RANGE_DAYS);
    const dir = computeSlideDir(res.start, res.end);
    if (res.days <= 1) {
      setSelectedRange(null);
      setSelectedDate(res.start);
      setCalCursorYm(res.start.slice(0, 7));
      if (dir !== "none") {
        setRangeAnimDir(dir);
        setRangeAnimKey((k) => k + 1);
      }
      if (variant === "popover") {
        setShowCal(false);
        setShowTools(false);
        setCalMode("days");
      }
      return;
    }

    setSelectedRange({ start: res.start, end: res.end });
    const anchor = todayStr && todayStr >= res.start && todayStr <= res.end ? todayStr : res.start;
    if (anchor && anchor !== selectedDate) {
      setSelectedDate(anchor);
    }
    setCalCursorYm(res.start.slice(0, 7));
    if (autoSwitchToList && viewModeRef.current !== "list") {
      switchViewMode("list");
    }
    void loadRange(res.start, res.end, false, dir === "none" ? "expand" : dir, false);
    if (variant === "popover") {
      setShowCal(false);
      setShowTools(false);
      setCalMode("days");
    }
  };

  const stepCalendarRange = (direction: -1 | 1) => {
    const rng = selectedRangeRef.current;
    if (rng && rng.start < rng.end && viewMode === "list") {
      const span = Math.max(1, diffIsoDaysClient(rng.start, rng.end) + 1);
      const nextStart = shiftDate(rng.start, direction * span);
      const nextEnd = shiftDate(rng.end, direction * span);
      commitCalendarRange(nextStart, nextEnd, "drawer", false);
      return;
    }
    if (!activeDate) return;
    const next = shiftDate(activeDate, direction);
    setSelectedRange(null);
    setSelectedDate(next);
    setCalCursorYm(next.slice(0, 7));
    setRangeAnimDir(direction < 0 ? "left" : "right");
    setRangeAnimKey((k) => k + 1);
  };

  const applyRangePreset = (days: number, variant: "popover" | "drawer") => {
    const base = todayStr || activeDate;
    if (!base) return;
    if (days <= 1) {
      commitCalendarRange(base, base, variant, false);
      return;
    }
    const end = shiftDate(base, Math.min(days, MAX_RANGE_DAYS) - 1);
    commitCalendarRange(base, end, variant, true);
  };

  // # danger-approved: persist listCalOpen & hideRecurring to server prefs
  const toggleListCalOpen = () => {
    setListCalOpen((prev) => {
      const next = !prev;
      writeLocal(LIST_CAL_OPEN_KEY, next ? "1" : "0");
      persistPrefs({ listCalOpen: next });
      if (next) {
        const focusIso = selectedRangeRef.current?.start || activeDate || todayStr;
        if (focusIso) setCalCursorYm(focusIso.slice(0, 7));
        setCalMode("days");
      }
      return next;
    });
  };

  const toggleHideRecurring = () => {
    setHideRecurring((prev) => {
      const next = !prev;
      writeLocal(HIDE_RECURRING_KEY, next ? "1" : "0");
      persistPrefs({ hideRecurring: next });
      return next;
    });
  };

  const startCalCellDrag = (e: React.PointerEvent<HTMLButtonElement>, iso: string, variant: "popover" | "drawer") => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    if (e.shiftKey) {
      const anchor = selectedRangeRef.current?.start || activeDate || todayStr || iso;
      commitCalendarRange(anchor, iso, variant, true);
      return;
    }
    if (calDragCleanupRef.current) {
      calDragCleanupRef.current();
      calDragCleanupRef.current = null;
    }
    calDragRef.current = { anchorIso: iso, currentIso: iso, variant, moved: false };
    setCalDragPreview({ start: iso, end: iso, days: 1, clamped: false, variant });

    const onMove = (ev: PointerEvent) => {
      const drag = calDragRef.current;
      if (!drag) return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.("[data-cal-iso]") as HTMLElement | null;
      const hitIso = el?.getAttribute("data-cal-iso");
      if (!hitIso || hitIso === drag.currentIso) return;
      drag.currentIso = hitIso;
      if (hitIso !== drag.anchorIso) drag.moved = true;
      const clampedRes = clampRangeToMax(drag.anchorIso, hitIso, MAX_RANGE_DAYS);
      setCalDragPreview({ ...clampedRes, variant: drag.variant });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      calDragCleanupRef.current = null;
    };

    const onUp = () => {
      const drag = calDragRef.current;
      cleanup();
      calDragRef.current = null;
      setCalDragPreview(null);
      if (!drag) return;
      commitCalendarRange(drag.anchorIso, drag.currentIso, drag.variant, true);
    };

    const onCancel = () => {
      cleanup();
      calDragRef.current = null;
      setCalDragPreview(null);
    };

    calDragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onCancel, { passive: true });
  };

  // # danger-approved: derive range & single-day filtered List view models with default recurring filter
  const isRangeMode = Boolean(selectedRange && selectedRange.start < selectedRange.end);
  const isRangeListActive = viewMode === "list" && isRangeMode;
  const activeSpanDays = selectedRange ? diffIsoDaysClient(selectedRange.start, selectedRange.end) + 1 : 1;

  const applyOptimisticToUiItem = (it: UiPlanItem): UiPlanItem => {
    const patch = optimisticMap[it.uiId];
    if (!patch) return it;
    return {
      ...it,
      status: patch.status,
      statusWord: patch.statusWord,
      rawTime: patch.rawTime ?? it.rawTime,
      startMins: patch.startMins ?? it.startMins,
      endTime: patch.endTime !== undefined ? patch.endTime : it.endTime,
      supMins: patch.supMins ?? it.supMins,
      supLabel: patch.supLabel ?? it.supLabel,
      subMins: patch.subMins ?? it.subMins,
      subLabel: patch.subLabel ?? it.subLabel,
      rawLine: patch.rawLine ?? it.rawLine,
      displayText: patch.displayText ?? it.displayText,
      displayHtml: patch.displayHtml ?? applyStatusWordToHtml(it.displayHtml, patch.statusWord),
    };
  };

  // # danger-approved: Tag Aggregation quick scope switcher (Day / Past 7d / Past 14d ending at anchor)
  const applyTagRecentScope = (days: number) => {
    const anchor = todayStr || activeDate;
    if (!anchor) return;
    if (days <= 1) {
      commitCalendarRange(anchor, anchor, "drawer", false);
      return;
    }
    const start = shiftDate(anchor, -(Math.min(days, MAX_RANGE_DAYS) - 1));
    commitCalendarRange(start, anchor, "drawer", true);
  };

  const listRangeModel = useMemo(() => {
    const counts = { all: 0, pending: 0, doing: 0, cal: 0, urgent: 0, done: 0 };
    const tagMap = new Map<string, { tag: string; total: number; done: number; open: number; remMins: number }>();
    const accumulateTag = (it: UiPlanItem) => {
      const done = it.status === "x" || it.status === "-";
      const mins = it.supMins > 0 ? it.supMins : 0;
      for (const tg of getItemTags(it)) {
        let entry = tagMap.get(tg);
        if (!entry) {
          entry = { tag: tg, total: 0, done: 0, open: 0, remMins: 0 };
          tagMap.set(tg, entry);
        }
        entry.total += 1;
        if (done) entry.done += 1;
        else {
          entry.open += 1;
          entry.remMins += mins;
        }
      }
    };
    const finalizeTagStats = () => {
      if (selectedTag && !tagMap.has(selectedTag)) {
        tagMap.set(selectedTag, { tag: selectedTag, total: 0, done: 0, open: 0, remMins: 0 });
      }
      return Array.from(tagMap.values()).sort((a, b) => b.total - a.total || a.tag.localeCompare(b.tag, "zh-CN"));
    };

    // # danger-approved: single-day List now supports No-recurring toggle & accurate counts; multi-day deduplicates cross-day carry-over embed chains
    if (!isRangeMode || !rangeData?.days) {
      const singleTasks = effectiveItems.filter((it) => !it.isEnd);
      const recurringCount = singleTasks.filter((it) => Boolean(it.isRecurring)).length;
      const pool = hideRecurring
        ? singleTasks.filter((it) => !it.isRecurring || it.status === "/" || Boolean(exitingPins[it.uiId]))
        : singleTasks;
      for (const it of pool) {
        accumulateTag(it);
      }
      const hiddenTagRecurringCount =
        selectedTag && hideRecurring
          ? singleTasks.filter((it) => Boolean(it.isRecurring) && getItemTags(it).includes(selectedTag)).length
          : 0;
      const scopedPool = selectedTag ? pool.filter((it) => getItemTags(it).includes(selectedTag)) : pool;
      for (const it of scopedPool) {
        counts.all += 1;
        const st = it.status;
        if (st === "x" || st === "-") counts.done += 1;
        else counts.pending += 1;
        if (st === "/") counts.doing += 1;
        if (st === "<") counts.cal += 1;
        if (st === "!") counts.urgent += 1;
      }
      const filteredSingle = listItems.filter((it) => {
        if (hideRecurring && it.isRecurring && it.status !== "/" && !exitingPins[it.uiId]) return false;
        return true;
      });
      const tagStats = finalizeTagStats();
      const activeTagSummary = selectedTag ? tagMap.get(selectedTag) || null : null;
      return {
        isRange: false,
        counts,
        tagStats,
        activeTagSummary,
        hiddenTagRecurringCount,
        recurringCount,
        dedupedCarryCount: 0,
        showRecurringToggle: recurringCount > 0 || hideRecurring,
        singleItems: filteredSingle,
        days: [] as Array<{
          day: RangeDayPayload;
          items: UiPlanItem[];
          doneCount: number;
          totalCount: number;
        }>,
        skippedEmptyDays: 0,
      };
    }

    // Step 1: Collect all range items & deduplicate cross-day carry-over chains by canonicalKey (anchor/embed target) and one-off CalDAV title
    const dayPrepared = rangeData.days.map((day) => ({
      day,
      uiItems: assignUiIds(day.items || [], day.date)
        .filter((it) => !it.isEnd)
        .map(applyOptimisticToUiItem),
    }));

    const normalizeOneOffCalKey = (it: UiPlanItem): string => {
      if (it.isRecurring || !it.hasCaldav) return "";
      const norm = String(it.displayText || it.text || "")
        .replace(/^\s*(?:TODO|DOING|DONE)\s+/i, "")
        .replace(/<su[bp]>[\s\S]*?<\/su[bp]>/gi, "")
        .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0E\uFE0F]/gu, "")
        .replace(/[^\u4e00-\u9fa5a-zA-Z0-9]+/g, "")
        .toLowerCase();
      return norm.length >= 4 ? `cal1::${norm}` : "";
    };

    const winnerScore = (it: UiPlanItem, dateStr: string): [number, string, number] => {
      const st = it.status;
      // Prefer active DOING > completed DONE/cancelled > open note row > projected CalDAV; latest date breaks ties
      const stateRank =
        st === "/" ? 4 : st === "x" || st === "-" ? 3 : it.source === "caldav" ? 1 : 2;
      return [stateRank, dateStr, it.line > 0 ? 1 : 0];
    };
    const isBetterCandidate = (a: [number, string, number], b: [number, string, number]) =>
      a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2];

    const bestByKey = new Map<string, { uiId: string; score: [number, string, number] }>();
    const keysPerUiId = new Map<string, string[]>();
    for (const { day, uiItems } of dayPrepared) {
      for (const it of uiItems) {
        const keys: string[] = [];
        if (it.canonicalKey) keys.push(it.canonicalKey);
        const alt = normalizeOneOffCalKey(it);
        if (alt && !keys.includes(alt)) keys.push(alt);
        if (keys.length === 0) continue;
        keysPerUiId.set(it.uiId, keys);
        const sc = winnerScore(it, day.date);
        for (const k of keys) {
          const prev = bestByKey.get(k);
          if (!prev || isBetterCandidate(sc, prev.score)) {
            bestByKey.set(k, { uiId: it.uiId, score: sc });
          }
        }
      }
    }

    let recurringCount = 0;
    let hiddenTagRecurringCount = 0;
    let dedupedCarryCount = 0;
    let skippedEmptyDays = 0;
    const dayGroups: Array<{
      day: RangeDayPayload;
      items: UiPlanItem[];
      doneCount: number;
      totalCount: number;
    }> = [];

    for (const { day, uiItems: rawUiItems } of dayPrepared) {
      const uiItems = rawUiItems.filter((it) => {
        if (exitingPins[it.uiId]) return true;
        const keys = keysPerUiId.get(it.uiId);
        if (!keys || keys.length === 0) return true;
        const dominated = keys.some((k) => {
          const w = bestByKey.get(k);
          return Boolean(w && w.uiId !== it.uiId);
        });
        if (dominated) {
          dedupedCarryCount += 1;
          return false;
        }
        return true;
      });

      const dayRecCount = uiItems.filter((it) => Boolean(it.isRecurring)).length;
      recurringCount += dayRecCount;
      if (selectedTag && hideRecurring) {
        hiddenTagRecurringCount += uiItems.filter(
          (it) => Boolean(it.isRecurring) && getItemTags(it).includes(selectedTag),
        ).length;
      }

      const afterRec = hideRecurring
        ? uiItems.filter((it) => !it.isRecurring || it.status === "/" || Boolean(exitingPins[it.uiId]))
        : uiItems;

      for (const it of afterRec) {
        accumulateTag(it);
      }

      const afterTag = selectedTag
        ? afterRec.filter((it) => getItemTags(it).includes(selectedTag) || Boolean(exitingPins[it.uiId]))
        : afterRec;

      let dayDone = 0;
      for (const it of afterTag) {
        counts.all += 1;
        const st = it.status;
        if (st === "x" || st === "-") {
          counts.done += 1;
          dayDone += 1;
        } else {
          counts.pending += 1;
        }
        if (st === "/") counts.doing += 1;
        if (st === "<") counts.cal += 1;
        if (st === "!") counts.urgent += 1;
      }

      const visibleForDay = afterTag
        .filter((it) => {
          if (exitingPins[it.uiId]) return true;
          if (hideDone && (it.status === "x" || it.status === "-")) return false;
          return matchesListFilter(it.status, listFilter);
        })
        .slice()
        .sort((a, b) => {
          // # danger-approved: Plan B preserve in-place DOING visual slot in multi-day List view as well
          const pa = exitingPins[a.uiId];
          const pb = exitingPins[b.uiId];
          const aa = !pa && a.status !== "x" && a.status !== "-" ? doingAnchorMap[a.uiId] : undefined;
          const ab = !pb && b.status !== "x" && b.status !== "-" ? doingAnchorMap[b.uiId] : undefined;
          const ta = pa ? pa.frozenTier : aa ? aa.tier : listTierOf(a.status, a);
          const tb = pb ? pb.frozenTier : ab ? ab.tier : listTierOf(b.status, b);
          const ma = pa ? pa.frozenStartMins : aa ? aa.startMins : a.startMins;
          const mb = pb ? pb.frozenStartMins : ab ? ab.startMins : b.startMins;
          const la = pa ? pa.frozenLine : aa ? aa.line : a.line;
          const lb = pb ? pb.frozenLine : ab ? ab.line : b.line;
          return ta - tb || ma - mb || la - lb;
        });

      if (visibleForDay.length > 0 || (!selectedTag && day.isToday && listFilter === "all")) {
        dayGroups.push({
          day,
          items: visibleForDay,
          doneCount: dayDone,
          totalCount: afterTag.length,
        });
      } else {
        skippedEmptyDays += 1;
      }
    }

    const tagStats = finalizeTagStats();
    const activeTagSummary = selectedTag ? tagMap.get(selectedTag) || null : null;

    return {
      isRange: true,
      counts,
      tagStats,
      activeTagSummary,
      hiddenTagRecurringCount,
      recurringCount,
      dedupedCarryCount,
      showRecurringToggle: recurringCount > 0 || !hideRecurring,
      singleItems: [] as UiPlanItem[],
      days: dayGroups,
      skippedEmptyDays,
    };
  }, [
    isRangeMode,
    rangeData,
    effectiveItems,
    plan,
    hideRecurring,
    hideDone,
    listItems,
    listFilter,
    selectedTag,
    getItemTags,
    exitingPins,
    doingAnchorMap,
    optimisticMap,
    matchesListFilter,
  ]);

  // # danger-approved: Plan B clear in-place DOING anchors on date/range change & track off-screen DOING with hysteresis (zero flicker, zero scroll hijack)
  useEffect(() => {
    setDoingAnchorMap({});
    setDockDoingIdx(0);
  }, [selectedDate, selectedRange?.start, selectedRange?.end]);

  // # danger-approved: collect all DOING items in List so multi-DOING sticky dock can show 1/N & cycle cleanly
  const listDoingItems = useMemo<UiPlanItem[]>(() => {
    if (listRangeModel.isRange) {
      const out: UiPlanItem[] = [];
      for (const grp of listRangeModel.days) {
        for (const x of grp.items) {
          if (x.status === "/") out.push(x);
        }
      }
      return out;
    }
    return listRangeModel.singleItems.filter((x) => x.status === "/");
  }, [listRangeModel]);

  const safeDockDoingIdx = listDoingItems.length > 0 ? dockDoingIdx % listDoingItems.length : 0;
  const activeListDoingItem = listDoingItems[safeDockDoingIdx] || null;
  activeListDoingUiIdRef.current = activeListDoingItem?.uiId || null;

  useEffect(() => {
    const body = listScrollBodyRef.current;
    const doingId = activeListDoingItem?.uiId || null;
    if (!body || viewMode !== "list" || !doingId) {
      setListOffDoingDir(null);
      return;
    }
    const check = () => {
      const el = listCardUiRefs.current.get(doingId);
      if (!el) {
        setListOffDoingDir(null);
        return;
      }
      const bRect = body.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      if (bRect.height < 40 || eRect.height <= 0) {
        setListOffDoingDir(null);
        return;
      }
      setListOffDoingDir((prev) => {
        if (eRect.bottom < bRect.top + 4) return "up";
        if (eRect.top > bRect.bottom - 4) return "down";
        if (prev === "up" && eRect.bottom < bRect.top + 26) return "up";
        if (prev === "down" && eRect.top > bRect.bottom - 26) return "down";
        return null;
      });
    };
    const raf = window.requestAnimationFrame(check);
    body.addEventListener("scroll", check, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    if (ro) ro.observe(body);
    return () => {
      window.cancelAnimationFrame(raf);
      body.removeEventListener("scroll", check);
      ro?.disconnect();
    };
  }, [viewMode, activeListDoingItem?.uiId, listRangeModel, listCalOpen]);

  if (activeListDoingItem && listOffDoingDir) {
    lastDockedDoingRef.current = { item: activeListDoingItem, dir: listOffDoingDir };
  }

  // # danger-approved: shared Google Calendar drag-range mini-calendar used by both Tools popover & collapsible List dock
  const renderMiniCalendar = (variant: "popover" | "drawer") => {
    const activePreview = calDragPreview && calDragPreview.variant === variant ? calDragPreview : null;
    const highlightRange = activePreview
      ? { start: activePreview.start, end: activePreview.end, days: activePreview.days }
      : selectedRange
        ? { start: selectedRange.start, end: selectedRange.end, days: activeSpanDays }
        : null;
    const isMultiHighlight = Boolean(highlightRange && highlightRange.days > 1);
    const isDraggingHere = Boolean(activePreview);

    return (
      <div className="dp-cal-card" role="dialog" aria-label={t("cal.pickDate")}>
        <div className="dp-cal-body">
          <div className="dp-cal-head">
            <button
              type="button"
              className="dp-cal-ym-btn"
              title={t("cal.chooseMonth")}
              onClick={() => setCalMode((m) => (m === "days" ? "months" : "days"))}
            >
              <span>
                {t("cal.ymFormat", {
                  y: viewYear,
                  m: viewMonth,
                  mName: monthLabels[viewMonth - 1] || String(viewMonth),
                })}
              </span>
              <span style={{ fontSize: "10px", opacity: 0.6 }}>
                {calMode === "months" ? "▴" : "▾"}
              </span>
            </button>

            <div className="dp-cal-nav-grp">
              <button
                type="button"
                className="dp-cal-nav"
                title={t("cal.prevYear")}
                onClick={() => setCalCursorYm(shiftYearMonth(viewYm, -12))}
              >
                «
              </button>
              {calMode === "days" && (
                <button
                  type="button"
                  className="dp-cal-nav"
                  title={t("cal.prevMonth")}
                  onClick={() => setCalCursorYm(shiftYearMonth(viewYm, -1))}
                >
                  ‹
                </button>
              )}
              {calMode === "days" && (
                <button
                  type="button"
                  className="dp-cal-nav"
                  title={t("cal.nextMonth")}
                  onClick={() => setCalCursorYm(shiftYearMonth(viewYm, 1))}
                >
                  ›
                </button>
              )}
              <button
                type="button"
                className="dp-cal-nav"
                title={t("cal.nextYear")}
                onClick={() => setCalCursorYm(shiftYearMonth(viewYm, 12))}
              >
                »
              </button>
            </div>
          </div>

          {calMode === "days" ? (
            <>
              <div className="dp-cal-weekdays">
                {weekdayLabels.map((w, wi) => (
                  <span key={wi} className={`dp-cal-wk ${wi >= 5 ? "is-wknd" : ""}`}>
                    {w}
                  </span>
                ))}
              </div>
              <div className={`dp-cal-grid ${isDraggingHere ? "is-dragging" : ""}`}>
                {calCells.map((cell, idx) => {
                  const col = idx % 7;
                  const isTod = cell.iso === todayStr;
                  const inRange = Boolean(
                    isMultiHighlight &&
                      highlightRange &&
                      cell.iso >= highlightRange.start &&
                      cell.iso <= highlightRange.end,
                  );
                  const isRangeStart = Boolean(inRange && highlightRange && cell.iso === highlightRange.start);
                  const isRangeEnd = Boolean(inRange && highlightRange && cell.iso === highlightRange.end);
                  const isCapLeft = Boolean(inRange && (isRangeStart || col === 0));
                  const isCapRight = Boolean(inRange && (isRangeEnd || col === 6));
                  const isSelSingle =
                    !inRange &&
                    (activePreview ? cell.iso === activePreview.start : !selectedRange && cell.iso === activeDate);
                  const cached = dateNoteCache[cell.iso];
                  const hasOneOffCal = Boolean(calOneOffDates[cell.iso]);
                  const showNoteDot = isTod || Boolean(cached && cached.exists);
                  const showDot = showNoteDot || hasOneOffCal;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      data-cal-iso={cell.iso}
                      className={`dp-cal-cell ${!cell.inMonth ? "is-out" : ""} ${cell.isWeekend ? "is-wknd" : ""} ${
                        isTod ? "is-today" : ""
                      } ${isSelSingle ? "is-selected" : ""} ${inRange ? "in-range" : ""} ${
                        isCapLeft ? "is-cap-left" : ""
                      } ${isCapRight ? "is-cap-right" : ""} ${
                        isRangeStart || isRangeEnd ? "is-range-endcap" : ""
                      } ${showDot ? "has-dot" : ""}`}
                      title={isTod ? `${cell.iso} (${t("cal.todayHint")})` : cell.iso}
                      onPointerDown={(e) => startCalCellDrag(e, cell.iso, variant)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          commitCalendarRange(cell.iso, cell.iso, variant, false);
                        }
                      }}
                    >
                      <span className="dp-cal-num">{cell.day}</span>
                      {showDot && (
                        <span
                          className={`dp-cal-dot ${
                            !showNoteDot && hasOneOffCal
                              ? "is-cal-oneoff"
                              : !isTod && cached && cached.pct === 0
                                ? "is-muted"
                                : ""
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="dp-cal-drag-bar">
                {activePreview && activePreview.days > 1 ? (
                  <span className={`dp-cal-drag-pill ${activePreview.clamped ? "is-clamped" : ""}`}>
                    <span>{formatCompactRangeLabel(activePreview.start, activePreview.end)}</span>
                    <span>·</span>
                    <span>{activePreview.clamped ? t("cal.maxClamped") : formatSpanLabel(activePreview.days)}</span>
                  </span>
                ) : selectedRange && activeSpanDays > 1 ? (
                  <span className="dp-cal-drag-pill">
                    <span>{formatCompactRangeLabel(selectedRange.start, selectedRange.end)}</span>
                    <span>·</span>
                    <span>{formatSpanLabel(activeSpanDays)}</span>
                  </span>
                ) : (
                  <span style={{ opacity: 0.72 }}>{t("cal.dragHint")}</span>
                )}
                <div className="dp-cal-presets">
                  {(
                    [
                      [3, t("cal.preset3d")],
                      [7, t("cal.preset7d")],
                      [14, t("cal.preset14d")],
                      [31, t("cal.preset31d")],
                    ] as const
                  ).map(([dCnt, lbl]) => (
                    <button
                      key={dCnt}
                      type="button"
                      className={`dp-cal-preset-btn ${selectedRange && activeSpanDays === dCnt ? "on" : ""}`}
                      onClick={() => applyRangePreset(dCnt, variant)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="dp-cal-months-grid">
              {monthLabels.map((mlbl, idx) => {
                const ym = `${viewYear}-${String(idx + 1).padStart(2, "0")}`;
                const isSelM = activeDate.startsWith(ym);
                const isCurM = todayStr.startsWith(ym);
                return (
                  <button
                    key={ym}
                    type="button"
                    className={`dp-cal-month-btn ${isCurM ? "is-cur" : ""} ${isSelM ? "is-selected" : ""}`}
                    onClick={() => {
                      setCalCursorYm(ym);
                      setCalMode("days");
                    }}
                  >
                    {mlbl}
                  </button>
                );
              })}
            </div>
          )}

          <div className="dp-cal-foot">
            <div className="dp-cal-foot-jumps">
              {yesterdayStr && (
                <button
                  type="button"
                  className={`dp-cal-foot-btn ${!selectedRange && activeDate === yesterdayStr ? "on" : ""}`}
                  onClick={() => commitCalendarRange(yesterdayStr, yesterdayStr, variant, false)}
                >
                  {t("cal.yesterday")}
                </button>
              )}
              {todayStr && (selectedRange || activeDate !== todayStr) && (
                <button
                  type="button"
                  className="dp-cal-foot-btn on"
                  onClick={() => commitCalendarRange(todayStr, todayStr, variant, false)}
                >
                  {t("cal.today")}
                </button>
              )}
              {tomorrowStr && (
                <button
                  type="button"
                  className={`dp-cal-foot-btn ${!selectedRange && activeDate === tomorrowStr ? "on" : ""}`}
                  onClick={() => commitCalendarRange(tomorrowStr, tomorrowStr, variant, false)}
                >
                  {t("cal.tomorrow")}
                </button>
              )}
            </div>
            <button
              type="button"
              className="dp-cal-foot-btn"
              onClick={() => {
                if (variant === "popover") {
                  setShowCal(false);
                  setCalMode("days");
                } else {
                  toggleListCalOpen();
                }
              }}
            >
              {t("cal.close")}
            </button>
          </div>
        </div>
      </div>
    );
  };

  // # danger-approved: Microsoft To Do-inspired 2-line List card with Axis-harmonized DOING/DONE animations, circular teal checks, & priority star
  const renderListCard = (item: UiPlanItem) => {
    // # danger-approved: projected CalDAV cards render through the interactive List card path
    const isDone = item.status === "x" || item.status === "X";
    const isCancelled = item.status === "-";
    const isDoneLike = isDone || isCancelled;
    const isDoing = item.status === "/";
    const isUrgent = item.status === "!";
    const isCal = item.status === "<";
    const isPushed = item.status === ">";
    const isMenuOpen = activeTask?.uiId === item.uiId;
    const isFlashed = Boolean(flashKey && (item.displayText.includes(flashKey) || item.rawLine.includes(flashKey)));
    const pin = exitingPins[item.uiId];
    // # danger-approved: Plan B bind in-place DOING pop-out spring animation state
    const isJustDone = Boolean(justDoneIds[item.uiId]);
    const isJustDoing = Boolean(justDoingIds[item.uiId]);
    const isEnter = Boolean(justEnteredIds[item.uiId]);
    const isInlineEditing = expandedUiId === item.uiId;
    const isDraggingThis = swipeDrag?.uiId === item.uiId;
    // # danger-approved: allow swipe-to-DOING tray on projected CalDAV cards too
    const swipeOffset = isDraggingThis
      ? swipeDrag!.offset
      : swipedUiId === item.uiId && !isInlineEditing
        ? SWIPE_REVEAL_PX
        : 0;
    const itemIsToday = item.date ? item.date === todayStr : Boolean(plan?.isToday);
    const cleanTitleHtml = formatListTitleHtml(item.displayHtml);
    const timeLabel = item.endTime && !item.isEnd ? `${item.rawTime}–${item.endTime}` : item.rawTime;
    const durLabel =
      isDone && item.subLabel
        ? item.supLabel && item.subLabel !== item.supLabel
          ? `${item.subLabel} / ${item.supLabel}`
          : item.subLabel
        : item.supLabel || "";

    let doingElapsed = "";
    if (isDoing && itemIsToday && effectiveNowMins > 0) {
      let startM = item.startMins;
      for (const al of item.auditLines || []) {
        const sm = /STARTED:\s*\[[^\]]*\s+(\d{1,2}):(\d{2}):\d{2}\]/i.exec(al);
        if (sm) {
          startM = Number.parseInt(sm[1], 10) * 60 + Number.parseInt(sm[2], 10);
          break;
        }
      }
      const diff = effectiveNowMins - startM;
      if (diff >= 60) {
        const h = Math.floor(diff / 60);
        const r = diff % 60;
        doingElapsed = r > 0 ? `${h}h${r}m` : `${h}h`;
      } else if (diff >= 1) {
        doingElapsed = `${diff}m`;
      }
    }

    const embedTarget = item.hasEmbed ? extractFirstEmbedTarget(item.rawLine) : null;
    const embedOrigin = formatEmbedOriginLabel(embedTarget);
    const isOpenRing = item.status === " " || item.status === "";
    const isOneOffCal = Boolean(!isDoneLike && !isDoing && isCal && !item.isRecurring);
    // # danger-approved: compute Sub-Todo progress & expanded state for List card (DOING auto-expands)
    const subtodos = item.subtodos || [];
    const subTotal = subtodos.length;
    const subDoneCount = subtodos.filter((s) => s.done).length;
    const subAllDone = subTotal > 0 && subDoneCount === subTotal;
    const subPct = subTotal > 0 ? Math.round((subDoneCount / subTotal) * 100) : 0;
    const subExpanded = (subTotal > 0 || subtodoAddingUiId === item.uiId) && isSubtodoExpanded(item, isDoing && !isDoneLike);
    const subHideDone = Boolean(subtodoHideDoneMap[item.uiId]);
    const visibleSubs = subHideDone && subDoneCount > 0 ? subtodos.filter((s) => !s.done) : subtodos;

    return (
      <div
        key={item.uiId}
        className={`dp-list-slot ${pin?.phase === "collapsing" ? "is-exiting" : ""}`}
      >
        <div className="dp-list-slot-inner">
          <div className="dp-swipe-wrap">
            {renderSwipeTray(item, swipeOffset)}
            <div
              // # danger-approved: register both line & uiId refs for multi-day and DOING auto-focus scrolling
              ref={(el) => {
                if (el) {
                  listCardRefs.current.set(String(item.line), el);
                  listCardUiRefs.current.set(item.uiId, el);
                } else {
                  listCardRefs.current.delete(String(item.line));
                  listCardUiRefs.current.delete(item.uiId);
                }
              }}
              // # danger-approved: attach Plan B is-just-doing spring pop-out & standalone one-off CalDAV strong-reminder class
              // # danger-approved: add is-urgent class for dark List urgent card styling
              className={`dp-list-item dp-swipe-fg ${isDraggingThis ? "is-dragging" : ""} ${isDoing ? "is-doing" : ""} ${isUrgent ? "is-urgent" : ""} ${isOneOffCal ? "is-oneoff-cal" : ""} ${isJustDoing ? "is-just-doing" : ""} ${isJustDone ? "is-just-done" : ""} ${isEnter ? "is-enter" : ""} ${isInlineEditing ? "is-editing" : ""} ${isFlashed ? "dp-card-flash" : ""} ${
                isDoneLike && !isJustDone ? "is-done" : ""
              }`}
              style={swipeOffset > 0 ? { transform: `translate3d(-${swipeOffset}px, 0, 0)` } : undefined}
              onMouseDown={handleCardMouseDown}
              onPointerDown={(e) => handleSwipePointerDown(e, item)}
              onPointerMove={(e) => handleSwipePointerMove(e, item)}
              onPointerUp={(e) => handleSwipePointerEnd(e, item)}
              onPointerCancel={(e) => handleSwipePointerEnd(e, item)}
              onWheel={(e) => handleSwipeWheel(e, item)}
              onClickCapture={(e) => {
                if (Date.now() < swipeSuppressClickUntilRef.current) {
                  e.preventDefault();
                  e.stopPropagation();
                } else if (swipedUiId === item.uiId && !(e.target as Element | null)?.closest?.("button")) {
                  e.preventDefault();
                  e.stopPropagation();
                  setSwipedUiId(null);
                }
              }}
              onDoubleClick={(e) => handleCardDoubleClick(e, item)}
            >
              <div className="dp-list-main">
                {/* # danger-approved: native Obsidian alternate-checkbox rich glyph on left (no fake Star, authentic double-link badge in subtitle) */}
                <button
                  type="button"
                  // # danger-approved: add is-cal / is-pushed status modifiers for dark theme checkbox tinting
                  // # danger-approved: add is-urgent modifier for urgent triangle currentColor tinting
                  className={`dp-check-btn ${isDone ? "done" : ""} ${isDoing ? "doing" : ""} ${isOpenRing ? "is-open-ring" : ""} ${
                    isCal ? "is-cal" : ""
                  } ${isUrgent ? "is-urgent" : ""} ${isPushed ? "is-pushed" : ""} ${
                    isJustDone ? "just-done" : ""
                  } ${syncingUiIds[item.uiId] ? "is-syncing" : ""} ${listCommittedIds[item.uiId] ? "is-committed" : ""}`}
                  title={isDoneLike ? t("task.reopen") : t("task.done")}
                  disabled={Boolean(pin)}
                  onClick={() => {
                    if (pin) return;
                    if (isDoneLike) {
                      enqueueTaskMutation(item, { type: "reopen" });
                    } else {
                      enqueueTaskMutation(item, { type: "done" });
                    }
                  }}
                >
                  {isDoing ? (
                    <span className="dp-check-hover-hint">
                      <CheckGlyph size={9.5} strokeWidth={2.8} />
                    </span>
                  ) : isOpenRing ? (
                    <>
                      <ObsidianStatusGlyph status=" " size={17} />
                      <span className="dp-check-hover-hint">
                        <CheckGlyph size={9.5} strokeWidth={2.4} />
                      </span>
                    </>
                  ) : isCal ? (
                    // # danger-approved: calendar-icon click completes CalDAV tasks (projected or note-backed) with hover check hint
                    <>
                      <ObsidianStatusGlyph status={item.status} size={17} />
                      <span className="dp-check-hover-hint">
                        <CheckGlyph size={9.5} strokeWidth={2.4} />
                      </span>
                    </>
                  ) : (
                    <ObsidianStatusGlyph status={item.status} size={17} />
                  )}
                </button>

                <div className="dp-list-content">
                  {/* # danger-approved: true in-place morph inside List card (replaces title + metadata in-place with zero box underneath) */}
                  {isInlineEditing && viewMode === "list" ? (
                    renderInPlaceEditor(item, "list")
                  ) : (
                    <>
                      <div
                        className="dp-list-title dp-list-rich"
                        dangerouslySetInnerHTML={{ __html: cleanTitleHtml }}
                      />
                      <div className="dp-list-sub">
                        {isDoing && (
                          <span className="dp-doing-badge" style={{ marginRight: "2px", padding: "0 6px 0 5px", fontSize: "10.5px" }}>
                            <span className="dp-doing-badge-dot" aria-hidden="true" />
                            <span>{doingElapsed ? `DOING · ${doingElapsed}` : "DOING"}</span>
                          </span>
                        )}
                        {/* # danger-approved: crisp amber one-off CalDAV reminder pill */}
                        {isOneOffCal && (
                          <span className="dp-oneoff-badge">
                            <span className="dp-oneoff-dot" aria-hidden="true" />
                            <span>{t("cal.oneOffBadge")}</span>
                          </span>
                        )}
                        <span className="dp-list-sub-meta dp-list-time-meta">
                          <ClockMicroGlyph size={11} />
                          <span>{timeLabel}</span>
                        </span>
                        {durLabel && <span className="dp-list-sub-meta dp-list-dur-meta">{durLabel}</span>}
                        {embedOrigin && embedTarget && (
                          <button
                            type="button"
                            className="dp-list-embed-chip"
                            title={embedTarget}
                            onClick={(e) => {
                              e.stopPropagation();
                              void openNotePreview(embedTarget, item.date ? `notes/dailynotes/${item.date}.md` : undefined);
                            }}
                          >
                            <span>↗</span>
                            <span>{embedOrigin}</span>
                          </button>
                        )}
                        {/* # danger-approved: omit redundant mini calendar glyph on one-off cards since teal left glyph + One-off badge already identify it, keeping metadata on one crisp line */}
                        {isCal && !isOneOffCal && (
                          // # danger-approved: clickable calendar badge completes CalDAV task directly
                          <button
                            type="button"
                            className="dp-list-sub-meta is-cal dp-cal-meta-btn"
                            title={`${t("cal.calBadge")} · ${t("task.done")}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (pin) return;
                              enqueueTaskMutation(item, { type: "done" });
                            }}
                          >
                            <ObsidianStatusGlyph status="<" size={11} />
                          </button>
                        )}
                        {getItemTags(item).map((tg) => (
                          <button
                            key={tg}
                            type="button"
                            className={`dp-tag-chip ${selectedTag === tg ? "is-active" : ""}`}
                            title={`${t("tag.jumpTitle")}${tg}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              enterTagAggregation(tg, "list");
                            }}
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <span className="dp-tag-chip-hash" aria-hidden="true">#</span>
                            <span>{tg}</span>
                          </button>
                        ))}
                        {item.isRecurring && (
                          <span className="dp-list-sub-meta" title={t("cal.recurringBadge")}>
                            <LoopMicroGlyph size={11} />
                          </span>
                        )}
                        {/* # danger-approved: clickable Sub-Todo progress pill (expands/collapses in-card checklist) */}
                        {subTotal > 0 && (
                          <button
                            type="button"
                            className={`dp-sub-pill ${subAllDone ? "is-all-done" : ""}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSubtodoDrawer(item.uiId, subExpanded);
                            }}
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <span>{subAllDone ? `✓ ${subDoneCount}/${subTotal}` : `${subDoneCount}/${subTotal}`}</span>
                            {!subAllDone && (
                              <span className="dp-sub-mini-bar" aria-hidden="true">
                                <i style={{ width: `${subPct}%` }} />
                              </span>
                            )}
                            <span className={`dp-sub-chev ${subExpanded ? "is-open" : ""}`} aria-hidden="true">▸</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {!isInlineEditing && (
                  <div className="dp-list-actions">
                    <button
                      type="button"
                      className={`dp-list-more-btn ${isMenuOpen ? "open" : ""}`}
                      title={t("action.menu")}
                      onClick={(e) => {
                        e.stopPropagation();
                        openTaskSheet(item);
                      }}
                    >
                      ⋯
                    </button>
                  </div>
                )}
              </div>
              {/* # danger-approved: smoothly animated accordion Sub-Todo checklist + double-click in-place editing + inline quick-add */}
              {(subTotal > 0 || subtodoAddingUiId === item.uiId) && (
                <div className={`dp-sub-drawer ${subExpanded ? "is-open" : ""}`} aria-hidden={!subExpanded}>
                  <div className="dp-sub-drawer-inner">
                    <div className="dp-sublist" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                      {visibleSubs.map((sub) => {
                        const subKey = `${item.uiId}::${sub.index}`;
                        // # danger-approved: gate List sub-todo editing by viewMode === "list" so inactive pane never hijacks subEditRef
                        const isSubEditing = viewMode === "list" && editingSubKey === subKey;
                        return (
                          <div
                            key={`${item.uiId}-sub-${sub.index}-${sub.line}`}
                            className={`dp-sub-row ${isSubEditing ? "is-sub-editing" : ""}`}
                            onMouseDown={(e) => {
                              if (!isSubEditing && e.detail >= 2 && !(e.target as Element | null)?.closest?.("a, button, input, textarea")) {
                                e.preventDefault();
                              }
                            }}
                            onDoubleClick={(e) => {
                              if (!isSubEditing) openSubtodoEdit(item, sub, e);
                            }}
                          >
                            <button
                              type="button"
                              className={`dp-sub-chk ${sub.done ? "done" : ""}`}
                              aria-checked={sub.done}
                              role="checkbox"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleSubtodo(item, sub);
                              }}
                            >
                              {sub.done && <CheckGlyph size={9.5} strokeWidth={2.8} />}
                            </button>
                            {isSubEditing ? (
                              <>
                                <div
                                  className="dp-autogrow"
                                  data-replicated-value={editingSubDraft}
                                  onClick={(e) => e.stopPropagation()}
                                  onDoubleClick={(e) => e.stopPropagation()}
                                >
                                  <textarea
                                    ref={subEditRef}
                                    rows={1}
                                    className="dp-sub-edit-input"
                                    value={editingSubDraft}
                                    onChange={(e) => {
                                      setEditingSubDraft(e.target.value.replace(/\r?\n/g, " "));
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Escape") {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        closeSubtodoEdit();
                                      } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        saveSubtodoEdit(item, sub, editingSubDraft);
                                      }
                                    }}
                                  />
                                </div>
                                <button
                                  type="button"
                                  className="dp-sub-edit-btn is-save"
                                  title={`${t("task.save")} (Enter · Esc ${t("task.cancel")})`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    saveSubtodoEdit(item, sub, editingSubDraft);
                                  }}
                                >
                                  ✓
                                </button>
                              </>
                            ) : (
                              <>
                                <span
                                  className={`dp-sub-txt ${sub.done ? "done" : ""}`}
                                  dangerouslySetInnerHTML={{ __html: sub.displayHtml || escapeHtmlClient(sub.text) }}
                                />
                                <button
                                  type="button"
                                  className="dp-sub-del"
                                  title={t("sub.delete")}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteSubtodo(item, sub);
                                  }}
                                >
                                  ✕
                                </button>
                              </>
                            )}
                          </div>
                        );
                      })}
                      {subDoneCount >= 2 && subDoneCount < subTotal && (
                        <button
                          type="button"
                          className="dp-sub-collapse-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSubtodoHideDoneMap((prev) => ({ ...prev, [item.uiId]: !prev[item.uiId] }));
                          }}
                        >
                          {subHideDone ? t("sub.showDone", { n: subDoneCount }) : t("sub.hideDone", { n: subDoneCount })}
                        </button>
                      )}
                      <div className="dp-sub-add-row">
                        <span style={{ opacity: 0.65, fontSize: "12px" }}>＋</span>
                        <input
                          type="text"
                          className="dp-sub-add-input"
                          placeholder={t("sub.addPlaceholder")}
                          value={subtodoDraftMap[item.uiId] || ""}
                          autoFocus={subtodoAddingUiId === item.uiId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSubtodoDraftMap((prev) => ({ ...prev, [item.uiId]: val }));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              e.stopPropagation();
                              handleAddSubtodo(item);
                            } else if (e.key === "Escape") {
                              e.stopPropagation();
                              setSubtodoAddingUiId(null);
                              (e.currentTarget as HTMLInputElement).blur();
                            }
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {subAllDone && !isDoneLike && (
                <div className="dp-sub-alldone" onClick={(e) => e.stopPropagation()}>
                  <span>✓ {t("sub.allDoneHint", { n: subTotal })}</span>
                  <button
                    type="button"
                    className="dp-sub-alldone-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      enqueueTaskMutation(item, { type: "done" });
                    }}
                  >
                    {t("sub.completeParent")}
                  </button>
                </div>
              )}
              {/* # danger-approved: bottom popup editor removed; List editing happens directly in-place inside .dp-list-content */}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // # danger-approved: compact topbar range label (span badge lives in List dock below so menu button never clips)
  const topbarDateLabel = isRangeListActive && selectedRange
    ? formatCompactRangeLabel(selectedRange.start, selectedRange.end)
    : shortDate;
  const topbarStatDone = isRangeListActive ? listRangeModel.counts.done : (prog?.doneCount ?? 0);
  const topbarStatTotal = isRangeListActive ? listRangeModel.counts.all : (prog?.totalCount ?? 0);
  const topbarPct = topbarStatTotal > 0 ? Math.round((topbarStatDone / topbarStatTotal) * 1000) / 10 : 0;

  const refreshShortcut = useShortcutEntry("page.refresh");
  const newTaskShortcut = useShortcutEntry("dayPlanner.newTask");
  const switchViewShortcut = useShortcutEntry("dayPlanner.switchView");

  // # danger-approved: publish per-session live tab visibility to header button & consume global shortcut commands (newTask / switchView)
  useEffect(() => {
    dayPlannerRuntime.setTabVisible(sessionId, tab?.id, Boolean(tab?.visible));
    return () => {
      dayPlannerRuntime.clearTab(sessionId, tab?.id);
    };
  }, [sessionId, tab?.id, tab?.visible]);

  const openAddComposer = useCallback(
    (forceOpen = false) => {
      setShowTools(false);
      setShowCal(false);
      closeInlineEdit(true);
      const willOpen = forceOpen ? true : !showAdd;
      if (willOpen && !showAdd) {
        const liveNow = effectiveNowHhmm || plan?.nowHhmm || "09:00";
        const useTime = addTitle.trim() ? (addTime || liveNow) : liveNow;
        setAddTime(useTime);
        const wantRaw = defaultEditMode === "raw";
        setAddRawMode(wantRaw);
        if (wantRaw) {
          const mk = addStatus;
          const word = statusWordForMarker(mk);
          const dRaw = (addDur || "10").trim();
          const sup = dRaw ? ` <sup>${/[a-z]$/i.test(dRaw) ? dRaw : `${dRaw}m`}</sup>` : "";
          const prefix = `- [${mk}] ${useTime} ${word} `;
          const body = addTitle.trim();
          setAddRawText(body ? `${prefix}${body}${sup}` : `${prefix}${sup}`);
          addRawCaretRef.current = prefix.length + body.length;
        }
      }
      setShowAdd(willOpen);
      if (willOpen && defaultEditMode === "raw") {
        window.requestAnimationFrame(() => addRawRef.current?.focus());
      }
    },
    [showAdd, effectiveNowHhmm, plan?.nowHhmm, addTitle, addTime, defaultEditMode, addStatus, addDur, closeInlineEdit],
  );

  useEffect(() => {
    return dayPlannerRuntime.subscribeCommand(sessionId, (cmd) => {
      if (cmd === "openAdd") {
        openAddComposer(true);
      } else if (cmd === "switchView") {
        switchViewMode(viewMode === "timeline" ? "list" : "timeline");
      }
    });
  }, [sessionId, openAddComposer, switchViewMode, viewMode]);

  // # danger-approved: attach dpRootRef, tabIndex=-1, data-dp-dark-theme, independent Light/Dark Axis DOING data attrs, & Obsidian hover preview handlers
  return (
    <div
      ref={dpRootRef}
      tabIndex={-1}
      className="dp-root"
      data-dp-dark-theme={darkTheme}
      // # danger-approved: bind 3-way Dark List style preset attr (aura | dusk | accent)
      data-dp-list-dark-style={listDarkStyle}
      data-dp-axis-doing-light={axisDoingLight}
      data-dp-axis-doing-dark={axisDoingDark}
      data-dp-axis-light-tone={axisLightTone}
      data-dp-axis-dark-tone={axisDarkTone}
      // # danger-approved: bind Light & Dark Axis DONE/TODO tone attributes on dp-root
      onClick={handleRichClick}
      onMouseOver={handleRichMouseOver}
      onMouseOut={handleRichMouseOut}
    >
      <div className="dp-topbar">
        {/* # danger-approved: clicking topbar date pill shows range label in List multi-day mode & opens calendar popover with native Harness Tooltip */}
        <DpTooltip
          label={isRangeListActive && selectedRange ? `${selectedRange.start} ~ ${selectedRange.end}` : activeDate || t("cal.pickDate")}
          side="bottom"
          delayMs={450}
        >
          <button
            type="button"
            className="dp-top-date-pill"
            onClick={() => {
              setShowAdd(false);
              closeInlineEdit(true);
              const focusIso = (isRangeListActive && selectedRange?.start) || activeDate;
              if (!showTools) {
                setCalMode("days");
                if (focusIso) setCalCursorYm(focusIso.slice(0, 7));
                setShowCal(true);
                setShowTools(true);
              } else if (!showCal) {
                setCalMode("days");
                if (focusIso) setCalCursorYm(focusIso.slice(0, 7));
                setShowCal(true);
              } else {
                setShowTools(false);
              }
            }}
          >
            <span>{topbarDateLabel}</span>
          </button>
        </DpTooltip>

        {(prog || isRangeListActive) && (
          <DpTooltip
            label={
              isRangeListActive
                ? `${topbarStatDone}/${topbarStatTotal} (${topbarPct}%)`
                : prog
                  ? `${prog.doneCount}/${prog.totalCount} (${prog.itemsPct}%) · ${fmtDuration(prog.doneMins)}/${fmtDuration(prog.totalPlanMins)}`
                  : ""
            }
            side="bottom"
            delayMs={450}
          >
            <span
              className={`dp-top-stat ${statBumped ? "is-bumped" : ""}`}
              onClick={() => {
                setShowAdd(false);
                closeInlineEdit(true);
                setShowCal(false);
                setShowTools((v) => !v);
              }}
              style={{ cursor: "pointer" }}
            >
              {topbarStatDone}/{topbarStatTotal}
            </span>
          </DpTooltip>
        )}

        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "4px", flex: "none" }}>
          {/* # danger-approved: Plan D topbar quiet spinning refresh indicator with native Tooltip & live page.refresh shortcut */}
          <DpTooltip label={t("action.refresh")} shortcutKeys={refreshShortcut?.keys} side="bottom" delayMs={450}>
            <button
              type="button"
              className={`dp-btn dp-btn-icon dp-refresh-btn ${
                loading || rangeLoading || busyKey !== "" || Object.keys(syncingUiIds).length > 0 ? "is-syncing" : ""
              }`}
              disabled={loading && !isRangeListActive}
              aria-label={t("action.refresh")}
              aria-keyshortcuts={refreshShortcut?.aria}
              onClick={() => {
                if (isRangeListActive && selectedRange) {
                  void loadRange(selectedRange.start, selectedRange.end, true, "none", false);
                }
                void loadPlan(selectedDate || undefined, true);
              }}
            >
              <span className="dp-refresh-glyph" aria-hidden="true">↻</span>
            </button>
          </DpTooltip>

          {/* # danger-approved: sliding thumb segmented switcher for Axis / List with native Tooltip & live shortcut */}
          <DpTooltip label={t("action.switchView")} shortcutKeys={switchViewShortcut?.keys} side="bottom" delayMs={550}>
            <div className={`dp-view-seg ${viewMode === "list" ? "is-list" : "is-timeline"}`} role="tablist">
              <span className="dp-view-seg-thumb" aria-hidden="true" />
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "timeline"}
                className={`dp-view-seg-btn ${viewMode === "timeline" ? "on" : ""}`}
                onClick={() => switchViewMode("timeline")}
              >
                {t("view.timeline")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "list"}
                className={`dp-view-seg-btn ${viewMode === "list" ? "on" : ""}`}
                onClick={() => switchViewMode("list")}
              >
                {t("view.list")}
              </button>
            </div>
          </DpTooltip>

          {/* # danger-approved: New Task button wired to openAddComposer + native Tooltip with live dayPlanner.newTask shortcut */}
          <DpTooltip label={t("action.add")} shortcutKeys={newTaskShortcut?.keys} side="bottom" delayMs={450}>
            <button
              type="button"
              className={`dp-btn dp-btn-icon ${showAdd ? "dp-btn-primary" : ""}`}
              aria-label={t("action.add")}
              aria-keyshortcuts={newTaskShortcut?.aria}
              onClick={() => openAddComposer(false)}
            >
              +
            </button>
          </DpTooltip>

          <DpTooltip label={t("action.tools")} side="bottom" delayMs={450}>
            <button
              type="button"
              className={`dp-btn dp-btn-icon ${showTools ? "dp-btn-active" : ""}`}
              aria-label={t("action.tools")}
              onClick={() => {
                setShowAdd(false);
                setShowCal(false);
                closeInlineEdit(true);
                setShowTools((v) => !v);
              }}
            >
              {showTools ? "✕" : "☰"}
            </button>
          </DpTooltip>
        </div>

        {/* # danger-approved: 2px progress hairline reflects range completion when in List multi-day mode */}
        <div className="dp-top-prog-hairline">
          <div className="dp-top-prog-fill" style={{ width: `${Math.min(100, topbarPct)}%` }} />
          {hairlinePulseKey > 0 && <div key={hairlinePulseKey} className="dp-top-prog-glint" aria-hidden="true" />}
        </div>
      </div>

      {showTools && (
        <div className="dp-scrim" onClick={() => { setShowCal(false); setShowTools(false); }}>
          <div
            className="dp-dir-popover"
            onClick={(e) => {
              e.stopPropagation();
              if (showCal && !(e.target as Element | null)?.closest?.(".dp-date-picker-wrap")) {
                setShowCal(false);
                setCalMode("days");
              }
            }}
          >
            {/* # danger-approved: custom Day Planner calendar picker with drag-range support */}
            <div className="dp-date-picker-wrap">
              <div className="dp-row-full" style={{ flexWrap: "nowrap" }}>
                <button
                  type="button"
                  className="dp-btn dp-btn-icon"
                  disabled={!activeDate || loading}
                  onClick={() => stepCalendarRange(-1)}
                >
                  ◀
                </button>
                <button
                  type="button"
                  className={`dp-date-trigger ${showCal ? "open" : ""}`}
                  aria-expanded={showCal}
                  title={t("cal.pickDate")}
                  onClick={() => {
                    const focusIso = (isRangeListActive && selectedRange?.start) || activeDate;
                    if (!showCal && focusIso) {
                      setCalCursorYm(focusIso.slice(0, 7));
                      setCalMode("days");
                    }
                    setShowCal((v) => !v);
                  }}
                >
                  <span className="dp-date-trigger-main">
                    <span className="dp-date-trigger-icon">
                      <PlannerIcon size={13} />
                    </span>
                    {isRangeListActive && selectedRange ? (
                      <>
                        <span>{formatCompactRangeLabel(selectedRange.start, selectedRange.end)}</span>
                        <span className="dp-date-trigger-wk">{formatSpanLabel(activeSpanDays)}</span>
                      </>
                    ) : (
                      <>
                        <span>{activeDate ? activeDate.replace(/-/g, " / ") : "---- / -- / --"}</span>
                        {activeDateParts && (
                          <span className="dp-date-trigger-wk">
                            {`${t("cal.wkBadgePrefix")}${weekdayLabels[activeDateParts.weekdayMon0] || ""}`}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                  <span className="dp-date-trigger-caret" aria-hidden="true">▾</span>
                </button>
                <button
                  type="button"
                  className="dp-btn dp-btn-icon"
                  disabled={!activeDate || loading}
                  onClick={() => stepCalendarRange(1)}
                >
                  ▶
                </button>
                <button
                  type="button"
                  className={`dp-btn ${!selectedRange && plan?.isToday ? "dp-btn-active" : ""}`}
                  onClick={() => {
                    // # danger-approved: clicking Today clears range mode & re-anchors live NOW tracking
                    trackPausedByUserRef.current = false;
                    clearIdleRecenterTimer();
                    setSelectedRange(null);
                    if (todayStr && selectedDate !== todayStr) {
                      setSelectedDate(todayStr);
                      setCalCursorYm(todayStr.slice(0, 7));
                      setShowTools(false);
                      setShowCal(false);
                    } else {
                      setShowTools(false);
                      setShowCal(false);
                      window.requestAnimationFrame(() => {
                        recomputeDomNowTop();
                        window.requestAnimationFrame(() => {
                          scrollTimelineToNow("smooth", true);
                        });
                      });
                    }
                  }}
                >
                  {t("action.today")}
                </button>
              </div>

              {showCal && renderMiniCalendar("popover")}
            </div>

            {/* # danger-approved: redesigned dual-tab Overview / Settings panel with unified switches, Zoom pills, & Track time delay */}
            <div className="dp-tools-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={toolsTab === "overview"}
                className={`dp-tools-tab ${toolsTab === "overview" ? "on" : ""}`}
                onClick={() => setToolsTab("overview")}
              >
                {t("tools.tabOverview")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={toolsTab === "settings"}
                className={`dp-tools-tab ${toolsTab === "settings" ? "on" : ""}`}
                onClick={() => setToolsTab("settings")}
              >
                {t("tools.tabSettings")}
              </button>
              {/* # danger-approved: 3rd Sync & CalDAV settings tab */}
              <button
                type="button"
                role="tab"
                aria-selected={toolsTab === "sync"}
                className={`dp-tools-tab ${toolsTab === "sync" ? "on" : ""}`}
                onClick={() => setToolsTab("sync")}
              >
                {t("tools.tabSync")}
              </button>
            </div>

            {toolsTab === "overview" ? (
              <div className="dp-pref-stack">
                {prog && (
                  <div className="dp-dir-card">
                    <div className="dp-prog-meta">
                      <span>
                        {t("status.items")} <b>{prog.doneCount}/{prog.totalCount}</b> ({prog.itemsPct}%)
                      </span>
                      <span>
                        {t("status.time")} <b>{fmtDuration(prog.doneMins)}/{fmtDuration(prog.totalPlanMins)}</b> ({prog.timePct}%) · {t("status.eta", { t: prog.etaHhmm })}
                      </span>
                    </div>
                    <div className="dp-prog-track">
                      <div className="dp-prog-fill" style={{ width: `${Math.min(100, prog.itemsPct)}%` }} />
                    </div>
                    {plan?.current && (
                      <div
                        style={{
                          fontSize: "12px",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                        title={plan.current.displayText}
                      >
                        {/* # danger-approved: use theme-aware dp-now-label class instead of hardcoded #5eead4 */}
                        <b className="dp-now-label">{t("status.now")}:</b> {plan.current.rawTime} {plan.current.displayText}
                      </div>
                    )}
                    {plan?.next && (
                      <div
                        style={{
                          fontSize: "11.5px",
                          opacity: 0.78,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                        title={plan.next.displayText}
                      >
                        <b>{t("status.next")}:</b> {plan.next.rawTime} ({t("status.inMins", { m: plan.next.minsUntil })}) · {plan.next.displayText}
                      </div>
                    )}
                  </div>
                )}

                {/* # danger-approved: 3-tile Quick Actions with crisp stroke SVGs + unified View card (Hide Done switch & Scale pills) */}
                <div className="dp-sec-kicker">{t("tools.secActions")}</div>
                <div className="dp-action-tiles">
                  <button
                    type="button"
                    className="dp-action-tile"
                    title={t("action.reorderTime")}
                    disabled={busyKey !== ""}
                    onClick={() => {
                      setShowTools(false);
                      void runAction("reorder-time", { action: "reorder", sortBy: "time" }, "Sorted by time");
                    }}
                  >
                    <span className="dp-action-tile-ico" aria-hidden="true">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="9" />
                        <polyline points="12 7 12 12 15.5 14" />
                      </svg>
                    </span>
                    <span>{t("tools.actByTime")}</span>
                  </button>
                  <button
                    type="button"
                    className="dp-action-tile"
                    title={t("action.reorderSup")}
                    disabled={busyKey !== ""}
                    onClick={() => {
                      setShowTools(false);
                      void runAction("reorder-sup", { action: "reorder", sortBy: "sup" }, "Sorted by shortest sup");
                    }}
                  >
                    <span className="dp-action-tile-ico" aria-hidden="true">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="4" y1="7" x2="10" y2="7" />
                        <line x1="4" y1="12" x2="15" y2="12" />
                        <line x1="4" y1="17" x2="20" y2="17" />
                      </svg>
                    </span>
                    <span>{t("tools.actShortest")}</span>
                  </button>
                  <button
                    type="button"
                    className="dp-action-tile"
                    title={t("action.gatherUrgent")}
                    disabled={busyKey !== ""}
                    onClick={() => {
                      setShowTools(false);
                      void runAction("gather", { action: "gather", mark: "[!]", after: "[x]" }, "Gathered [!]");
                    }}
                  >
                    <span className="dp-action-tile-ico" aria-hidden="true">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 3v12" />
                        <path d="m8 11 4 4 4-4" />
                        <path d="M5 19h14" />
                      </svg>
                    </span>
                    <span>{t("tools.actGather")}</span>
                  </button>
                </div>

                {/* # danger-approved: keep Overview focused on Hide Done toggle; Timeline Scale moved to Settings -> Appearance */}
                <div className="dp-sec-kicker">{t("tools.secView")}</div>
                <div className="dp-pref-group">
                  <label className={`dp-switch-row ${hideDone ? "on" : ""}`} title={t("tools.hideDoneHint")}>
                    <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "8px", minWidth: 0 }}>
                      <span className="dp-switch-icon" aria-hidden="true">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                          <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                          <line x1="2" y1="2" x2="22" y2="22" />
                        </svg>
                      </span>
                      <span className="dp-switch-copy">
                        <span className="dp-switch-title">{t("action.hideDone")}</span>
                        <span className="dp-switch-sub">{t("tools.hideDoneHint")}</span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={hideDone}
                      onChange={(e) => {
                        // # danger-approved: persist hideDone to server prefs
                        const nxt = e.target.checked;
                        setHideDone(nxt);
                        writeLocal(HIDE_DONE_KEY, nxt ? "1" : "0");
                        persistPrefs({ hideDone: nxt });
                      }}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>
                </div>
              </div>
            ) : toolsTab === "settings" ? (
              /* # danger-approved: switch to 3-tab Overview / Settings / Sync popover */
              <div className="dp-pref-stack">
                <div className="dp-sec-kicker">{t("tools.secTracking")}</div>
                <div className="dp-pref-group">
                  <label className={`dp-switch-row ${autoScroll ? "on" : ""}`} title={t("tools.trackHint")}>
                    <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "8px", minWidth: 0 }}>
                      <span className="dp-switch-icon" aria-hidden="true">◎</span>
                      <span className="dp-switch-copy">
                        <span className="dp-switch-title">{t("action.trackNow")}</span>
                        <span className="dp-switch-sub">{t("tools.trackHint")}</span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={autoScroll}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAutoScroll(checked);
                        autoScrollRef.current = checked;
                        writeLocal(AUTO_SCROLL_KEY, checked ? "1" : "0");
                        persistPrefs({ autoScroll: checked });
                        if (checked) {
                          trackPausedByUserRef.current = false;
                          clearIdleRecenterTimer();
                          window.requestAnimationFrame(() => {
                            recomputeDomNowTop();
                            window.requestAnimationFrame(() => {
                              scrollTimelineToNow("smooth", true);
                            });
                          });
                        } else {
                          clearIdleRecenterTimer();
                        }
                      }}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>

                  <div className={`dp-pref-subrow ${!autoScroll ? "is-muted" : ""}`} title={t("tools.trackDelayHint")}>
                    <div className="dp-pref-subhead">
                      <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                        {t("tools.trackDelay")}
                      </span>
                      <span className="dp-switch-sub" style={{ fontSize: "10.5px" }}>
                        {t("tools.trackDelayHint")}
                      </span>
                    </div>
                    <div
                      className="dp-mode-seg"
                      style={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(5, 1fr)" }}
                      role="group"
                      aria-label={t("tools.trackDelay")}
                    >
                      {/* # danger-approved: 15s / 45s / 90s / Custom (Xm Ys) / Off selector with durable server+localStorage persistence */}
                      {TRACK_DELAY_PRESETS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className={`dp-mode-btn ${!trackCustomOpen && trackDelaySec === sec ? "on" : ""}`}
                          onClick={() => {
                            setTrackCustomOpen(false);
                            setTrackDelaySec(sec);
                            trackDelaySecRef.current = sec;
                            writeLocal(TRACK_DELAY_KEY, String(sec));
                            persistPrefs({ trackDelaySec: sec });
                            if (autoScroll && trackPausedByUserRef.current) {
                              scheduleIdleRecenter();
                            }
                          }}
                        >
                          {sec}s
                        </button>
                      ))}
                      <button
                        type="button"
                        className={`dp-mode-btn ${trackCustomOpen ? "on" : ""}`}
                        onClick={() => {
                          setTrackCustomOpen(true);
                          const m = Math.max(0, Math.min(60, Number.parseInt(customDelayMins || "0", 10) || 0));
                          const s = Math.max(0, Math.min(59, Number.parseInt(customDelaySecs || "0", 10) || 0));
                          const total = Math.max(5, Math.min(3600, m * 60 + s || 120));
                          setCustomDelayMins(String(Math.floor(total / 60)));
                          setCustomDelaySecs(String(total % 60));
                          setTrackDelaySec(total);
                          trackDelaySecRef.current = total;
                          writeLocal(TRACK_CUSTOM_KEY, String(total));
                          writeLocal(TRACK_DELAY_KEY, String(total));
                          persistPrefs({ trackDelaySec: total, trackCustomSec: total });
                          if (autoScroll && trackPausedByUserRef.current) {
                            scheduleIdleRecenter();
                          }
                        }}
                      >
                        {t("tools.trackDelayCustom")}
                      </button>
                      <button
                        type="button"
                        className={`dp-mode-btn ${!trackCustomOpen && trackDelaySec === 0 ? "on" : ""}`}
                        onClick={() => {
                          setTrackCustomOpen(false);
                          setTrackDelaySec(0);
                          trackDelaySecRef.current = 0;
                          writeLocal(TRACK_DELAY_KEY, "0");
                          persistPrefs({ trackDelaySec: 0 });
                          clearIdleRecenterTimer();
                        }}
                      >
                        {t("tools.trackDelayOff")}
                      </button>
                    </div>

                    {trackCustomOpen && (
                      <div className="dp-delay-custom-row">
                        <label className="dp-delay-num-box">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={60}
                            className="dp-delay-num-input"
                            aria-label="minutes"
                            value={customDelayMins}
                            onChange={(e) => {
                              const raw = e.target.value.replace(/[^\d]/g, "").slice(0, 2);
                              setCustomDelayMins(raw);
                              const m = Math.min(60, Number.parseInt(raw || "0", 10) || 0);
                              const s = Math.min(59, Number.parseInt(customDelaySecs || "0", 10) || 0);
                              const total = Math.min(3600, m * 60 + s);
                              if (total >= 5) {
                                setTrackDelaySec(total);
                                trackDelaySecRef.current = total;
                                writeLocal(TRACK_CUSTOM_KEY, String(total));
                                writeLocal(TRACK_DELAY_KEY, String(total));
                                persistPrefs({ trackDelaySec: total, trackCustomSec: total });
                                if (autoScroll && trackPausedByUserRef.current) scheduleIdleRecenter();
                              } else {
                                setTrackDelaySec(0);
                                trackDelaySecRef.current = 0;
                                clearIdleRecenterTimer();
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
                            }}
                            onBlur={() => {
                              const m = Math.max(0, Math.min(60, Number.parseInt(customDelayMins || "0", 10) || 0));
                              const s = Math.max(0, Math.min(59, Number.parseInt(customDelaySecs || "0", 10) || 0));
                              const total = m * 60 + s === 0 ? 5 : Math.min(3600, Math.max(5, m * 60 + s));
                              setCustomDelayMins(String(Math.floor(total / 60)));
                              setCustomDelaySecs(String(total % 60));
                              setTrackDelaySec(total);
                              trackDelaySecRef.current = total;
                              writeLocal(TRACK_CUSTOM_KEY, String(total));
                              writeLocal(TRACK_DELAY_KEY, String(total));
                              persistPrefs({ trackDelaySec: total, trackCustomSec: total });
                              if (autoScroll && trackPausedByUserRef.current) scheduleIdleRecenter();
                            }}
                          />
                          <span className="dp-delay-unit">m</span>
                        </label>
                        <label className="dp-delay-num-box">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={59}
                            className="dp-delay-num-input"
                            aria-label="seconds"
                            value={customDelaySecs}
                            onChange={(e) => {
                              const raw = e.target.value.replace(/[^\d]/g, "").slice(0, 2);
                              setCustomDelaySecs(raw);
                              const m = Math.min(60, Number.parseInt(customDelayMins || "0", 10) || 0);
                              const s = Math.min(59, Number.parseInt(raw || "0", 10) || 0);
                              const total = Math.min(3600, m * 60 + s);
                              if (total >= 5) {
                                setTrackDelaySec(total);
                                trackDelaySecRef.current = total;
                                writeLocal(TRACK_CUSTOM_KEY, String(total));
                                writeLocal(TRACK_DELAY_KEY, String(total));
                                persistPrefs({ trackDelaySec: total, trackCustomSec: total });
                                if (autoScroll && trackPausedByUserRef.current) scheduleIdleRecenter();
                              } else {
                                setTrackDelaySec(0);
                                trackDelaySecRef.current = 0;
                                clearIdleRecenterTimer();
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
                            }}
                            onBlur={() => {
                              const m = Math.max(0, Math.min(60, Number.parseInt(customDelayMins || "0", 10) || 0));
                              const s = Math.max(0, Math.min(59, Number.parseInt(customDelaySecs || "0", 10) || 0));
                              const total = m * 60 + s === 0 ? 5 : Math.min(3600, Math.max(5, m * 60 + s));
                              setCustomDelayMins(String(Math.floor(total / 60)));
                              setCustomDelaySecs(String(total % 60));
                              setTrackDelaySec(total);
                              trackDelaySecRef.current = total;
                              writeLocal(TRACK_CUSTOM_KEY, String(total));
                              writeLocal(TRACK_DELAY_KEY, String(total));
                              persistPrefs({ trackDelaySec: total, trackCustomSec: total });
                              if (autoScroll && trackPausedByUserRef.current) scheduleIdleRecenter();
                            }}
                          />
                          <span className="dp-delay-unit">s</span>
                        </label>
                        <span className="dp-delay-live-badge">
                          {trackDelaySec >= 5 ? formatTrackDelay(trackDelaySec) : "≥ 5s"}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="dp-sec-kicker">{t("tools.secEditing")}</div>
                <div className="dp-pref-group">
                  <label className={`dp-switch-row ${dblClickEdit ? "on" : ""}`} title={t("action.dblClickEditHint")}>
                    <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "8px", minWidth: 0 }}>
                      <span className="dp-switch-icon" aria-hidden="true">✎</span>
                      <span className="dp-switch-copy">
                        <span className="dp-switch-title">{t("action.dblClickEdit")}</span>
                        <span className="dp-switch-sub">{t("action.dblClickEditHint")}</span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={dblClickEdit}
                      onChange={(e) => {
                        const nxt = e.target.checked;
                        setDblClickEdit(nxt);
                        writeLocal(DBLCLICK_EDIT_KEY, nxt ? "1" : "0");
                        persistPrefs({ dblClickEdit: nxt });
                        if (!nxt) closeInlineEdit(true);
                      }}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>

                  <div className="dp-mode-row" title={t("action.defaultEditModeHint")}>
                    <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                      {t("action.defaultEditMode")}
                    </span>
                    <div className="dp-mode-seg" role="group" aria-label={t("action.defaultEditMode")}>
                      <button
                        type="button"
                        className={`dp-mode-btn ${defaultEditMode === "form" ? "on" : ""}`}
                        onClick={() => {
                          setDefaultEditMode("form");
                          writeLocal(DEFAULT_EDIT_MODE_KEY, "form");
                          persistPrefs({ defaultEditMode: "form" });
                        }}
                      >
                        {t("edit.formMode")}
                      </button>
                      <button
                        type="button"
                        className={`dp-mode-btn ${defaultEditMode === "raw" ? "on" : ""}`}
                        onClick={() => {
                          setDefaultEditMode("raw");
                          writeLocal(DEFAULT_EDIT_MODE_KEY, "raw");
                          persistPrefs({ defaultEditMode: "raw" });
                        }}
                      >
                        {t("edit.rawMode")}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="dp-sec-kicker">{t("tools.secAppearance")}</div>
                <div className="dp-pref-group">
                  {/* # danger-approved: Dark Mode theme color switcher (Plan C Obsidian Ice Blue / Plan B Mist Violet) */}
                  <div className="dp-mode-row" title={t("tools.darkThemeHint")}>
                    <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                      {t("tools.darkTheme")}
                    </span>
                    <div className="dp-mode-seg" role="group" aria-label={t("tools.darkTheme")}>
                      {DARK_THEME_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={`dp-mode-btn ${darkTheme === preset.id ? "on" : ""}`}
                          onClick={() => {
                            setDarkTheme(preset.id);
                            writeLocal(DARK_THEME_KEY, preset.id);
                            persistPrefs({ darkTheme: preset.id });
                          }}
                        >
                          {/* # danger-approved: render 3-way Dark Mode accent preset label (Blue / Violet / Classic Teal) */}
                          <span className="dp-theme-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
                          <span>
                            {preset.id === "blue"
                              ? t("tools.darkThemeBlue")
                              : preset.id === "violet"
                                ? t("tools.darkThemeViolet")
                                : t("tools.darkThemeTeal")}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* # danger-approved: 3-way Dark List style preset switcher (Aura default / Dusk / Accent) */}
                  <div className="dp-mode-row" title={t("tools.listDarkStyleHint")}>
                    <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                      {t("tools.listDarkStyle")}
                    </span>
                    <div className="dp-mode-seg" role="group" aria-label={t("tools.listDarkStyle")}>
                      {LIST_DARK_STYLE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={`dp-mode-btn ${listDarkStyle === preset.id ? "on" : ""}`}
                          onClick={() => {
                            setListDarkStyle(preset.id);
                            writeLocal(LIST_DARK_STYLE_KEY, preset.id);
                            persistPrefs({ listDarkStyle: preset.id });
                          }}
                        >
                          <span className="dp-theme-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
                          <span>
                            {preset.id === "aura"
                              ? t("tools.listDarkStyleAura")
                              : preset.id === "dusk"
                                ? t("tools.listDarkStyleDusk")
                                : t("tools.listDarkStyleAccent")}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* # danger-approved: independent 3-way Light & Dark Axis DOING style switchers (Sun Aura / Sunset Dusk / Sculpted Amber Lamp) */}
                  <div className="dp-mode-row" title={t("tools.axisDoingHint")}>
                    <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                      {t("tools.axisDoingLight")}
                    </span>
                    <div className="dp-mode-seg" role="group" aria-label={t("tools.axisDoingLight")}>
                      {AXIS_DOING_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={`dp-mode-btn ${axisDoingLight === preset.id ? "on" : ""}`}
                          onClick={() => {
                            setAxisDoingLight(preset.id);
                            writeLocal(AXIS_DOING_LIGHT_KEY, preset.id);
                            persistPrefs({ axisDoingLight: preset.id });
                          }}
                        >
                          <span className="dp-theme-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
                          <span>
                            {preset.id === "aura"
                              ? t("tools.axisDoingAura")
                              : preset.id === "dusk"
                                ? t("tools.axisDoingDusk")
                                : t("tools.axisDoingCopper")}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="dp-mode-row" title={t("tools.axisDoingHint")}>
                    <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                      {t("tools.axisDoingDark")}
                    </span>
                    <div className="dp-mode-seg" role="group" aria-label={t("tools.axisDoingDark")}>
                      {AXIS_DOING_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={`dp-mode-btn ${axisDoingDark === preset.id ? "on" : ""}`}
                          onClick={() => {
                            setAxisDoingDark(preset.id);
                            writeLocal(AXIS_DOING_DARK_KEY, preset.id);
                            persistPrefs({ axisDoingDark: preset.id });
                          }}
                        >
                          <span className="dp-theme-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
                          <span>
                            {preset.id === "aura"
                              ? t("tools.axisDoingAura")
                              : preset.id === "dusk"
                                ? t("tools.axisDoingDusk")
                                : t("tools.axisDoingCopper")}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* # danger-approved: Light Mode Axis DONE/TODO contrast preset switcher (Plan 1 Paper default + Plan 2 Mist + Plan 3 Silver + Classic rollback) */}
                  <div className="dp-mode-row" title={t("tools.axisLightToneHint")}>
                    <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                      {t("tools.axisLightTone")}
                    </span>
                    <div className="dp-mode-seg is-compact" role="group" aria-label={t("tools.axisLightTone")}>
                      {AXIS_LIGHT_TONE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={`dp-mode-btn ${axisLightTone === preset.id ? "on" : ""}`}
                          onClick={() => {
                            setAxisLightTone(preset.id);
                            writeLocal(AXIS_LIGHT_TONE_KEY, preset.id);
                            persistPrefs({ axisLightTone: preset.id });
                          }}
                        >
                          <span className="dp-theme-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
                          {/* # danger-approved: A/B/C graphite-steel Light Tone preset labels */}
                          <span>
                            {preset.id === "graphite"
                              ? t("tools.axisLightToneGraphite")
                              : preset.id === "steel"
                                ? t("tools.axisLightToneSteel")
                                : preset.id === "smoked"
                                  ? t("tools.axisLightToneSmoked")
                                  : t("tools.axisLightToneClassic")}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* # danger-approved: Dark Mode Axis DONE/TODO contrast preset switcher (Plan B Matte Slate + Rail default + instant Classic rollback) */}
                  <div className="dp-mode-row" title={t("tools.axisDarkToneHint")}>
                    <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                      {t("tools.axisDarkTone")}
                    </span>
                    <div className="dp-mode-seg" role="group" aria-label={t("tools.axisDarkTone")}>
                      {AXIS_DARK_TONE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={`dp-mode-btn ${axisDarkTone === preset.id ? "on" : ""}`}
                          onClick={() => {
                            setAxisDarkTone(preset.id);
                            writeLocal(AXIS_DARK_TONE_KEY, preset.id);
                            persistPrefs({ axisDarkTone: preset.id });
                          }}
                        >
                          <span className="dp-theme-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
                          <span>
                            {preset.id === "slate"
                              ? t("tools.axisDarkToneSlate")
                              : preset.id === "obsidian"
                                ? t("tools.axisDarkToneObsidian")
                                : t("tools.axisDarkToneClassic")}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* # danger-approved: Timeline Scale (1x-5x) housed cleanly inside Settings -> Appearance */}
                  <div className="dp-mode-row">
                    <span className="dp-switch-title" style={{ fontSize: "11.5px", fontWeight: 500 }}>
                      {t("tools.secZoom")}
                    </span>
                    <div className="dp-mode-seg" role="group" aria-label={t("tools.secZoom")}>
                      {[1, 2, 3, 4, 5].map((lv) => (
                        <button
                          key={lv}
                          type="button"
                          className={`dp-mode-btn ${zoomIdx === lv ? "on" : ""}`}
                          onClick={() => {
                            setZoom(lv);
                            writeLocal(ZOOM_KEY, String(lv));
                            persistPrefs({ zoom: lv });
                          }}
                        >
                          {lv}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className={`dp-switch-row ${globalFont ? "on" : ""}`} title={t("tools.globalFontHint")}>
                    <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "8px", minWidth: 0 }}>
                      <span className="dp-switch-icon" aria-hidden="true">Aa</span>
                      <span className="dp-switch-copy">
                        <span className="dp-switch-title">{t("action.globalFont")}</span>
                        <span className="dp-switch-sub">{t("tools.globalFontHint")}</span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={globalFont}
                      onChange={(e) => {
                        const nxt = e.target.checked;
                        setGlobalFont(nxt);
                        writeLocal(GLOBAL_FONT_KEY, nxt ? "1" : "0");
                        persistPrefs({ globalFont: nxt });
                        applyGlobalFont(nxt);
                      }}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>

                  <label className={`dp-switch-row ${doneSound ? "on" : ""}`} title={t("action.doneSoundHint")}>
                    <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "8px", minWidth: 0 }}>
                      <span className="dp-switch-icon" aria-hidden="true">♪</span>
                      <span className="dp-switch-copy">
                        <span className="dp-switch-title">{t("action.doneSound")}</span>
                        <span className="dp-switch-sub">{t("action.doneSoundHint")}</span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={doneSound}
                      onChange={(e) => {
                        const nxt = e.target.checked;
                        setDoneSound(nxt);
                        writeLocal(DONE_SOUND_KEY, nxt ? "1" : "0");
                        persistPrefs({ doneSound: nxt });
                        if (nxt) playDoneChime(doneSoundIdRef.current);
                      }}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>

                  <div className={`dp-pref-subrow ${!doneSound ? "is-muted" : ""}`}>
                    <div
                      className="dp-mode-seg"
                      style={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(4, 1fr)" }}
                      role="group"
                      aria-label="soundcn chime preset"
                    >
                      {SOUNDCN_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`dp-mode-btn ${doneSoundId === p.id ? "on" : ""}`}
                          onClick={() => {
                            setDoneSoundId(p.id);
                            writeLocal(DONE_SOUND_ID_KEY, p.id);
                            if (!doneSound) {
                              setDoneSound(true);
                              writeLocal(DONE_SOUND_KEY, "1");
                              persistPrefs({ doneSound: true, doneSoundId: p.id });
                            } else {
                              persistPrefs({ doneSoundId: p.id });
                            }
                            playDoneChime(p.id);
                          }}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* # danger-approved: decoupled Sync tab — CalDAV Reverse Reconciliation toggle + FastNoteSync + CalDAV Calendar config */
              <div className="dp-pref-stack">
                <div className="dp-sec-kicker">{t("sync.secReconcile")}</div>
                <div className="dp-pref-group">
                  <label className={`dp-switch-row ${revReconcile ? "on" : ""}`} title={t("sync.revEnableHint")}>
                    <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "8px", minWidth: 0 }}>
                      <span className="dp-switch-icon" aria-hidden="true">↺</span>
                      <span className="dp-switch-copy">
                        <span className="dp-switch-title">{t("sync.revEnable")}</span>
                        <span className="dp-switch-sub">{t("sync.revEnableHint")}</span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={revReconcile}
                      onChange={(e) => {
                        const nxt = e.target.checked;
                        setRevReconcile(nxt);
                        void saveServerIntegrations({ caldav: { reverseReconcile: nxt } }).then((r) => {
                          if (r.ok && r.config) setIntegMeta(r.config);
                        });
                      }}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>

                  <label className={`dp-switch-row ${revAllTodos ? "on" : ""} ${!revReconcile ? "is-muted" : ""}`} title={t("sync.revAllTodosHint")}>
                    <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "8px", minWidth: 0 }}>
                      <span className="dp-switch-icon" aria-hidden="true">☑</span>
                      <span className="dp-switch-copy">
                        <span className="dp-switch-title">{t("sync.revAllTodos")}</span>
                        <span className="dp-switch-sub">{t("sync.revAllTodosHint")}</span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={revAllTodos}
                      onChange={(e) => {
                        const nxt = e.target.checked;
                        setRevAllTodos(nxt);
                        void saveServerIntegrations({ caldav: { reconcileAllTodos: nxt } }).then((r) => {
                          if (r.ok && r.config) setIntegMeta(r.config);
                        });
                      }}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>

                  <div className="dp-sync-form" style={{ paddingTop: "2px" }}>
                    <button
                      type="button"
                      className="dp-btn"
                      disabled={revBusy || !caldavEnabled}
                      onClick={() => {
                        // # danger-approved: use activeDate fallback so manual reconcile works on initial today load
                        const targetDate = activeDate || selectedDate || "";
                        setRevBusy(true);
                        void runManualCaldavReconcile(targetDate)
                          .then((r) => {
                            if (r.ok) {
                              flashToast("ok", `✓ ${targetDate || "今日"} 核销 ${r.count || 0} 项（已静音 ${r.alreadyExcludedCount || 0} 项）`);
                              void loadPlan(targetDate || undefined, true);
                            } else {
                              flashToast("err", r.error || "Reconcile failed");
                            }
                          })
                          .catch((err) => flashToast("err", String(err?.message || err)))
                          .finally(() => setRevBusy(false));
                      }}
                    >
                      {revBusy ? t("sync.revRunning") : `${t("sync.revRunNow")}${activeDate ? ` (${activeDate})` : ""}`}
                    </button>
                  </div>
                </div>

                <div className="dp-sec-kicker">{t("sync.secFns")}</div>
                <div className="dp-pref-group">
                  <label className={`dp-switch-row ${fnsEnabled ? "on" : ""}`}>
                    <span className="dp-switch-title">{t("sync.fnsEnable")}</span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={fnsEnabled}
                      onChange={(e) => setFnsEnabled(e.target.checked)}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>
                  <div className={`dp-sync-form ${!fnsEnabled ? "is-muted" : ""}`}>
                    <div className="dp-sync-field">
                      <span className="dp-sync-label">{t("sync.fnsBaseUrl")}</span>
                      <input className="dp-input" value={fnsBaseUrl} onChange={(e) => setFnsBaseUrl(e.target.value)} placeholder="https://fastnote.example.com" />
                    </div>
                    <div className="dp-sync-field">
                      <span className="dp-sync-label">{t("sync.fnsFallbackUrl")}</span>
                      <input className="dp-input" value={fnsFallbackUrl} onChange={(e) => setFnsFallbackUrl(e.target.value)} placeholder="https://fastnote-fallback.example.com" />
                    </div>
                    <div className="dp-sync-grid2">
                      <div className="dp-sync-field">
                        <span className="dp-sync-label">{t("sync.fnsVault")}</span>
                        <input className="dp-input" value={fnsVault} onChange={(e) => setFnsVault(e.target.value)} placeholder="obsidian" />
                      </div>
                      <div className="dp-sync-field">
                        <span className="dp-sync-label">{t("sync.fnsDailyDir")}</span>
                        <input className="dp-input" value={fnsDailyDir} onChange={(e) => setFnsDailyDir(e.target.value)} placeholder="notes/dailynotes" />
                      </div>
                    </div>
                    <div className="dp-sync-field">
                      <span className="dp-sync-label">
                        <span>{t("sync.fnsToken")}</span>
                        {integMeta?.fastnotesync.tokenHint && (
                          <span className="dp-sync-hint-pill">{integMeta.fastnotesync.tokenHint}</span>
                        )}
                      </span>
                      <input
                        type="password"
                        className="dp-input"
                        value={fnsTokenInput}
                        onChange={(e) => setFnsTokenInput(e.target.value)}
                        placeholder={integMeta?.fastnotesync.hasEffectiveToken ? t("sync.secretKeep") : t("sync.secretEmpty")}
                        autoComplete="off"
                      />
                    </div>
                    <div className="dp-sync-actions">
                      <button
                        type="button"
                        className="dp-btn"
                        disabled={fnsTestState.busy}
                        onClick={() => {
                          setFnsTestState({ busy: true });
                          void testServerIntegration("fastnotesync", {
                            enabled: fnsEnabled,
                            baseUrl: fnsBaseUrl,
                            fallbackUrl: fnsFallbackUrl,
                            vault: fnsVault,
                            dailyNoteDir: fnsDailyDir,
                            ...(fnsTokenInput.trim() ? { token: fnsTokenInput.trim() } : {}),
                          })
                            .then((r) => {
                              setFnsTestState({
                                busy: false,
                                ok: r.ok,
                                text: r.ok
                                  ? `✓ OK (${r.latencyMs}ms) · ${r.endpoint}${r.hasTodayNote ? " · 今日日记存在" : ""}`
                                  : `✕ ${r.error || "Failed"}`,
                              });
                            })
                            .catch((err) => setFnsTestState({ busy: false, ok: false, text: `✕ ${String(err?.message || err)}` }));
                        }}
                      >
                        {fnsTestState.busy ? t("sync.testing") : t("sync.testBtn")}
                      </button>
                      {integMeta?.fastnotesync.hasCustomToken && (
                        <button
                          type="button"
                          className="dp-btn"
                          onClick={() => {
                            void saveServerIntegrations({ fastnotesync: { clearToken: true } }).then((r) => {
                              if (r.ok && r.config) setIntegMeta(r.config);
                              setFnsTokenInput("");
                            });
                          }}
                        >
                          {t("sync.clearSecret")} Token
                        </button>
                      )}
                    </div>
                    {fnsTestState.text && (
                      <div className={`dp-sync-status ${fnsTestState.ok ? "ok" : "err"}`}>{fnsTestState.text}</div>
                    )}
                  </div>
                </div>

                <div className="dp-sec-kicker">{t("sync.secCaldav")}</div>
                <div className="dp-pref-group">
                  <label className={`dp-switch-row ${caldavEnabled ? "on" : ""}`}>
                    <span className="dp-switch-title">{t("sync.caldavEnable")}</span>
                    <input
                      type="checkbox"
                      className="dp-switch-input"
                      checked={caldavEnabled}
                      onChange={(e) => setCaldavEnabled(e.target.checked)}
                    />
                    <span className="dp-switch-track" aria-hidden="true">
                      <span className="dp-switch-thumb" />
                    </span>
                  </label>
                  <div className={`dp-sync-form ${!caldavEnabled ? "is-muted" : ""}`}>
                    <div className="dp-sync-field">
                      <span className="dp-sync-label">{t("sync.caldavUrl")}</span>
                      <input className="dp-input" value={caldavUrl} onChange={(e) => setCaldavUrl(e.target.value)} placeholder="https://cal.example.com/dav/cal/" />
                    </div>
                    <div className="dp-sync-grid2">
                      <div className="dp-sync-field">
                        <span className="dp-sync-label">{t("sync.caldavUser")}</span>
                        <input className="dp-input" value={caldavUser} onChange={(e) => setCaldavUser(e.target.value)} placeholder="user@example.com" />
                      </div>
                      <div className="dp-sync-field">
                        <span className="dp-sync-label">{t("sync.caldavName")}</span>
                        <input className="dp-input" value={caldavName} onChange={(e) => setCaldavName(e.target.value)} placeholder="default" />
                      </div>
                    </div>
                    <div className="dp-sync-field">
                      <span className="dp-sync-label">
                        <span>{t("sync.caldavPass")}</span>
                        {integMeta?.caldav.passwordHint && (
                          <span className="dp-sync-hint-pill">{integMeta.caldav.passwordHint}</span>
                        )}
                      </span>
                      <input
                        type="password"
                        className="dp-input"
                        value={caldavPassInput}
                        onChange={(e) => setCaldavPassInput(e.target.value)}
                        placeholder={integMeta?.caldav.hasEffectivePassword ? t("sync.secretKeep") : t("sync.secretEmpty")}
                        autoComplete="off"
                      />
                    </div>
                    <div className="dp-sync-actions">
                      <button
                        type="button"
                        className="dp-btn"
                        disabled={calTestState.busy}
                        onClick={() => {
                          setCalTestState({ busy: true });
                          void testServerIntegration("caldav", {
                            enabled: caldavEnabled,
                            url: caldavUrl,
                            username: caldavUser,
                            calendarName: caldavName,
                            ...(caldavPassInput.trim() ? { password: caldavPassInput.trim() } : {}),
                          })
                            .then((r) => {
                              // Standalone port: an empty URL triggers server-side discovery,
                              // so surface the resolved collection and keep it saving.
                              if (r.ok && r.collectionUrl && !caldavUrl.trim()) {
                                setCaldavUrl(r.collectionUrl);
                                void saveServerIntegrations({
                                  caldav: {
                                    enabled: caldavEnabled,
                                    url: r.collectionUrl,
                                    username: caldavUser,
                                    calendarName: r.calendarName || caldavName,
                                  },
                                }).then((saved) => {
                                  if (saved.ok && saved.config) setIntegMeta(saved.config);
                                });
                              }
                              setCalTestState({
                                busy: false,
                                ok: r.ok,
                                text: r.ok
                                  ? `✓ OK (${r.latencyMs}ms) · ${r.eventCount} events${r.collectionUrl ? ` · ${r.collectionUrl}` : ""}`
                                  : `✕ ${r.error || "Failed"}`,
                              });
                            })
                            .catch((err) => setCalTestState({ busy: false, ok: false, text: `✕ ${String(err?.message || err)}` }));
                        }}
                      >
                        {calTestState.busy ? t("sync.testing") : t("sync.testBtn")}
                      </button>
                      {integMeta?.caldav.hasCustomPassword && (
                        <button
                          type="button"
                          className="dp-btn"
                          onClick={() => {
                            void saveServerIntegrations({ caldav: { clearPassword: true } }).then((r) => {
                              if (r.ok && r.config) setIntegMeta(r.config);
                              setCaldavPassInput("");
                            });
                          }}
                        >
                          {t("sync.clearSecret")}
                        </button>
                      )}
                    </div>
                    {calTestState.text && (
                      <div className={`dp-sync-status ${calTestState.ok ? "ok" : "err"}`}>{calTestState.text}</div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="dp-btn primary"
                  disabled={syncSaving}
                  onClick={() => {
                    setSyncSaving(true);
                    void saveServerIntegrations({
                      fastnotesync: {
                        enabled: fnsEnabled,
                        baseUrl: fnsBaseUrl,
                        fallbackUrl: fnsFallbackUrl,
                        vault: fnsVault,
                        dailyNoteDir: fnsDailyDir,
                        ...(fnsTokenInput.trim() ? { token: fnsTokenInput.trim() } : {}),
                      },
                      caldav: {
                        enabled: caldavEnabled,
                        url: caldavUrl,
                        username: caldavUser,
                        calendarName: caldavName,
                        reverseReconcile: revReconcile,
                        reconcileAllTodos: revAllTodos,
                        ...(caldavPassInput.trim() ? { password: caldavPassInput.trim() } : {}),
                      },
                    })
                      .then((r) => {
                        if (r.ok && r.config) {
                          setIntegMeta(r.config);
                          setFnsTokenInput("");
                          setCaldavPassInput("");
                          flashToast("ok", t("sync.savedToast"));
                          void loadPlan(selectedDate, true);
                        } else {
                          flashToast("err", r.error || "Save failed");
                        }
                      })
                      .catch((err) => flashToast("err", String(err?.message || err)))
                      .finally(() => setSyncSaving(false));
                  }}
                >
                  {syncSaving ? t("sync.saving") : t("sync.saveBtn")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* # danger-approved: Add Task popover supports live DOING/DONE sync in Raw mode & 3-way TODO/DOING/Push selector in Form mode */}
      {showAdd && (() => {
        const buildAddRawFromForm = (titleVal: string, timeVal: string, durVal: string, statusVal: " " | "/" | ">") => {
          const mk = statusVal;
          const word = statusWordForMarker(mk);
          const tm = (timeVal || effectiveNowHhmm || plan?.nowHhmm || "09:00").trim();
          const dRaw = (durVal || "").trim();
          const sup = dRaw ? ` <sup>${/[a-z]$/i.test(dRaw) ? dRaw : `${dRaw}m`}</sup>` : "";
          const prefix = `- [${mk}] ${tm} ${word} `;
          const body = titleVal.trim();
          return {
            text: body ? `${prefix}${body}${sup}` : `${prefix}${sup}`,
            caret: prefix.length + body.length,
          };
        };

        const submitAddTask = () => {
          if (addRawMode) {
            const raw = normalizeRawTaskLine(addRawText);
            const strippedBody = raw
              .replace(/^-\s*\[[^\]]\]\s*/, "")
              .replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*/, "")
              .replace(/^(?:TODO|DOING|DONE)\s+/i, "")
              .replace(/<(?:sup|sub)>[\s\S]*?<\/(?:sup|sub)>/gi, "")
              .trim();
            if (!strippedBody) {
              flashToast("err", t("add.emptyBody"));
              addRawRef.current?.focus();
              return;
            }
            // Remember Push [>] and duration preference; reset ephemeral DOING [/] back to TODO [ ] for next task
            const mkMatch = /^-\s*\[(.)\]/.exec(raw);
            if (mkMatch) setAddStatus(mkMatch[1] === ">" ? ">" : " ");
            const supMatch = /<sup>\s*(\d+)\s*m\s*<\/sup>/i.exec(raw);
            if (supMatch) setAddDur(supMatch[1]);

            void runAction(
              "add",
              { action: "add", rawLine: raw },
              /^-\s*\[\/\]/.test(raw) ? "Started DOING" : "Added",
            ).then((ok) => {
              if (ok) {
                setAddTitle("");
                setAddRawText("");
                setShowAdd(false);
              }
            });
            return;
          }
          if (!addTitle.trim()) {
            flashToast("err", t("add.emptyBody"));
            return;
          }
          const isDoingForm = addStatus === "/" || /^DOING\s+/i.test(addTitle.trim());
          void runAction(
            "add",
            {
              action: "add",
              title: addTitle.trim(),
              time: addTime.trim() || undefined,
              duration: addDur ? Number(addDur) : undefined,
              push: addStatus === ">",
              doing: isDoingForm,
            },
            isDoingForm ? "Started DOING" : "Added",
          ).then((ok) => {
            if (ok) {
              setAddTitle("");
              setAddRawText("");
              if (addStatus === "/") setAddStatus(" ");
              setShowAdd(false);
            }
          });
        };

        return (
        <div className="dp-scrim" onClick={() => setShowAdd(false)}>
        <form
          className="dp-form-card"
          onClick={(e) => e.stopPropagation()}
          onSubmit={(e) => {
            e.preventDefault();
            submitAddTask();
          }}
        >
          <div className="dp-inline-head" style={{ marginBottom: "1px" }}>
            <span className="dp-inline-badge">✚ {t("add.header")}</span>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <div className="dp-seg">
                <button
                  type="button"
                  className={`dp-seg-btn ${!addRawMode ? "on" : ""}`}
                  onClick={() => {
                    if (!addRawMode) return;
                    const parsed = parseLineToDraft(addRawText);
                    if (parsed.ok) {
                      setAddTitle(parsed.body);
                      if (parsed.time) setAddTime(parsed.time);
                      const dm = /^(\d+)\s*m?$/i.exec(parsed.sup.trim());
                      if (dm) setAddDur(dm[1]);
                      setAddStatus(parsed.status === "/" ? "/" : parsed.status === ">" ? ">" : " ");
                    }
                    setAddRawMode(false);
                  }}
                >
                  {t("edit.formMode")}
                </button>
                <button
                  type="button"
                  className={`dp-seg-btn ${addRawMode ? "on" : ""}`}
                  onClick={() => {
                    if (addRawMode) return;
                    const built = buildAddRawFromForm(addTitle, addTime, addDur, addStatus);
                    setAddRawText(built.text);
                    addRawCaretRef.current = built.caret;
                    setAddRawMode(true);
                  }}
                >
                  {t("edit.rawMode")}
                </button>
              </div>
              <button
                type="button"
                className="dp-btn dp-btn-icon"
                style={{ width: "22px", height: "22px" }}
                title={t("task.cancel")}
                onClick={() => setShowAdd(false)}
              >
                ✕
              </button>
            </div>
          </div>

          {addRawMode ? (
            <>
              {/* # danger-approved: live bidirectional sync between DOING/DONE keywords and [/]/[x] markers in New Task Raw mode */}
              <textarea
                ref={addRawRef}
                rows={2}
                className="dp-inline-textarea is-raw"
                placeholder={t("edit.rawPlaceholder")}
                value={addRawText}
                onChange={(e) => {
                  const el = e.currentTarget;
                  const synced = syncRawStatusWithMarker(addRawText, e.target.value, el.selectionStart);
                  setAddRawText(synced.text);
                  if (synced.text !== e.target.value && synced.caret !== null) {
                    const pos = synced.caret;
                    window.requestAnimationFrame(() => {
                      if (addRawRef.current) {
                        addRawRef.current.setSelectionRange(pos, pos);
                      }
                    });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setShowAdd(false);
                  } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submitAddTask();
                  }
                }}
              />
              <div className="dp-inline-foot">
                <span className="dp-inline-hint">{t("add.rawHint")}</span>
                <button type="submit" className="dp-btn dp-btn-primary dp-btn-xs">
                  {busyKey === "add" ? "…" : t("add.submit")}
                </button>
              </div>
            </>
          ) : (
            <>
              <input
                type="text"
                className="dp-input"
                placeholder={t("add.titlePlaceholder")}
                value={addTitle}
                onChange={(e) => setAddTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setShowAdd(false);
                  }
                }}
                autoFocus
              />
              <div className="dp-form-row">
                <label style={{ fontSize: "11px" }}>
                  {t("add.time")}{" "}
                  <input
                    type="time"
                    className="dp-date-input"
                    style={{ width: "84px", minWidth: "84px" }}
                    value={addTime}
                    onChange={(e) => setAddTime(e.target.value)}
                  />
                </label>
                <label style={{ fontSize: "11px" }}>
                  {t("add.dur")}{" "}
                  <input
                    type="number"
                    min={1}
                    max={720}
                    className="dp-date-input"
                    style={{ width: "54px", minWidth: "54px" }}
                    value={addDur}
                    onChange={(e) => setAddDur(e.target.value)}
                  />
                </label>
                <div className="dp-seg" role="group" aria-label="task status">
                  <button
                    type="button"
                    className={`dp-seg-btn ${addStatus === " " ? "on" : ""}`}
                    onClick={() => setAddStatus(" ")}
                  >
                    TODO
                  </button>
                  <button
                    type="button"
                    className={`dp-seg-btn ${addStatus === "/" ? "on" : ""}`}
                    onClick={() => setAddStatus("/")}
                  >
                    DOING
                  </button>
                  <button
                    type="button"
                    className={`dp-seg-btn ${addStatus === ">" ? "on" : ""}`}
                    onClick={() => setAddStatus(">")}
                  >
                    [&gt;]
                  </button>
                </div>
                <button type="submit" className="dp-btn dp-btn-primary dp-btn-xs" style={{ marginLeft: "auto" }}>
                  {busyKey === "add" ? "…" : t("add.submit")}
                </button>
              </div>
            </>
          )}
        </form>
        </div>
        );
      })()}

      {/* # danger-approved: refined toast markup with dp-toast-text and dp-toast-close */}
      {toast && (
        <div className={`dp-toast ${toast.kind}`} role="status" aria-live="polite">
          <span className="dp-toast-text">{toast.text}</span>
          <button
            type="button"
            className="dp-toast-close"
            aria-label="Close"
            onClick={() => setToast(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* # danger-approved: always keep dual-pane Axis/List stage mounted so future CalDAV-only days & multi-day List ranges never flash or unmount */}
      <div
        className="dp-main-area"
        onClick={() => {
          if (showTools) setShowTools(false);
          if (swipedUiId && Date.now() >= swipeSuppressClickUntilRef.current) setSwipedUiId(null);
        }}
      >
        {!plan && !rangeData && loading && (
          <div style={{ padding: "24px", textAlign: "center", opacity: 0.65 }}>Loading…</div>
        )}

        {(plan || rangeData) && (
          <div className="dp-view-stage">
            {/* # danger-approved: floating 1-click jump-to-now pill with direction-aware palette (hidden while Hide Done is enabled) */}
            {viewMode === "timeline" && !hideDone && plan?.exists && plan.isToday && domNowTop > 0 && offNowDir && (
              <button
                type="button"
                className={`dp-jump-now-btn is-dir-${offNowDir} ${toast ? "has-toast" : ""}`}
                title={t("action.jumpNow")}
                onClick={(e) => {
                  e.stopPropagation();
                  scrollTimelineToNow("smooth", true);
                }}
              >
                <span className="dp-jump-now-dot" aria-hidden="true" />
                <span>{effectiveNowHhmm}</span>
                <span aria-hidden="true">{offNowDir === "up" ? "↑" : "↓"}</span>
              </button>
            )}
            <div className={`dp-views-track ${viewMode === "list" ? "is-list" : "is-timeline"}`}>
              <div
                ref={timelineScrollRef}
                className={`dp-scroll dp-view-pane dp-pane-timeline ${viewMode === "timeline" ? "is-active" : "is-inactive"}`}
                aria-hidden={viewMode !== "timeline"}
              >
                {!plan?.exists ? (
                  <div style={{ padding: "36px 16px", textAlign: "center", color: "rgba(255,255,255,0.88)" }}>
                    <div style={{ fontSize: "14px", marginBottom: "10px" }}>{t("empty.noNote")}</div>
                    {plan && (plan.items?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        className="dp-btn"
                        style={{ color: "#ffffff", borderColor: "rgba(255,255,255,0.45)", background: "rgba(255,255,255,0.14)" }}
                        onClick={() => switchViewMode("list")}
                      >
                        {t("view.list")} →
                      </button>
                    )}
                  </div>
                ) : (
                <div
                  ref={timelineWrapRef}
                  className={`dp-timeline-wrap ${timelineLayout.rows.some((r) => r.item.isEnd) ? "has-end" : ""}`}
                  style={{ "--dp-line-color": colorRamp.scheme.lineColor, "--dp-now-color": colorRamp.scheme.nowLineColor } as React.CSSProperties}
                >
                  <div
                    className="dp-aside"
                    style={{
                      top: `${timelineLayout.meterTop}px`,
                      backgroundImage: `url("${ASIDE_TICKS[zoomIdx] || ASIDE_TICKS[4]}")`,
                    }}
                  >
                    <div className="dp-aside-line">
                      {/* # danger-approved: bind asideFilledRef & read live domNowTopRef so direct DOM sync never snaps back on unrelated renders */}
                      <div
                        ref={asideFilledRef}
                        className="dp-aside-filled"
                        style={{ height: `${Math.max(0, (domNowTopRef.current || domNowTop) - timelineLayout.meterTop)}px` }}
                      />
                    </div>
                  </div>

                  {/* # danger-approved: Plan E localized 4px axis spine filament & concentric bead commit ripple */}
                  {spinePulses.map((p) => (
                    <React.Fragment key={p.id}>
                      <div
                        className={`dp-spine-commit-beam ${p.tone === "amber" ? "is-amber" : ""}`}
                        style={{ top: `${p.y}px` }}
                        aria-hidden="true"
                      />
                      <div
                        className={`dp-bead-commit-ripple ${p.tone === "amber" ? "is-amber" : ""}`}
                        style={{ top: `${p.y}px` }}
                        aria-hidden="true"
                      />
                    </React.Fragment>
                  ))}

                  {plan.isToday && (
                    /* # danger-approved: read live domNowTopRef so direct ResizeObserver DOM sync stays glitch-free */
                    <div ref={nowLineRef} className="dp-now-line" style={{ top: `${domNowTopRef.current || domNowTop}px` }}>
                      <span className="dp-now-pill">{effectiveNowHhmm}</span>
                    </div>
                  )}

                  {/* # danger-approved: smooth timeline & list completion choreography + stage focus dimming when DOING is active */}
                  <div
                    ref={eventsRef}
                    className={`dp-events ${timelineLayout.rows.some((r) => r.item.status === "/" && !r.item.isEnd) ? "has-doing" : ""}`}
                  >
                    {(() => {
                      if (itemRefs.current.length > timelineLayout.rows.length) {
                        itemRefs.current.length = timelineLayout.rows.length;
                      }
                      return null;
                    })()}
                    {timelineLayout.rows.length === 0 ? (
                      <div style={{ padding: "32px 16px", textAlign: "center", opacity: 0.7 }}>{t("empty.noTasks")}</div>
                    ) : (
                      timelineLayout.rows.map(({ item, height, isShort }, idx) => {
                        const bg = colorRamp.colors[idx] || colorRamp.scheme.begin;
                        const hoverBg = colorRamp.hoverColors[idx] || colorRamp.scheme.hoverBegin;
                        const isDone = item.status === "x" || item.status === "-";
                        const isDoing = item.status === "/";
                        const isMenuOpen = activeTask?.uiId === item.uiId;
                        const isFlashed = Boolean(flashKey && (item.displayText.includes(flashKey) || item.rawLine.includes(flashKey)));
                        const pin = exitingPins[item.uiId];
                        const isJustDone = Boolean(justDoneIds[item.uiId]);
                        const isInlineEditing = expandedUiId === item.uiId;
                        const isDraggingThis = swipeDrag?.uiId === item.uiId;
                        // # danger-approved: preserve full/preview child DOM across collapse so Frame 0 never snaps away items or flashes "+N more" mid-close
                        const tlSubs = item.subtodos || [];
                        const tlSubTotal = tlSubs.length;
                        const tlSubDone = tlSubs.filter((s) => s.done).length;
                        const tlSubExplicit = Object.prototype.hasOwnProperty.call(subtodoOpenMap, item.uiId)
                          ? Boolean(subtodoOpenMap[item.uiId])
                          : null;
                        const tlSubOpen =
                          !item.isEnd &&
                          (subtodoAddingUiId === item.uiId ||
                            (tlSubTotal > 0 && (tlSubExplicit !== null ? tlSubExplicit : height >= 84 || isDoing)));
                        const tlSubWantFull = tlSubExplicit === true || subtodoAddingUiId === item.uiId;
                        if (tlSubWantFull) {
                          tlSubFullModeRef.current[item.uiId] = true;
                        } else if (tlSubExplicit === null) {
                          tlSubFullModeRef.current[item.uiId] = false;
                        }
                        const tlSubRenderFull = tlSubWantFull || (tlSubExplicit === false && Boolean(tlSubFullModeRef.current[item.uiId]));
                        const tlVisibleSubs = tlSubRenderFull ? tlSubs : tlSubs.slice(0, 4);
                        const tlHiddenCount = Math.max(0, tlSubTotal - tlVisibleSubs.length);
                        const swipeOffset = isDraggingThis
                          ? swipeDrag!.offset
                          : swipedUiId === item.uiId && !isInlineEditing
                            ? SWIPE_REVEAL_PX
                            : 0;
                        return (
                          <div
                            key={item.uiId}
                            className={`dp-tl-slot ${pin?.phase === "collapsing" ? "is-exiting" : ""}`}
                          >
                            <div className="dp-tl-slot-inner">
                              {/* # danger-approved: pass card ramp --dp-ev-bg, is-done-tl, & is-doing-tl onto swipe wrapper */}
                              <div
                                className={`dp-swipe-wrap is-tl ${isDone && !item.isEnd ? "is-done-tl" : ""} ${isDoing && !item.isEnd ? "is-doing-tl" : ""}`}
                                style={{ "--dp-ev-bg": bg } as React.CSSProperties}
                              >
                                {renderSwipeTray(item, swipeOffset)}
                                <div
                                  ref={(el) => {
                                    itemRefs.current[idx] = el;
                                  }}
                                  // # danger-approved: add is-end-tl, is-doing-tl, has-sub-open, & standalone one-off CalDAV strong-reminder ribbon on Axis
                                  className={`dp-tl-item dp-swipe-fg ${item.isEnd ? "is-end-tl" : ""} ${isDraggingThis ? "is-dragging" : ""} ${isShort ? "short" : ""} ${isDone ? "is-done-tl" : ""} ${isDoing ? "is-doing-tl" : ""} ${tlSubOpen ? "has-sub-open" : ""} ${!isDone && !isDoing && !item.isEnd && item.hasCaldav && !item.isRecurring ? "is-oneoff-cal" : ""} ${isInlineEditing ? "is-editing" : ""} ${isFlashed ? "dp-card-flash" : ""}`}
                                  style={
                                    {
                                      minHeight: `${height}px`,
                                      "--dp-ev-bg": bg,
                                      "--dp-ev-hover": hoverBg,
                                      "--dp-ev-fg": colorRamp.scheme.textColor,
                                      /* # danger-approved: slide card left to reveal right-side DOING button */
                                      transform: swipeOffset > 0 ? `translate3d(-${swipeOffset}px, 0, 0)` : undefined,
                                    } as React.CSSProperties
                                  }
                                  onMouseDown={handleCardMouseDown}
                                  onPointerDown={(e) => handleSwipePointerDown(e, item)}
                                  onPointerMove={(e) => handleSwipePointerMove(e, item)}
                                  onPointerUp={(e) => handleSwipePointerEnd(e, item)}
                                  onPointerCancel={(e) => handleSwipePointerEnd(e, item)}
                                  onWheel={(e) => handleSwipeWheel(e, item)}
                                  onClickCapture={(e) => {
                                    if (Date.now() < swipeSuppressClickUntilRef.current) {
                                      e.preventDefault();
                                      e.stopPropagation();
                                    } else if (swipedUiId === item.uiId && !(e.target as Element | null)?.closest?.("button")) {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setSwipedUiId(null);
                                    }
                                  }}
                                  onDoubleClick={(e) => handleCardDoubleClick(e, item)}
                                >
                                {!item.isEnd && !isInlineEditing && (
                                  <button
                                    type="button"
                                    className={`dp-tl-more-btn ${isMenuOpen ? "open" : ""}`}
                                    title={t("action.menu")}
                                    onClick={() => openTaskSheet(item)}
                                  >
                                    ⋯
                                  </button>
                                )}
                                <div className="dp-tl-contents">
                                  {/* # danger-approved: bind bead ref for Plan E commit coordinates & Plan D is-syncing halo */}
                                  <div
                                    ref={(el) => {
                                      if (el) dotRefs.current.set(item.uiId, el);
                                      else dotRefs.current.delete(item.uiId);
                                    }}
                                    // # danger-approved: add unlit matte CalDAV spine geometry (hollow ring for recurring, matte diamond for one-off); DOING & DONE stay untouched
                                    className={`dp-tl-dot ${isDoing ? "dot-doing" : ""} ${isDoing || timelineLayout.activeIdx === idx || item.isCurrent ? "dot-active" : ""} ${
                                      isDone ? "dot-done" : ""
                                    } ${!isDone && !isDoing && !item.isEnd && item.hasCaldav ? (item.isRecurring ? "dot-cal-loop" : "dot-cal-oneoff") : ""} ${isJustDone ? "just-done" : ""} ${syncingUiIds[item.uiId] ? "is-syncing" : ""}`}
                                    title={isDone ? t("task.reopen") : t("task.done")}
                                    onClick={() => {
                                      if (item.isEnd || pin) return;
                                      if (isDone) {
                                        enqueueTaskMutation(item, { type: "reopen" });
                                      } else {
                                        enqueueTaskMutation(item, { type: "done" });
                                      }
                                    }}
                                  >
                                    {/* # danger-approved: crisp balanced checkmark inside 14px border-box DONE circle */}
                                    {isDone && <CheckGlyph size={9} strokeWidth={2.7} />}
                                  </div>
                                  <div className="dp-ei-item">
                                    {/* # danger-approved: true in-place morph on Axis (replaces clock/badges/copy in-place with zero box underneath) */}
                                    {isInlineEditing && viewMode === "timeline" ? (
                                      renderInPlaceEditor(item, "axis")
                                    ) : (
                                      <>
                                        {/* # danger-approved: render large original-style start clock, compact -HH:MM suffix, & live warm-cream DOING · Xm badge */}
                                        <span className="dp-ei-title">{item.rawTime}</span>
                                        {item.endTime && !item.isEnd && (
                                          <span className="dp-ei-endtime">-{item.endTime}</span>
                                        )}
                                        {/* # danger-approved: clickable Axis section/tag buttons jumping directly into List Tag Aggregation */}
                                        {!item.isEnd &&
                                          getItemTags(item).map((tg) => (
                                            <button
                                              key={tg}
                                              type="button"
                                              className="dp-sec-tag"
                                              title={`${t("tag.jumpTitle")}${tg}`}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                enterTagAggregation(tg, "timeline");
                                              }}
                                              onDoubleClick={(e) => e.stopPropagation()}
                                            >
                                              {tg}
                                            </button>
                                          ))}
                                        {isDoing && !item.isEnd && (() => {
                                          let elapsed = "";
                                          if (plan?.isToday && effectiveNowMins > 0) {
                                            let startM = item.startMins;
                                            for (const al of item.auditLines || []) {
                                              const sm = /STARTED:\s*\[[^\]]*\s+(\d{1,2}):(\d{2}):\d{2}\]/i.exec(al);
                                              if (sm) {
                                                startM = Number.parseInt(sm[1], 10) * 60 + Number.parseInt(sm[2], 10);
                                                break;
                                              }
                                            }
                                            const diff = effectiveNowMins - startM;
                                            if (diff >= 60) {
                                              const h = Math.floor(diff / 60);
                                              const r = diff % 60;
                                              elapsed = r > 0 ? `${h}h${r}m` : `${h}h`;
                                            } else if (diff >= 1) {
                                              elapsed = `${diff}m`;
                                            }
                                          }
                                          return (
                                            <span className="dp-doing-badge">
                                              <span className="dp-doing-badge-dot" aria-hidden="true" />
                                              <span>{elapsed ? `DOING · ${elapsed}` : "DOING"}</span>
                                            </span>
                                          );
                                        })()}
                                        {/* # danger-approved: calm unlit CalDAV micro-signifiers on Axis (monochrome bell chip for one-off, loop glyph for recurring) + strip garish 📅 July-17 emoji from Axis copy */}
                                        {!isDone && !isDoing && !item.isEnd && item.hasCaldav && !item.isRecurring && (
                                          <span className="dp-tl-cal-chip" title={t("cal.oneOffBadge")}>
                                            <svg width="9.5" height="9.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                                              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                                            </svg>
                                            <span>{t("cal.axisOneOff")}</span>
                                          </span>
                                        )}
                                        {!isDone && !isDoing && !item.isEnd && item.hasCaldav && item.isRecurring && (
                                          <span className="dp-tl-loop-glyph" title={t("cal.recurringBadge")}>
                                            <LoopMicroGlyph size={11} />
                                          </span>
                                        )}
                                        <span
                                          className="dp-ei-copy"
                                          dangerouslySetInnerHTML={{
                                            __html: (() => {
                                              // # danger-approved: wrap leading TODO/DOING/DONE status token as invisible double-click hit target for direct status caret placement
                                              let html = isDoing && !item.isEnd ? item.displayHtml.replace(/^\s*DOING\b\s*/i, "") : item.displayHtml;
                                              if (item.hasCaldav && !item.isEnd) {
                                                html = html.replace(/(?:📅|📆)\uFE0E?\s*/gu, "");
                                              }
                                              if (!isDoing && !item.isEnd) {
                                                html = html.replace(
                                                  /^(\s*(?:<sub>[\s\S]*?<\/sub>\s*)?)(TODO|DOING|DONE)\b/i,
                                                  '$1<span class="dp-status-word">$2</span>',
                                                );
                                              }
                                              return html;
                                            })(),
                                          }}
                                        />
                                        {/* # danger-approved: S3 clickable frosted-glass Timeline Sub-Todo progress capsule & flush STFangsong branch checklist */}
                                        {!item.isEnd && tlSubTotal > 0 && (
                                          <button
                                            type="button"
                                            className={`dp-tl-sub-badge ${tlSubDone === tlSubTotal ? "is-all-done" : ""}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              toggleSubtodoDrawer(item.uiId, tlSubOpen);
                                            }}
                                            onDoubleClick={(e) => e.stopPropagation()}
                                          >
                                            <span>{tlSubDone === tlSubTotal ? `✓ ${tlSubDone}/${tlSubTotal}` : `${tlSubDone}/${tlSubTotal}`}</span>
                                            {tlSubDone < tlSubTotal && (
                                              <span className="dp-tl-sub-mbar" aria-hidden="true">
                                                <i style={{ width: `${Math.round((tlSubDone / tlSubTotal) * 100)}%` }} />
                                              </span>
                                            )}
                                            <span className={`dp-sub-chev ${tlSubOpen ? "is-open" : ""}`} aria-hidden="true">▸</span>
                                          </button>
                                        )}
                                      </>
                                    )}
                                    {/* # danger-approved: smoothly animated Axis Sub-Todo accordion + double-click in-place editing (checkbox click toggles; text double-click edits) */}
                                    {!item.isEnd && (tlSubTotal > 0 || subtodoAddingUiId === item.uiId) && (
                                      <div className={`dp-sub-drawer is-axis ${tlSubOpen ? "is-open" : ""}`} aria-hidden={!tlSubOpen}>
                                        <div className="dp-sub-drawer-inner">
                                          <div className="dp-tl-sublist" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                                            {tlVisibleSubs.map((sub) => {
                                              const subKey = `${item.uiId}::${sub.index}`;
                                              // # danger-approved: gate Axis sub-todo editing by viewMode === "timeline" so hidden List pane never steals subEditRef/focus
                                              const isSubEditing = viewMode === "timeline" && editingSubKey === subKey;
                                              return (
                                                <div
                                                  key={`${item.uiId}-tlsub-${sub.index}-${sub.line}`}
                                                  className={`dp-tl-sub-row ${isSubEditing ? "is-sub-editing" : ""}`}
                                                  onMouseDown={(e) => {
                                                    if (!isSubEditing && e.detail >= 2 && !(e.target as Element | null)?.closest?.("a, button, input, textarea")) {
                                                      e.preventDefault();
                                                    }
                                                  }}
                                                  onDoubleClick={(e) => {
                                                    if (!isSubEditing) openSubtodoEdit(item, sub, e);
                                                  }}
                                                >
                                                  <button
                                                    type="button"
                                                    className={`dp-tl-sub-chk ${sub.done ? "done" : ""}`}
                                                    aria-checked={sub.done}
                                                    role="checkbox"
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      handleToggleSubtodo(item, sub);
                                                    }}
                                                  >
                                                    {sub.done && <CheckGlyph size={8.5} strokeWidth={2.8} />}
                                                  </button>
                                                  {isSubEditing ? (
                                                    <>
                                                      <div
                                                        className="dp-autogrow"
                                                        data-replicated-value={editingSubDraft}
                                                        onClick={(e) => e.stopPropagation()}
                                                        onDoubleClick={(e) => e.stopPropagation()}
                                                      >
                                                        <textarea
                                                          ref={subEditRef}
                                                          rows={1}
                                                          className="dp-sub-edit-input"
                                                          value={editingSubDraft}
                                                          onChange={(e) => {
                                                            setEditingSubDraft(e.target.value.replace(/\r?\n/g, " "));
                                                          }}
                                                          onKeyDown={(e) => {
                                                            if (e.key === "Escape") {
                                                              e.preventDefault();
                                                              e.stopPropagation();
                                                              closeSubtodoEdit();
                                                            } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                                                              e.preventDefault();
                                                              e.stopPropagation();
                                                              saveSubtodoEdit(item, sub, editingSubDraft);
                                                            }
                                                          }}
                                                        />
                                                      </div>
                                                      <button
                                                        type="button"
                                                        className="dp-sub-edit-btn is-save"
                                                        style={{ marginTop: "2px" }}
                                                        title={`${t("task.save")} (Enter · Esc ${t("task.cancel")})`}
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          saveSubtodoEdit(item, sub, editingSubDraft);
                                                        }}
                                                      >
                                                        ✓
                                                      </button>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <span
                                                        className={`dp-tl-sub-txt ${sub.done ? "done" : ""}`}
                                                        dangerouslySetInnerHTML={{ __html: sub.displayHtml || escapeHtmlClient(sub.text) }}
                                                      />
                                                      <button
                                                        type="button"
                                                        className="dp-tl-sub-del"
                                                        title={t("sub.delete")}
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          handleDeleteSubtodo(item, sub);
                                                        }}
                                                      >
                                                        ✕
                                                      </button>
                                                    </>
                                                  )}
                                                </div>
                                              );
                                            })}
                                            {tlHiddenCount > 0 && (
                                              <button
                                                type="button"
                                                className="dp-tl-sub-more"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  // # danger-approved: hold Track-time auto-scroll when expanding remaining sub-todos
                                                  subtodoToggleUntilRef.current = Date.now() + 800;
                                                  setSubtodoOpenMap((prev) => ({ ...prev, [item.uiId]: true }));
                                                }}
                                              >
                                                {t("sub.moreCount", { n: tlHiddenCount })}
                                              </button>
                                            )}
                                            {tlSubTotal > 0 && tlSubDone === tlSubTotal && !isDone && (
                                              <div className="dp-tl-sub-alldone">
                                                <span>✓ {t("sub.allDoneHint", { n: tlSubTotal })}</span>
                                                <button
                                                  type="button"
                                                  className="dp-tl-sub-alldone-btn"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    enqueueTaskMutation(item, { type: "done" });
                                                  }}
                                                >
                                                  {t("sub.completeParent")}
                                                </button>
                                              </div>
                                            )}
                                            {/* # danger-approved: keep add-row mounted during collapse when full mode was active so Frame 0 height never snaps */}
                                            {tlSubRenderFull && (
                                              <div className="dp-sub-add-row">
                                                <span style={{ opacity: 0.58, fontSize: "12px" }}>＋</span>
                                                <input
                                                  ref={(el) => {
                                                    // # danger-approved: focus already-mounted quick-add input when triggered from task sheet in active Axis view
                                                    if (el && viewMode === "timeline" && subtodoAddingUiId === item.uiId && document.activeElement !== el) {
                                                      window.requestAnimationFrame(() => el.focus({ preventScroll: true }));
                                                    }
                                                  }}
                                                  type="text"
                                                  className="dp-sub-add-input"
                                                  placeholder={t("sub.addPlaceholder")}
                                                  value={subtodoDraftMap[item.uiId] || ""}
                                                  autoFocus={subtodoAddingUiId === item.uiId}
                                                  onChange={(e) => {
                                                    const val = e.target.value;
                                                    setSubtodoDraftMap((prev) => ({ ...prev, [item.uiId]: val }));
                                                  }}
                                                  onKeyDown={(e) => {
                                                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                                                      e.preventDefault();
                                                      e.stopPropagation();
                                                      handleAddSubtodo(item);
                                                    } else if (e.key === "Escape") {
                                                      e.stopPropagation();
                                                      setSubtodoAddingUiId(null);
                                                      (e.currentTarget as HTMLInputElement).blur();
                                                    }
                                                  }}
                                                />
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                  {/* # danger-approved: bottom popup editor removed; Axis editing happens directly in-place inside .dp-ei-item */}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                        );
                      })
                    )}
                  </div>
                </div>
                )}
              </div>

              {/* # danger-approved: List pane with collapsible persistent drag-range mini-calendar dock, recurring filter pill, & smooth directional multi-day animation */}
              <div
                ref={listScrollRef}
                className={`dp-scroll dp-view-pane dp-pane-list ${viewMode === "list" ? "is-active" : "is-inactive"}`}
                aria-hidden={viewMode !== "list"}
              >
                <div className="dp-list-cal-dock">
                  <div className="dp-list-cal-bar">
                    <button
                      type="button"
                      className={`dp-list-cal-toggle ${listCalOpen ? "open" : ""} ${isRangeMode ? "has-range" : ""}`}
                      aria-expanded={listCalOpen}
                      title={t("cal.drawerToggle")}
                      onClick={toggleListCalOpen}
                    >
                      <span className="dp-list-cal-toggle-main">
                        <span className="dp-date-trigger-icon">
                          <PlannerIcon size={13} />
                        </span>
                        {isRangeMode && selectedRange ? (
                          <>
                            <span>{formatCompactRangeLabel(selectedRange.start, selectedRange.end)}</span>
                            <span className="dp-list-cal-span-badge">{formatSpanLabel(activeSpanDays)}</span>
                          </>
                        ) : (
                          <>
                            <span>{activeDate ? activeDate.replace(/-/g, " / ") : "---- / -- / --"}</span>
                            {activeDateParts && (
                              <span className="dp-date-trigger-wk">
                                {`${t("cal.wkBadgePrefix")}${weekdayLabels[activeDateParts.weekdayMon0] || ""}`}
                              </span>
                            )}
                          </>
                        )}
                      </span>
                      <span className="dp-list-cal-caret" aria-hidden="true">▾</span>
                    </button>

                    {/* # danger-approved: borderless ghost controls on List mini-calendar dock bar */}
                    <button
                      type="button"
                      className="dp-dock-ghost-btn"
                      disabled={!activeDate || rangeLoading}
                      onClick={() => stepCalendarRange(-1)}
                      title="◀"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className="dp-dock-ghost-btn"
                      disabled={!activeDate || rangeLoading}
                      onClick={() => stepCalendarRange(1)}
                      title="▶"
                    >
                      ›
                    </button>

                    {isRangeMode ? (
                      <button
                        type="button"
                        className="dp-dock-ghost-btn accent"
                        onClick={() => {
                          const target = todayStr && selectedRange && todayStr >= selectedRange.start && todayStr <= selectedRange.end
                            ? todayStr
                            : selectedRange?.start || todayStr || activeDate;
                          if (target) commitCalendarRange(target, target, "drawer", false);
                        }}
                      >
                        {t("cal.singleDay")}
                      </button>
                    ) : (
                      todayStr && activeDate !== todayStr && (
                        <button
                          type="button"
                          className="dp-dock-ghost-btn accent"
                          onClick={() => commitCalendarRange(todayStr, todayStr, "drawer", false)}
                        >
                          {t("action.today")}
                        </button>
                      )
                    )}
                  </div>

                  <div className={`dp-list-cal-drawer ${listCalOpen ? "is-open" : ""}`} aria-hidden={!listCalOpen}>
                    <div className="dp-list-cal-drawer-inner">
                      <div className="dp-list-cal-drawer-pad">
                        {renderMiniCalendar("drawer")}
                      </div>
                    </div>
                  </div>

                  {rangeLoading && (
                    <div className="dp-range-shimmer-track" aria-hidden="true">
                      <div className="dp-range-shimmer-bar" />
                    </div>
                  )}
                </div>

                {/* # danger-approved: Plan B sleek 36px sticky warm-amber Now-Doing mini-bar (slides open only while active DOING card is off-screen) */}
                {(() => {
                  const dockOpen = Boolean(activeListDoingItem && listOffDoingDir);
                  const dockData = dockOpen
                    ? { item: activeListDoingItem!, dir: listOffDoingDir! }
                    : lastDockedDoingRef.current;
                  const dockItem = dockData?.item || null;
                  const dockDir = dockData?.dir || "up";
                  let dockElapsed = "";
                  if (dockItem && effectiveNowMins > 0 && (!dockItem.date || dockItem.date === todayStr)) {
                    let startM = dockItem.startMins;
                    for (const al of dockItem.auditLines || []) {
                      const sm = /STARTED:\s*\[[^\]]*\s+(\d{1,2}):(\d{2}):\d{2}\]/i.exec(al);
                      if (sm) {
                        startM = Number.parseInt(sm[1], 10) * 60 + Number.parseInt(sm[2], 10);
                        break;
                      }
                    }
                    const diff = effectiveNowMins - startM;
                    if (diff >= 60) {
                      const h = Math.floor(diff / 60);
                      const r = diff % 60;
                      dockElapsed = r > 0 ? `${h}h${r}m` : `${h}h`;
                    } else if (diff >= 1) {
                      dockElapsed = `${diff}m`;
                    }
                  }
                  const dockTitle = dockItem ? extractCleanPlainTitle(dockItem.displayHtml) || dockItem.displayText : "";
                  return (
                    <div className={`dp-doing-dock-wrap ${dockOpen ? "is-open" : ""}`} aria-hidden={!dockOpen}>
                      <div className="dp-doing-dock-inner">
                        {dockItem && (
                          <div className="dp-doing-dock">
                            <button
                              type="button"
                              className="dp-doing-dock-main"
                              title={dockTitle}
                              onClick={() => scrollListToDoing(dockItem.uiId, "smooth")}
                            >
                              <span className="dp-doing-dock-dot" aria-hidden="true" />
                              <span className="dp-doing-dock-title">{dockTitle}</span>
                              <span className="dp-doing-dock-meta">
                                <span>{dockElapsed || dockItem.rawTime}</span>
                                <span aria-hidden="true">{dockDir === "up" ? "↑" : "↓"}</span>
                              </span>
                            </button>
                            {listDoingItems.length > 1 && (
                              <button
                                type="button"
                                className="dp-doing-dock-count"
                                title={`${safeDockDoingIdx + 1}/${listDoingItems.length}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextIdx = (safeDockDoingIdx + 1) % listDoingItems.length;
                                  setDockDoingIdx(nextIdx);
                                  const nextItem = listDoingItems[nextIdx];
                                  if (nextItem) scrollListToDoing(nextItem.uiId, "smooth");
                                }}
                              >
                                {safeDockDoingIdx + 1}/{listDoingItems.length}
                              </button>
                            )}
                            <div className="dp-doing-dock-actions">
                              <button
                                type="button"
                                className="dp-doing-dock-btn is-done"
                                title={t("task.done")}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  enqueueTaskMutation(dockItem, { type: "done" });
                                }}
                              >
                                <CheckGlyph size={11} strokeWidth={2.7} />
                              </button>
                              <button
                                type="button"
                                className="dp-doing-dock-btn"
                                title={t("task.reopen")}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  enqueueTaskMutation(dockItem, { type: "reopen" });
                                }}
                              >
                                ↺
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* # danger-approved: sticky collapsible Tag Aggregation header & cross-day tag switcher bar */}
                {(() => {
                  const showBar = Boolean(selectedTag || tagBarOpen);
                  const anchorIso = todayStr || activeDate;
                  const isScopeDay = !isRangeMode;
                  const isScope7d = Boolean(
                    isRangeMode && selectedRange && anchorIso && selectedRange.end === anchorIso && activeSpanDays === 7,
                  );
                  const isScope14d = Boolean(
                    isRangeMode && selectedRange && anchorIso && selectedRange.end === anchorIso && activeSpanDays === 14,
                  );
                  const agg = listRangeModel.activeTagSummary;
                  return (
                    <div className={`dp-tag-bar-wrap ${showBar ? "is-open" : ""}`} aria-hidden={!showBar}>
                      <div className="dp-tag-bar-inner">
                        <div className="dp-tag-bar">
                          {selectedTag && (
                            <div className="dp-tag-bar-head">
                              <button
                                type="button"
                                className="dp-tag-back-btn"
                                title={t("tag.back")}
                                aria-label={t("tag.back")}
                                onClick={exitTagAggregation}
                              >
                                ←
                              </button>
                              <span className="dp-tag-bar-title">
                                <span>#</span>
                                <span>{selectedTag}</span>
                              </span>
                              {agg && (
                                <span className="dp-tag-bar-stat">
                                  {agg.done}/{agg.total}
                                  {agg.remMins > 0 ? ` · ${formatCompactDuration(agg.remMins)}` : ""}
                                </span>
                              )}
                              <div className="dp-tag-scope-group">
                                <button
                                  type="button"
                                  className={`dp-tag-scope-btn ${isScopeDay ? "on" : ""}`}
                                  onClick={() => applyTagRecentScope(1)}
                                >
                                  {t("tag.scopeDay")}
                                </button>
                                <button
                                  type="button"
                                  className={`dp-tag-scope-btn ${isScope7d ? "on" : ""}`}
                                  onClick={() => applyTagRecentScope(7)}
                                >
                                  {t("tag.scope7d")}
                                </button>
                                <button
                                  type="button"
                                  className={`dp-tag-scope-btn ${isScope14d ? "on" : ""}`}
                                  onClick={() => applyTagRecentScope(14)}
                                >
                                  {t("tag.scope14d")}
                                </button>
                              </div>
                            </div>
                          )}
                          <div className="dp-tag-cloud">
                            <button
                              type="button"
                              className={`dp-tag-pill ${!selectedTag ? "on" : ""}`}
                              onClick={() => {
                                setSelectedTag(null);
                                if (tagOriginView === "timeline") {
                                  setTagOriginView(null);
                                }
                              }}
                            >
                              <span>{t("tag.all")}</span>
                            </button>
                            {listRangeModel.tagStats.map((ts) => (
                              <button
                                key={ts.tag}
                                type="button"
                                className={`dp-tag-pill ${selectedTag === ts.tag ? "on" : ""}`}
                                onClick={() => {
                                  if (selectedTag === ts.tag) {
                                    setSelectedTag(null);
                                  } else {
                                    enterTagAggregation(ts.tag, "list");
                                  }
                                }}
                              >
                                <span>#{ts.tag}</span>
                                <span className="dp-tag-pill-cnt">{ts.total}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* # danger-approved: attach listScrollBodyRef so DOING auto-focus & viewport spotlight detection track actual scroll container */}
                <div ref={listScrollBodyRef} className="dp-list-scroll-body">
                {/* # danger-approved: pure Obsidian rich-text status glyph filter bar + # tag cloud toggle */}
                <div className="dp-filter-row">
                  {(
                    [
                      ["all", "all", t("filter.all"), listRangeModel.counts.all],
                      ["pending", " ", t("filter.pending"), listRangeModel.counts.pending],
                      ["doing", "/", t("filter.doing"), listRangeModel.counts.doing],
                      ["cal", "<", t("filter.cal"), listRangeModel.counts.cal],
                      ["urgent", "!", t("filter.urgent"), listRangeModel.counts.urgent],
                      ["done", "x", t("filter.done"), listRangeModel.counts.done],
                    ] as const
                  ).map(([fid, glyph, tip, cnt]) => (
                    <button
                      key={fid}
                      type="button"
                      className={`dp-pill ${listFilter === fid ? "on" : ""}`}
                      title={`${tip} (${cnt})`}
                      aria-label={`${tip} (${cnt})`}
                      onClick={() => setListFilter(fid)}
                    >
                      {/* # danger-approved: attach status-specific theme-aware classes for done/cal/pending/doing filter glyphs */}
                      <span
                        className={`dp-pill-glyph ${
                          fid === "done"
                            ? "is-done"
                            : fid === "cal"
                              ? "is-cal"
                              : fid === "pending"
                                ? "is-pending"
                                : fid === "doing"
                                  ? "is-doing"
                                  : ""
                        }`}
                      >
                        <ObsidianStatusGlyph status={glyph} size={13} />
                      </span>
                      <span className="dp-pill-cnt">{cnt}</span>
                    </button>
                  ))}

                  {listRangeModel.showRecurringToggle && (
                    <button
                      type="button"
                      className={`dp-pill dp-pill-recurring ${hideRecurring ? "on" : ""}`}
                      title={`${hideRecurring ? t("filter.hideRecurring") : t("filter.showRecurring")} (${listRangeModel.recurringCount})`}
                      aria-label={`${hideRecurring ? t("filter.hideRecurring") : t("filter.showRecurring")} (${listRangeModel.recurringCount})`}
                      onClick={toggleHideRecurring}
                    >
                      <span className="dp-pill-glyph">
                        <LoopFilterGlyph filtered={hideRecurring} size={13} />
                      </span>
                      <span className="dp-pill-cnt">{listRangeModel.recurringCount}</span>
                    </button>
                  )}

                  {listRangeModel.tagStats.length > 0 && (
                    <button
                      type="button"
                      className={`dp-pill dp-pill-tag ${selectedTag || tagBarOpen ? "on" : ""}`}
                      title={`${t("tag.toggle")} (${listRangeModel.tagStats.length})`}
                      aria-label={`${t("tag.toggle")} (${listRangeModel.tagStats.length})`}
                      onClick={() => {
                        if (selectedTag) {
                          exitTagAggregation();
                        } else {
                          setTagBarOpen((v) => !v);
                        }
                      }}
                    >
                      <span className="dp-pill-glyph" style={{ fontWeight: 700, fontSize: "12px" }}>#</span>
                      <span className="dp-pill-cnt">{listRangeModel.tagStats.length}</span>
                    </button>
                  )}
                </div>

                {!listRangeModel.isRange && plan && !plan.hasNote && (
                  <div className="dp-range-info-banner">
                    <span>{t("cal.noNoteCalHint")}</span>
                  </div>
                )}

                <div className={`dp-list-stage ${rangeLoading ? "is-loading" : ""}`}>
                  {/* # danger-approved: apply Plan C spotlight dimming ONLY when active DOING card is visible inside viewport */}
                  <div
                    key={rangeAnimKey}
                    className={`dp-list dp-list-anim ${rangeAnimDir !== "none" ? `dir-${rangeAnimDir}` : ""} ${
                      activeListDoingItem && listOffDoingDir === null ? "has-doing" : ""
                    }`}
                  >
                    {listRangeModel.isRange ? (
                      <>
                        {listRangeModel.days.length === 0 ? (
                          <div className="dp-tag-empty-box">
                            <div>
                              {selectedTag ? t("tag.empty", { tag: selectedTag }) : t("empty.noTasks")}
                            </div>
                            {selectedTag && listRangeModel.hiddenTagRecurringCount > 0 && (
                              <>
                                <div style={{ opacity: 0.8 }}>
                                  {t("tag.emptyRecHint", { n: listRangeModel.hiddenTagRecurringCount })}
                                </div>
                                <button
                                  type="button"
                                  className="dp-tag-empty-btn"
                                  onClick={toggleHideRecurring}
                                >
                                  {t("tag.showRecBtn")} ({listRangeModel.hiddenTagRecurringCount})
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          listRangeModel.days.map((grp, gIdx) => {
                            const dParts = parseIsoDateParts(grp.day.date);
                            const wkLabel = dParts
                              ? `${t("cal.wkBadgePrefix")}${weekdayLabels[dParts.weekdayMon0] || ""}`
                              : "";
                            const dateDisp = grp.day.date.slice(5).replace("-", "/");
                            return (
                              <section
                                key={grp.day.date}
                                className="dp-day-group"
                                style={{ animationDelay: `${Math.min(gIdx, 7) * 22}ms` }}
                              >
                                <div className={`dp-day-group-head ${grp.day.isToday ? "is-today" : ""}`}>
                                  <div className="dp-day-pill-chip">
                                    <span>{dateDisp}</span>
                                    {wkLabel && <span className="dp-day-group-wk">{wkLabel}</span>}
                                    {grp.day.isToday && (
                                      <span className="dp-day-tag is-today">{t("cal.todayHint")}</span>
                                    )}
                                    {!grp.day.hasNote && (
                                      <span className="dp-day-tag is-cal-only">{t("cal.calBadge")}</span>
                                    )}
                                  </div>
                                  <div className="dp-day-group-right">
                                    <span className="dp-day-group-stat">
                                      {grp.day.hasNote ? `${grp.doneCount}/${grp.totalCount}` : `${grp.items.length}`}
                                    </span>
                                    <button
                                      type="button"
                                      className="dp-day-focus-btn"
                                      onClick={() => commitCalendarRange(grp.day.date, grp.day.date, "drawer", false)}
                                    >
                                      {t("cal.focusDay")} ↗
                                    </button>
                                  </div>
                                </div>
                                {grp.items.length === 0 ? (
                                  <div style={{ padding: "8px 10px", fontSize: "12px", opacity: 0.6 }}>
                                    {t("empty.noTasks")}
                                  </div>
                                ) : (
                                  grp.items.map((item) => renderListCard(item))
                                )}
                              </section>
                            );
                          })
                        )}

                        {/* # danger-approved: show deduped carry-over merge count & skipped days summary in range footer */}
                        {(listRangeModel.skippedEmptyDays > 0 || listRangeModel.dedupedCarryCount > 0) && (
                          <div className="dp-range-footer-note">
                            {[
                              listRangeModel.skippedEmptyDays > 0
                                ? t("cal.emptySkipped", { n: listRangeModel.skippedEmptyDays })
                                : "",
                              listRangeModel.dedupedCarryCount > 0
                                ? t("cal.dedupedCarryHint", { n: listRangeModel.dedupedCarryCount })
                                : "",
                              hideRecurring && listRangeModel.recurringCount > 0
                                ? t("cal.emptySkippedRecHint", { m: listRangeModel.recurringCount })
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                      </>
                    ) : listRangeModel.singleItems.length === 0 ? (
                      <div className="dp-tag-empty-box">
                        {/* # danger-approved: clear tag/recurring-scoped empty state for single-day List view */}
                        <div>
                          {selectedTag ? t("tag.empty", { tag: selectedTag }) : t("empty.noTasks")}
                        </div>
                        {hideRecurring &&
                          (selectedTag ? listRangeModel.hiddenTagRecurringCount : listRangeModel.recurringCount) > 0 && (
                            <button
                              type="button"
                              className="dp-tag-empty-btn"
                              onClick={toggleHideRecurring}
                            >
                              {t("tag.showRecBtn")} (
                              {selectedTag ? listRangeModel.hiddenTagRecurringCount : listRangeModel.recurringCount})
                            </button>
                          )}
                      </div>
                    ) : (
                      listRangeModel.singleItems.map((item) => renderListCard(item))
                    )}
                  </div>
                </div>
                {/* # danger-approved: close dp-list-scroll-body */}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {renderTaskActionSheet()}

      {/* # danger-approved: Obsidian Page Preview floating hover popover */}
      {hoverPreview && !preview && (
        <div
          className="dp-hover-popover"
          style={{
            top: hoverPreview.placeAbove ? undefined : `${hoverPreview.top}px`,
            bottom: hoverPreview.placeAbove ? `${window.innerHeight - hoverPreview.top}px` : undefined,
            left: `${hoverPreview.left}px`,
          }}
          onMouseEnter={() => {
            if (hoverCloseTimerRef.current !== null) {
              window.clearTimeout(hoverCloseTimerRef.current);
              hoverCloseTimerRef.current = null;
            }
          }}
          onMouseLeave={() => scheduleHoverClose()}
        >
          <div className="dp-hover-head">
            <span className="dp-hover-path" title={hoverPreview.displayTarget}>
              {hoverPreview.data?.title
                ? `${hoverPreview.data.title}${hoverPreview.data.subpath || ""}`
                : hoverPreview.displayTarget}
            </span>
            <button
              type="button"
              className="dp-hover-expand"
              title="打开完整笔记预览"
              onClick={(e) => {
                e.stopPropagation();
                void openNotePreview(hoverPreview.target);
              }}
            >
              <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9.5 2.5h4v4M13.5 2.5 8.8 7.2M6.5 13.5h-4v-4M2.5 13.5l4.7-4.7" />
              </svg>
            </button>
          </div>
          <div className="dp-hover-body">
            {hoverPreview.loading && <div className="dp-hover-loading">{t("preview.loading")}</div>}
            {hoverPreview.error && (
              <div style={{ fontSize: "12px", color: "var(--dsw-alias-state-error-primary, #f87171)" }}>
                {hoverPreview.error}
              </div>
            )}
            {hoverPreview.data &&
              (() => {
                const parsed = extractHoverPreview(hoverPreview.data);
                if (parsed.kind === "task") {
                  return (
                    <div>
                      <div className="dp-hover-task">
                        <span className="dp-hover-task-icon">
                          <HoverTaskGlyph status={parsed.marker || " "} />
                        </span>
                        <span
                          className="dp-hover-task-text"
                          dangerouslySetInnerHTML={{ __html: parsed.bodyHtml || "" }}
                        />
                      </div>
                      {parsed.subLines && parsed.subLines.length > 0 && (
                        <div className="dp-hover-meta">
                          {parsed.subLines.map((sl, idx) => (
                            <div key={idx}>{sl}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }
                return (
                  <div>
                    {(parsed.lines || []).map((ln, idx) =>
                      ln.marker !== undefined ? (
                        <div key={idx} className="dp-hover-task" style={{ marginBottom: "4px" }}>
                          <span className="dp-hover-task-icon">
                            <HoverTaskGlyph status={ln.marker} />
                          </span>
                          <span
                            className="dp-hover-task-text"
                            style={{ fontSize: "14px" }}
                            dangerouslySetInnerHTML={{ __html: ln.bodyHtml || "" }}
                          />
                        </div>
                      ) : ln.isHeading ? (
                        <div key={idx} className="dp-hover-heading">
                          {ln.text}
                        </div>
                      ) : ln.text === "" ? (
                        <div key={idx} style={{ height: "6px" }} />
                      ) : (
                        <div key={idx} className="dp-hover-line">
                          {ln.text}
                        </div>
                      ),
                    )}
                  </div>
                );
              })()}
          </div>
        </div>
      )}

      {preview && (
        <div className="dp-drawer-backdrop" onClick={() => setPreview(null)}>
          <div className="dp-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="dp-drawer-head">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: "13px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {preview.data?.title || preview.target}
                </div>
                {preview.data?.path && (
                  <div
                    style={{
                      fontSize: "10.5px",
                      opacity: 0.65,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {preview.data.path}
                    {preview.data.subpath || ""}
                  </div>
                )}
              </div>
              {preview.data?.path && (
                <button
                  type="button"
                  className="dp-btn dp-btn-xs"
                  onClick={() => {
                    try {
                      void navigator.clipboard.writeText(preview.data!.path);
                      setPreview((p) => (p ? { ...p, copied: true } : p));
                    } catch {
                      /* ignore */
                    }
                  }}
                >
                  {preview.copied ? t("preview.copied") : t("preview.copyPath")}
                </button>
              )}
              <button type="button" className="dp-btn dp-btn-xs" onClick={() => setPreview(null)}>
                ✕
              </button>
            </div>
            <div className="dp-drawer-body">
              {preview.loading && <div style={{ opacity: 0.7 }}>{t("preview.loading")}</div>}
              {preview.error && (
                <div style={{ color: "var(--dsw-alias-state-error-primary, #dc2626)" }}>{preview.error}</div>
              )}
              {preview.data &&
                preview.data.content.split(/\r?\n/).map((line, idx) => {
                  const lno = idx + 1;
                  const isHi = preview.data?.highlightLine === lno;
                  return (
                    <div key={lno} ref={isHi ? highlightRef : undefined} className={`dp-note-line ${isHi ? "hi" : ""}`}>
                      <span className="dp-note-lno">{lno}</span>
                      <span>{line || " "}</span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

class PlannerErrorBoundary extends Component<{ children: React.ReactNode }, { err: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  render() {
    if (this.state.err) {
      return (
        <div style={{ padding: "14px", fontSize: "12px", color: "var(--dsw-alias-state-error-primary, #dc2626)" }}>
          Day Planner UI error: {String(this.state.err?.message || this.state.err)}
        </div>
      );
    }
    return this.props.children;
  }
}

export const inject = ["slots", "locale"];

export function apply(ctx: any) {
  injectStyles();
  try { applyGlobalFont(readLocal(GLOBAL_FONT_KEY, "0") === "1"); } catch {}
  ctx.effect(() => ctx.locale.register(NS, DICT), "dsh-day-planner: dictionaries");
  const t = ctx.locale.bind(NS);

  ctx.inject(["sidebarRightTabs"], (sctx: any) => {
    const disposers: Array<() => void> = [];
    const add = (d: unknown) => {
      if (typeof d === "function") disposers.push(d as () => void);
    };

    try {
      add(
        sctx.sidebarRightTabs.register({
          id: PLUGIN_ID,
          kind: TAB_KIND,
          priority: "extension",
          keepMounted: true,
          title: () => t("tab.title"),
          guide: [
            {
              id: "day-planner",
              // # danger-approved: attach commandId so New Tab Guide card displays live Day Planner shortcut keycaps
              commandId: "dayPlanner.toggle",
              order: 15,
              title: () => t("guide.title"),
              description: () => t("guide.desc"),
              icon: PlannerIcon,
            },
          ],
        }),
      );

      add(
        sctx.slots.inject("sidebar.right.pane.tab", () =>
          sctx.slots.register(
            {
              name: "sidebar.right.pane.tab",
              key: PLUGIN_ID,
              locale: NS,
            },
            function DayPlannerTabWrapper(props: any) {
              return (
                <PlannerErrorBoundary>
                  <DayPlannerBody {...props} />
                </PlannerErrorBoundary>
              );
            },
          ),
        ),
      );

      add(
        sctx.slots.inject("sidebar.right.pane.tab.title", () =>
          sctx.slots.register(
            {
              name: "sidebar.right.pane.tab.title",
              key: PLUGIN_ID,
            },
            DayPlannerTitle,
          ),
        ),
      );
    } catch {
      for (const d of disposers) d();
      return;
    }

    return () => {
      for (const d of disposers) d();
    };
  });

  ctx.inject(["sidebarRight"], (rctx: any) => {
    return rctx.slots.inject("conversation.session.header.utilities", () =>
      rctx.slots.register(
        {
          name: "conversation.session.header.utilities",
          id: "day-planner-open",
          order: -10,
          locale: NS,
        },
        function DayPlannerUtilityWrapper(props: any) {
          return <DayPlannerHeaderButton sidebarRight={rctx.sidebarRight} sessionId={props.sessionId} t={props.t || t} />;
        },
      ),
    );
  });

  // # danger-approved: register first-party configurable Harness shortcuts (dayPlanner.toggle / newTask / switchView) with Ctrl+Alt defaults (zero browser hijack) & per-session routing
  ctx.inject(["sidebarRight", "shortcuts"], (kctx: any) => {
    const disposers: Array<() => void> = [];
    const safeAdd = (fn: () => unknown) => {
      try {
        const d = fn();
        if (typeof d === "function") disposers.push(d as () => void);
      } catch (err) {
        console.warn("[dsh-day-planner] shortcut registration skipped:", err);
      }
    };

    safeAdd(() => dayPlannerRuntime.bindShortcutsCatalog(kctx.shortcuts?.catalog));

    // # danger-approved: include web:linux (Linux / ChromeOS browsers) so Day Planner shortcuts stay active there too
    const makeDefaults = (code: string) => ({
      "desktop:macos": { code, modifiers: ["primary", "alt"] },
      "desktop:windows": { code, modifiers: ["primary", "alt"] },
      "desktop:linux": { code, modifiers: ["primary", "alt"] },
      "web:macos": { code, modifiers: ["primary", "alt"] },
      "web:windows": { code, modifiers: ["primary", "alt"] },
      "web:linux": { code, modifiers: ["primary", "alt"] },
    });

    const resolveSessionId = (): string | undefined => {
      const mountedSid = kctx.sidebarRight.mounted?.getSnapshot?.();
      if (mountedSid !== void 0) return String(mountedSid);
      const target = typeof kctx.sidebarRight.commandTarget === "function" ? kctx.sidebarRight.commandTarget(null) : void 0;
      return target?.sessionId !== void 0 ? String(target.sessionId) : void 0;
    };

    safeAdd(() =>
      kctx.shortcuts.register({
        id: "dayPlanner.toggle",
        label: () => t("shortcut.toggle"),
        aliases: ["day planner", "planner", "schedule", "日程", "时间轴"],
        defaults: makeDefaults("KeyD"),
        regions: ["page", "editable", "terminal"],
        modals: [],
        resolve: () => {
          const sid = resolveSessionId();
          if (sid === void 0) {
            return { status: "blocked", reason: t("shortcut.noSession") };
          }
          return {
            status: "handled",
            run: () => {
              toggleDayPlannerPane(kctx.sidebarRight, sid);
            },
          };
        },
      }),
    );

    safeAdd(() =>
      kctx.shortcuts.register({
        id: "dayPlanner.newTask",
        label: () => t("shortcut.newTask"),
        aliases: ["day planner new task", "add todo", "新增待办", "新建任务"],
        defaults: makeDefaults("KeyE"),
        regions: ["page", "editable", "terminal"],
        modals: [],
        resolve: () => {
          const sid = resolveSessionId();
          if (sid === void 0) {
            return { status: "blocked", reason: t("shortcut.noSession") };
          }
          return {
            status: "handled",
            run: () => {
              try {
                if (!dayPlannerRuntime.getVisible(sid)) {
                  kctx.sidebarRight.openTab(TAB_KIND);
                }
              } catch {
                try { kctx.sidebarRight.openTab(TAB_KIND); } catch { /* ignore */ }
              }
              dayPlannerRuntime.dispatch("openAdd", sid);
            },
          };
        },
      }),
    );

    safeAdd(() =>
      kctx.shortcuts.register({
        id: "dayPlanner.switchView",
        label: () => t("shortcut.switchView"),
        aliases: ["day planner switch view", "axis list", "切换视图", "清单"],
        defaults: makeDefaults("KeyL"),
        regions: ["page", "editable", "terminal"],
        modals: [],
        resolve: () => {
          const sid = resolveSessionId();
          if (sid === void 0) {
            return { status: "blocked", reason: t("shortcut.noSession") };
          }
          return {
            status: "handled",
            run: () => {
              try {
                if (!dayPlannerRuntime.getVisible(sid)) {
                  kctx.sidebarRight.openTab(TAB_KIND);
                }
              } catch {
                try { kctx.sidebarRight.openTab(TAB_KIND); } catch { /* ignore */ }
              }
              dayPlannerRuntime.dispatch("switchView", sid);
            },
          };
        },
      }),
    );

    return () => {
      for (const d of disposers) {
        try { d(); } catch { /* ignore */ }
      }
    };
  });
}

// ---------------------------------------------------------------------------
// Standalone MV3 host exports (appended by the port, no client logic changed).
// ---------------------------------------------------------------------------
export { DayPlannerBody, DICT, PlannerErrorBoundary, applyGlobalFont, isDarkTheme, injectStyles };
