/**
 * Local Day Planner engine — a faithful, dependency-free port of the parsing and
 * mutation core of `dsh-day-planner/index.mjs` (parseDayWithCaldav, computeDayProgress,
 * tag inference, rich-text rendering, raw-line normalisation and the action handlers).
 *
 * CalDAV fusion and FastNoteSync/Vault link resolution are intentionally absent in
 * the standalone build: there is no vault to resolve `[[wikilinks]]` against, so
 * links render with the same markup and the same fallback labels as Obsidian does
 * for unresolved links. Everything else (item shape, ordering, progress, audit
 * lines, sub-todos, canonical keys) matches the server payload byte-for-byte.
 */

import type { CaldavEvent } from "./caldav/ics";
import type { ResolvedText } from "./embed-resolver";

export const MAX_RANGE_DAYS = 31;

export const PLAN_PARSER_REGEX =
  /^(-?[\s]*\[?(?<completion>.)\]\s*?(?<statusWord>TODO\s+|DOING\s+|DONE\s+)?(?<hours>\d{1,2}):(?<minutes>\d{2})(?:\s*-\s*(?<endHours>\d{1,2}):(?<endMinutes>\d{2}))?\s(?<text>.*?))$/i;

const EMBED_WIKILINK_REGEX = /!\[\[([^\]]+)\]\]/g;
const WIKILINK_REGEX = /(?<!!)\[\[([^\]]+)\]\]/g;
const MARKDOWN_LINK_REGEX = /(!?)\[([^\]]+)\]\(([^)]+)\)/g;
const INLINE_CODE_REGEX = /`([^`]+)`/g;
const SAFE_INLINE_TAG_REGEX = /<(sup|sub|mark)>([\s\S]*?)<\/\1>/gi;
const BOLD_REGEX = /(?<![A-Za-z0-9])__(\S(?:.*?\S)?)__(?![A-Za-z0-9])|\*\*(\S(?:.*?\S)?)\*\*/g;
const ITALIC_REGEX = /(?<![A-Za-z0-9])_(\S(?:.*?\S)?)_(?![A-Za-z0-9])|\*(\S(?:.*?\S)?)\*/g;
const HIGHLIGHT_REGEX = /==(\S(?:.*?\S)?)==/g;
const EXTERNAL_URI_REGEX = /^(?:https?:|mailto:|tel:|obsidian:|file:|zotero:|anki:|\/\/)/i;
const LOOP_ELIGIBLE_RE = /通风|开窗|散步|远眺|起身|喝水|拉伸|loop/i;

const RECURRING_TEXT_RE =
  /[（(]\s*Loop\s*\d+\s*[mhMd天]\s*[）)]|【循环】|每\d+天|每月\s*\d+\s*[号日]|双周记账|动态\d+天|记账[：:]|[（(]上次\s*\d{4}-\d{2}-\d{2}[）)]|Anki\s*[·・]?\s*[^\n]*复习/i;
const EXCEPTION_TEXT_RE = /【循环例外】/;

/**
 * Public, generic scene-tag rules. The upstream table contains personal scene
 * names; these sit in the same order with the same mechanics and neutral terms.
 */
export const SECTION_TAG_RULES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["睡眠", ["睡眠", "补觉", "小睡", "入睡", "睡觉", "关灯", "耳塞"]],
  [
    "身体护理",
    ["take a bath", "bath", "洗澡", "身体护理", "刷牙", "brush teeth", "剪指甲", "刮胡子", "换药", "洗头", "洗脸", "洗眼镜", "clean glasses", "擦眼镜"],
  ],
  ["学习", ["学习", "考试", "驾校", "科目", "anki", "复习", "英语", "阅读", "朗读", "练车", "学车"]],
  ["写作", ["写作", "拼字", "公众号", "网文", "脑洞", "作家助手", "dangerous mode"]],
  ["记账", ["记账", "对账", "月付", "白条", "花呗", "预算", "actual", "钱迹", "支付宝账单", "微信账单", "还款"]],
  ["运动", ["散步", "快走", "有氧", "运动", "跑步", "健身", "晒太阳", "拉伸"]],
  [
    "饮食",
    ["cal-in", "早餐", "午餐", "晚餐", "咖啡", "美式", "茶", "热水", "粉店", "肠粉", "螺蛳粉", "买菜", "食材", "断食", "减重", "体重", "烤鸡", "麻辣烫", "猪脚粉", "吃", "喝", "奶茶", "外卖", "做一餐", "鸡蛋", "煮", "做饭"],
  ],
  ["起床洗漱", ["起床", "洗漱", "开窗", "通风", "收拾桌面", "整理桌面"]],
  ["Weeklytodo", ["周待办", "月代办", "weeklytodo", "周#^"]],
];

export interface SubTodoItem {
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

export interface PlanItem {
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

export interface DayProgress {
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
}

export interface DayParseResult {
  date: string;
  today: string;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  hasNote: boolean;
  exists: boolean;
  nowHhmm: string;
  nowMins: number;
  sourcePath: string;
  frontmatter: Record<string, string>;
  items: PlanItem[];
  progress: DayProgress;
  current:
    | { line: number; rawTime: string; startMins: number; displayText: string; status: string }
    | null;
  next:
    | { line: number; rawTime: string; startMins: number; displayText: string; minsUntil: number }
    | null;
}

export interface PlanPayload extends DayParseResult {
  ok: true;
  unchanged?: boolean;
  contentHash?: string;
  calOneOffDates?: string[];
  message?: string;
}

export interface RangeDayPayload {
  date: string;
  today: string;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  hasNote: boolean;
  exists: boolean;
  sourcePath: string;
  items: PlanItem[];
  progress: DayProgress;
}

export interface RangePayload {
  ok: true;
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
}

export interface NotePreviewPayload {
  ok: boolean;
  path: string;
  title: string;
  subpath: string;
  highlightLine: number | null;
  content: string;
  error?: string;
}

export interface LocalPrefs {
  autoScroll?: boolean;
  trackDelaySec?: number;
  trackCustomSec?: number;
  viewMode?: "timeline" | "list";
  zoom?: number;
  hideDone?: boolean;
  dblClickEdit?: boolean;
  defaultEditMode?: "form" | "raw";
  darkTheme?: string;
  listDarkStyle?: string;
  axisDoingLight?: string;
  axisDoingDark?: string;
  axisLightTone?: string;
  axisDarkTone?: string;
  globalFont?: boolean;
  doneSound?: boolean;
  doneSoundId?: string;
  listCalOpen?: boolean;
  hideRecurring?: boolean;
}

export interface NowParts {
  dateStr: string;
  hhmm: string;
  minsOfDay: number;
  stamp: string;
}

// --------------------------------------------------------------------- time

export function nowParts(now: Date = new Date()): NowParts {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return {
    dateStr: `${y}-${m}-${d}`,
    hhmm: `${hh}:${mm}`,
    minsOfDay: now.getHours() * 60 + now.getMinutes(),
    stamp: `${y}-${m}-${d} ${hh}:${mm}`,
  };
}

export function validDateStr(d: unknown): d is string {
  return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
}

export function enumerateIsoDates(startIso: string, endIso: string, maxDays = MAX_RANGE_DAYS): {
  dates: string[];
  clamped: boolean;
} {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return { dates: [], clamped: false };
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  let clamped = false;
  while (cursor <= end) {
    if (dates.length >= maxDays) {
      clamped = true;
      break;
    }
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return { dates, clamped };
}

export function addMinutesHhmm(minsOfDay: number, delta: number): string {
  const total = minsOfDay + delta;
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Stable 16-hex content fingerprint (client only round-trips it as knownHash). */
export function hash16(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    h1 = (h1 ^ c) >>> 0;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (h2 + c * (i + 1)) >>> 0;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")).slice(0, 16);
}

// ---------------------------------------------------------------- rich text

export function escapeHtml(input: string): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function escapeRegExp(input: string): string {
  return String(input ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function formatRichInlineSegment(text: string): string {
  const tokens: string[] = [];
  const pushToken = (html: string): string => {
    const id = `\uE000DPOG${tokens.length}\uE000`;
    tokens.push(html);
    return id;
  };
  const withCodeTokens = text.replace(INLINE_CODE_REGEX, (_m, code: string) =>
    pushToken(`<code>${escapeHtml(code)}</code>`),
  );
  const withSafeTagTokens = withCodeTokens.replace(SAFE_INLINE_TAG_REGEX, (_m, tag: string, inner: string) => {
    const lower = tag.toLowerCase();
    return pushToken(`<${lower}>${escapeHtml(inner)}</${lower}>`);
  });
  const formatted = escapeHtml(withSafeTagTokens)
    .replace(BOLD_REGEX, (_m, g1: string, g2: string) => `<strong>${g1 || g2}</strong>`)
    .replace(ITALIC_REGEX, (_m, g1: string, g2: string) => `<em>${g1 || g2}</em>`)
    .replace(HIGHLIGHT_REGEX, "<mark>$1</mark>");
  return formatted.replace(/\uE000DPOG(\d+)\uE000/g, (_m, idxStr: string) => tokens[Number.parseInt(idxStr, 10)] ?? "");
}

export function normalizePlainSpacing(text: string): string {
  return String(text ?? "")
    .replace(/<(?:sup|sub|mark)>([\s\S]*?)<\/(?:sup|sub|mark)>/gi, " $1 ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/__(\S(?:.*?\S)?)__|\*\*(\S(?:.*?\S)?)\*\*/g, "$1$2")
    .replace(/_(\S(?:.*?\S)?)_|\*(\S(?:.*?\S)?)\*/g, "$1$2")
    .replace(/==(\S(?:.*?\S)?)==/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ParsedWikiLink {
  path: string;
  subpath: string;
  alias?: string;
}

export function parseWikiLinkInner(inner: string): ParsedWikiLink {
  const normalized = inner.replace(/\\\|/g, "|");
  const pipeIdx = normalized.indexOf("|");
  const rawTarget = pipeIdx === -1 ? normalized.trim() : normalized.slice(0, pipeIdx).trim();
  const rawAlias = pipeIdx === -1 ? undefined : normalized.slice(pipeIdx + 1).trim();
  const hashIdx = rawTarget.indexOf("#");
  const wikiPath = hashIdx === -1 ? rawTarget : rawTarget.slice(0, hashIdx).trim();
  const subpath = hashIdx === -1 ? "" : rawTarget.slice(hashIdx).trim();
  return { path: wikiPath, subpath, alias: rawAlias && rawAlias.length > 0 ? rawAlias : undefined };
}

export function basenameOfLinkpath(linkpath: string): string {
  const trimmed = linkpath.replace(/\/+$/, "");
  const slashIdx = trimmed.lastIndexOf("/");
  const base = slashIdx === -1 ? trimmed : trimmed.slice(slashIdx + 1);
  return base.endsWith(".md") ? base.slice(0, -3) : base;
}

export function formatWikiDisplayFallback(parsed: ParsedWikiLink): string {
  if (parsed.alias) return parsed.alias;
  if (parsed.subpath.startsWith("#^")) {
    return parsed.path ? `${basenameOfLinkpath(parsed.path)}${parsed.subpath}` : parsed.subpath;
  }
  if (parsed.subpath.startsWith("#")) {
    const heading = parsed.subpath.slice(1).trim();
    if (!parsed.path) return heading || parsed.subpath;
    return heading ? `${basenameOfLinkpath(parsed.path)} › ${heading}` : basenameOfLinkpath(parsed.path);
  }
  return parsed.path ? basenameOfLinkpath(parsed.path) : "";
}

function buildInternalLinkHtml(href: string, labelHtml: string, extraClasses: string[], title?: string): string {
  const classes = ["internal-link", ...extraClasses].join(" ");
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
  return `<a class="${classes}" data-href="${escapeHtml(href)}" href="${escapeHtml(href)}"${titleAttr}>${labelHtml}</a>`;
}

function buildExternalLinkHtml(href: string, labelHtml: string): string {
  return `<a class="external-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${labelHtml}</a>`;
}

/**
 * Standalone replacement for `resolveTaskText`: no vault is available, so every
 * wiki-link resolves to Obsidian's unresolved-link rendering (same markup, same
 * fallback label, `is-unresolved` class) while plain Markdown keeps full rich
 * text (code / bold / italic / highlight / sup / sub / external links).
 */
export function resolveTaskText(rawTextInput: string): { html: string; plain: string } {
  const rawText = String(rawTextInput ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(?:^|\s)\^[A-Za-z0-9_-]{4,}(?=\s|$)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  const tokens: string[] = [];
  const pushToken = (html: string): string => {
    const id = `\uE000DPOGLINK${tokens.length}\uE000`;
    tokens.push(html);
    return id;
  };

  let tokenized = "";
  let cursor = 0;
  const pushPlain = (chunk: string): void => {
    tokenized += chunk;
  };

  const emitMatch = (match: RegExpExecArray, kind: "embed" | "wiki"): void => {
    const idx = match.index ?? 0;
    pushPlain(rawText.slice(cursor, idx));
    const parsed = parseWikiLinkInner(match[1]);
    const label = formatWikiDisplayFallback(parsed);
    const href = `${parsed.path}${parsed.subpath}`;
    const html =
      kind === "embed"
        ? buildInternalLinkHtml(href, formatRichInlineSegment(label), ["day-planner-embed-link", "is-unresolved"], href)
        : buildInternalLinkHtml(href, escapeHtml(label), ["is-unresolved"], href);
    pushPlain(pushToken(html));
    cursor = idx + match[0].length;
  };

  const embedRe = new RegExp(EMBED_WIKILINK_REGEX.source, "g");
  let embedMatch = embedRe.exec(rawText);
  while (embedMatch) {
    emitMatch(embedMatch, "embed");
    embedMatch = embedRe.exec(rawText);
  }
  const wikiRe = new RegExp(WIKILINK_REGEX.source, "g");
  let wikiMatch = wikiRe.exec(rawText);
  while (wikiMatch) {
    emitMatch(wikiMatch, "wiki");
    wikiMatch = wikiRe.exec(rawText);
  }
  pushPlain(rawText.slice(cursor));

  // Markdown links → external / unresolved internal anchors.
  let withLinks = "";
  let linkCursor = 0;
  const linkRe = new RegExp(MARKDOWN_LINK_REGEX.source, "g");
  let linkMatch = linkRe.exec(tokenized);
  while (linkMatch) {
    const idx = linkMatch.index ?? 0;
    withLinks += tokenized.slice(linkCursor, idx);
    const label = linkMatch[2];
    const href = linkMatch[3];
    const html = EXTERNAL_URI_REGEX.test(href)
      ? buildExternalLinkHtml(href, formatRichInlineSegment(label))
      : buildInternalLinkHtml(href, escapeHtml(label), []);
    withLinks += pushToken(html);
    linkCursor = idx + linkMatch[0].length;
    linkMatch = linkRe.exec(tokenized);
  }
  withLinks += tokenized.slice(linkCursor);

  const html = formatRichInlineSegment(withLinks).replace(
    /\uE000DPOGLINK(\d+)\uE000/g,
    (_m, idxStr: string) => tokens[Number.parseInt(idxStr, 10)] ?? "",
  );

  let plain = rawText
    .replace(/!?\[\[([^\]]+)\]\]/g, (_m, inner: string) => formatWikiDisplayFallback(parseWikiLinkInner(inner)))
    .replace(MARKDOWN_LINK_REGEX, (_m, _bang: string, label: string) => label);
  plain = normalizePlainSpacing(plain);

  return { html: html.trim(), plain };
}

// -------------------------------------------------------------------- parsing

export function parseDurationMins(tagText: string): number {
  if (!tagText) return 0;
  let total = 0;
  const hM = /(\d+(?:\.\d+)?)\s*h/i.exec(tagText);
  const mM = /(\d+(?:\.\d+)?)\s*m/i.exec(tagText);
  if (hM) total += Math.round(Number.parseFloat(hM[1]) * 60);
  if (mM) total += Math.round(Number.parseFloat(mM[1]));
  return total;
}

export function parseFrontmatter(content: string): Record<string, string> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!m) return {};
  const meta: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.+)$/.exec(line.trim());
    if (kv) meta[kv[1]] = kv[2].replace(/^['"]|['"]$/g, "");
  }
  return meta;
}

export function normalizeCalKey(s: string): string {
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

export function stripForTagInference(text: string): string {
  let s = String(text ?? "");
  s = s.replace(/<su[bp]>[\s\S]*?<\/su[bp]>/gi, " ");
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(/(?<!#)\^[A-Za-z0-9_-]+/g, " ");
  s = s.replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1");
  s = s.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1");
  return s.toLowerCase();
}

export function inferTaskSection(probeText: string, rawLine: string): string {
  const raw = String(rawLine ?? "");
  if (/\d{4}年-\d+周#\^/.test(raw)) return "Weeklytodo";
  const hay = stripForTagInference(probeText || raw);
  for (const [sec, kws] of SECTION_TAG_RULES) {
    for (const kw of kws) {
      if (hay.includes(kw)) return sec;
    }
  }
  return "杂务";
}

export function extractInlineHashTags(text: string): string[] {
  const cleaned = String(text ?? "")
    .replace(/!\[\[[^\]]+\]\]/g, " ")
    .replace(/\[\[[^\]]+\]\]/g, " ")
    .replace(/\[[^\]]+\]\([^\)]+\)/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/<[^>]+>/g, " ");
  const out: string[] = [];
  const seen = new Set<string>();
  const re = /(?:^|\s)#([\u4e00-\u9fa5A-Za-z][\u4e00-\u9fa5A-Za-z0-9_/-]{0,24})(?=\s|$|[，。,.!?;:：])/g;
  let m = re.exec(cleaned);
  while (m) {
    const tag = m[1].trim();
    if (tag && !/^[0-9a-f]{3,8}$/i.test(tag) && !seen.has(tag)) {
      seen.add(tag);
      out.push(tag);
    }
    m = re.exec(cleaned);
  }
  return out;
}

export function populateItemTags(item: PlanItem): void {
  if (!item || item.isEnd) {
    item.tags = [];
    return;
  }
  const explicit = String(item.section ?? "").trim();
  const isGenericHeading = !explicit || /^今日已搞定|^已完成|^待办与创作/.test(explicit);
  item.section = isGenericHeading ? inferTaskSection(item.displayText || item.text, item.rawLine) : explicit;
  const tags: string[] = [];
  const seen = new Set<string>();
  if (item.section) {
    seen.add(item.section);
    tags.push(item.section);
  }
  for (const tag of extractInlineHashTags(item.displayText || item.text)) {
    if (!seen.has(tag)) {
      seen.add(tag);
      tags.push(tag);
    }
  }
  item.tags = tags;
}

export function isItemRecurring(text: string): boolean {
  if (!text) return false;
  if (EXCEPTION_TEXT_RE.test(text)) return false;
  return RECURRING_TEXT_RE.test(text);
}

export function computeDayProgress(items: PlanItem[], nowMins: number): DayProgress {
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
  const etaHhmm = addMinutesHhmm(nowMins, remainingMins);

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

/** Port of the server's note-vs-CalDAV duplicate detector. */
export function caldavEventMatchesNoteItems(ev: CaldavEvent, noteItems: PlanItem[]): boolean {
  const evUid = String(ev.uid || "").trim().toLowerCase();
  const evKey = ev.normKey || normalizeCalKey(ev.summary);
  for (const it of noteItems) {
    if (evUid && it.rawLine && it.rawLine.toLowerCase().includes(evUid)) return true;
    const itKey = normalizeCalKey(it.displayText || it.rawLine);
    if (!evKey || !itKey) continue;
    if (evKey === itKey) return true;
    if (evKey.length >= 4 && itKey.length >= 4 && (itKey.includes(evKey) || evKey.includes(itKey))) return true;
    if (it.rawTime === ev.hhmm && evKey.length >= 3 && itKey.length >= 3) {
      if (evKey.slice(0, 2) === itKey.slice(0, 2) || evKey.slice(-2) === itKey.slice(-2)) return true;
    }
  }
  return false;
}

export function parseDay(
  content: string | null,
  targetDate: string,
  parts: NowParts,
  sourcePath: string,
  caldav?: { byDate: Record<string, CaldavEvent[]> },
  resolvedText?: Map<number, ResolvedText>,
): DayParseResult {
  const todaySgt = parts.dateStr;
  const isToday = targetDate === todaySgt;
  const isPastDay = targetDate < todaySgt;
  const isFutureDay = targetDate > todaySgt;
  const hasNote = content !== null;
  const frontmatter = hasNote ? parseFrontmatter(content as string) : {};
  const items: PlanItem[] = [];

  if (hasNote) {
    const lines = (content as string).split(/\r?\n/);
    let inDayPlanner = false;
    let lastItem: PlanItem | null = null;
    let currentSection = "";

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (inDayPlanner) {
        const trimmedLine = line.trim();
        if (/^#{2,6}\s+/.test(trimmedLine)) {
          currentSection = trimmedLine.replace(/^#{2,6}\s+/, "").trim();
          lastItem = null;
          continue;
        }
        if (lastItem && /^\s+(?:STARTED|CLOSED):\s*\[/i.test(line)) {
          lastItem.auditLines.push(trimmedLine);
          lastItem.rawBlock += `\n${line}`;
          continue;
        }
        if (lastItem) {
          const subMatch = /^([ \t]+)-\s*\[(.)\]\s+(.+?)\s*$/.exec(line);
          if (subMatch) {
            const subStatus = subMatch[2];
            lastItem.subtodos?.push({
              index: lastItem.subtodos.length,
              line: i + 1,
              indent: subMatch[1],
              status: subStatus,
              done: subStatus === "x" || subStatus === "X",
              cancelled: subStatus === "-",
              text: subMatch[3].trim(),
              rawLine: line,
              displayHtml: "",
              displayText: subMatch[3].trim(),
            });
            continue;
          }
        }
        const match = PLAN_PARSER_REGEX.exec(line);
        if (match && match.groups) {
          const g = match.groups as Record<string, string | undefined>;
          const hrs = Number.parseInt(g.hours ?? "0", 10);
          const mins = Number.parseInt(g.minutes ?? "0", 10);
          const startMins = hrs * 60 + mins;
          const rawTime = `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
          const endTime =
            g.endHours !== undefined && g.endMinutes !== undefined
              ? `${String(Number.parseInt(g.endHours, 10)).padStart(2, "0")}:${g.endMinutes}`
              : null;
          const fullText = (g.statusWord || "") + (g.text || "");
          const trimmed = fullText.trim();
          const isBreak = /^BREAK(?:\b|$)/i.test(trimmed);
          const isEnd = /^END(?:\b|$)/i.test(trimmed);
          const supMatch = /<sup>([\s\S]*?)<\/sup>/i.exec(fullText);
          const subMatch = /<sub>([\s\S]*?)<\/sub>/i.exec(fullText);
          const supMins = supMatch ? parseDurationMins(supMatch[1]) : 0;
          const subMins = subMatch ? parseDurationMins(subMatch[1]) : 0;

          const item: PlanItem = {
            date: targetDate,
            source: "note",
            isRecurring: false,
            line: i + 1,
            rawLine: line,
            rawBlock: line,
            section: currentSection,
            status: g.completion ?? " ",
            statusWord: (g.statusWord || "").trim().toUpperCase(),
            rawTime,
            endTime,
            startMins,
            supLabel: supMatch ? supMatch[1].trim() : "",
            subLabel: subMatch ? subMatch[1].trim() : "",
            supMins,
            subMins,
            durationMins: Math.max(supMins || 15, 5),
            isBreak,
            isEnd,
            isPast: false,
            isCurrent: false,
            isLoopEligible: LOOP_ELIGIBLE_RE.test(fullText),
            hasCaldav: g.completion === "<" || fullText.includes("📅") || /\^cal-/i.test(line),
            hasEmbed: fullText.includes("![["),
            hasAnchor: /(?<!#)\^[A-Za-z0-9_-]+/.test(line),
            text: fullText,
            displayHtml: "",
            displayText: "",
            auditLines: [],
            subtodos: [],
          };
          items.push(item);
          lastItem = item;
          if (isEnd) inDayPlanner = false;
        } else if (trimmedLine === "---") {
          lastItem = null;
          inDayPlanner = false;
        } else {
          lastItem = null;
        }
      } else if (line.trim().endsWith("# Day Planner")) {
        inDayPlanner = true;
      }
    }
  }

  for (const item of items) {
    const preResolved = resolvedText?.get(item.line);
    if (preResolved) {
      item.displayHtml = preResolved.html;
      item.displayText = preResolved.plain;
      for (const sub of item.subtodos ?? []) {
        const sres = resolveTaskText(sub.text);
        sub.displayHtml = sres.html;
        sub.displayText = sres.plain;
      }
      continue;
    }
    try {
      const res = resolveTaskText(item.text);
      item.displayHtml = res.html;
      item.displayText = res.plain;
    } catch {
      item.displayHtml = escapeHtml(item.text);
      item.displayText = item.text;
    }
    for (const sub of item.subtodos ?? []) {
      try {
        const sres = resolveTaskText(sub.text);
        sub.displayHtml = sres.html;
        sub.displayText = sres.plain;
      } catch {
        sub.displayHtml = escapeHtml(sub.text);
        sub.displayText = sub.text;
      }
    }
  }

  for (const item of items) {
    if (item.isEnd) continue;
    const probeText = item.displayText || item.text || item.rawLine;
    const nk = normalizeCalKey(probeText);
    item.isRecurring = isItemRecurring(probeText);
    const ancMatch = /(?:^|\s)(\^[A-Za-z0-9_-]{4,})(?=\s|$)/.exec(item.rawLine || "");
    const tmplAnchorMatch = item.status === "?" && ancMatch ? /^\^todo-\d{8}-([0-9a-f]{6})$/.exec(ancMatch[1]) : null;
    let cKey = "";
    if (tmplAnchorMatch) cKey = `tmpl::${tmplAnchorMatch[1]}::${nk}`;
    else if (ancMatch) cKey = `ref::${sourcePath}#${ancMatch[1]}`.toLowerCase();
    else if (!item.isRecurring && item.hasCaldav && nk.length >= 4) cKey = `cal1::${nk}`;
    item.canonicalKey = cKey;
  }

  // Merge CalDAV events for this day (same rules as parseDayWithCaldav).
  if (caldav?.byDate) {
    const dayEvents = caldav.byDate[targetDate] ?? [];
    const noteItemsOnly = items.filter((it) => !it.isEnd);
    let synthIdx = 0;
    const toAppend: PlanItem[] = [];
    for (const ev of dayEvents) {
      if (hasNote && caldavEventMatchesNoteItems(ev, noteItemsOnly)) continue;
      synthIdx += 1;
      const supLabel = ev.durationMins > 0 ? `${ev.durationMins}m` : "";
      const summary = ev.summary || "";
      const rawLine = `- [<] ${ev.hhmm} ${summary}${supLabel ? ` <sup>${supLabel}</sup>` : ""}`;
      toAppend.push({
        date: targetDate,
        source: "caldav",
        caldavUid: ev.uid || "",
        isRecurring: Boolean(ev.isRecurring),
        isAllDay: Boolean(ev.isAllDay),
        line: -synthIdx,
        rawLine,
        rawBlock: rawLine,
        section: "CalDAV",
        status: "<",
        statusWord: "CAL",
        rawTime: ev.hhmm,
        endTime: null,
        startMins: ev.startMins ?? (Number(ev.hhmm.slice(0, 2)) * 60 + Number(ev.hhmm.slice(3, 5))),
        supLabel,
        subLabel: "",
        supMins: ev.durationMins || 0,
        subMins: 0,
        durationMins: Math.max(ev.durationMins || 15, 5),
        isBreak: false,
        isEnd: false,
        isPast: isPastDay || (isToday && (Number(ev.hhmm.slice(0, 2)) * 60 + Number(ev.hhmm.slice(3, 5))) < parts.minsOfDay),
        isCurrent: false,
        isLoopEligible: LOOP_ELIGIBLE_RE.test(summary),
        hasCaldav: true,
        hasEmbed: summary.includes("![["),
        hasAnchor: false,
        text: summary,
        displayHtml: "",
        displayText: summary,
        auditLines: [],
      });
    }
    for (const item of toAppend) {
      try {
        const res = resolveTaskText(item.text);
        item.displayHtml = res.html;
        item.displayText = res.plain;
      } catch {
        item.displayHtml = escapeHtml(item.text);
        item.displayText = item.text;
      }
      item.canonicalKey = item.isRecurring ? `cal::${normalizeCalKey(item.text)}` : `cal1::${normalizeCalKey(item.text)}`;
    }
    items.push(...toAppend);
  }

  for (const item of items) populateItemTags(item);
  items.sort((a, b) => a.startMins - b.startMins || a.line - b.line);

  let current: DayParseResult["current"] = null;
  let next: DayParseResult["next"] = null;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const nxt = items[i + 1];
    if (nxt) {
      const gap = nxt.startMins - item.startMins;
      item.durationMins = gap > 0 ? gap : Math.max(item.supMins || 10, 5);
    }
    if (isToday) {
      if (item.startMins <= parts.minsOfDay && (item.isEnd || (nxt && parts.minsOfDay < nxt.startMins))) {
        item.isCurrent = true;
        current = {
          line: item.line,
          rawTime: item.rawTime,
          startMins: item.startMins,
          displayText: item.displayText,
          status: item.status,
        };
        if (item.isEnd) item.isPast = true;
        next = item.isEnd
          ? null
          : nxt
            ? {
                line: nxt.line,
                rawTime: nxt.rawTime,
                startMins: nxt.startMins,
                displayText: nxt.displayText,
                minsUntil: Math.max(0, nxt.startMins - parts.minsOfDay),
              }
            : null;
      } else if (item.startMins < parts.minsOfDay) {
        item.isPast = true;
      }
    } else if (isPastDay) {
      item.isPast = true;
    }
  }

  const doingItem = items.find((it) => it.status === "/" && !it.isEnd);
  if (doingItem && isToday) {
    current = {
      line: doingItem.line,
      rawTime: doingItem.rawTime,
      startMins: doingItem.startMins,
      displayText: doingItem.displayText,
      status: doingItem.status,
    };
  }

  const progress = computeDayProgress(items, parts.minsOfDay);

  return {
    date: targetDate,
    today: todaySgt,
    isToday,
    isPast: isPastDay,
    isFuture: isFutureDay,
    hasNote,
    exists: hasNote,
    nowHhmm: parts.hhmm,
    nowMins: parts.minsOfDay,
    sourcePath,
    frontmatter,
    items,
    progress,
    current,
    next,
  };
}

// -------------------------------------------------------------- line handling

export function cleanTaskBodyForReset(rawLine: string): { time: string; body: string } | null {
  const m =
    /^\s*-\s*\[[^\]]\]\s*(?:(?:TODO|DOING|DONE)\s+)?(\d{1,2}:\d{2})(?:\s*-\s*\d{1,2}:\d{2})?\s*(?:<sub>[\s\S]*?<\/sub>\s*)?(?:(?:TODO|DOING|DONE)\s+)?(.*)$/i.exec(
      rawLine,
    );
  if (!m) return null;
  return { time: m[1].padStart(5, "0"), body: m[2].trim() };
}

export function normalizeRawTaskLine(rawLine: string): string {
  const s = String(rawLine || "").replace(/\r?\n/g, " ").trim();
  const m =
    /^(\s*-\s*\[)(.)(\]\s*)((?:\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s+)?(?:<sub>[\s\S]*?<\/sub>\s+)?)?(TODO|DOING|DONE)(\s+[\s\S]*|\s*)$/i.exec(
      s,
    );
  if (!m) return s;
  const [, pre, , mid, timeSub, word, rest] = m;
  const mk = word.toUpperCase() === "DONE" ? "x" : word.toUpperCase() === "DOING" ? "/" : " ";
  const remainder = (rest ?? "").replace(/^\s+/, "");
  return `${pre}${mk}${mid}${timeSub ?? ""}${remainder}`.replace(/\s+$/, "");
}

function replaceMarker(line: string, marker: string): string {
  return line.replace(/^(\s*-\s*\[)[^\]](\])/, `$1${marker}$2`);
}

function splitLines(content: string): { lines: string[]; eol: string; trailing: boolean } {
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const normalized = content.replace(/\r\n/g, "\n");
  const trailing = normalized.endsWith("\n");
  const body = trailing ? normalized.slice(0, -1) : normalized;
  return { lines: body.length === 0 ? [] : body.split("\n"), eol, trailing };
}

function joinLines(doc: { lines: string[]; eol: string; trailing: boolean }): string {
  const body = doc.lines.join(doc.eol);
  return doc.trailing ? `${body}${doc.eol}` : body;
}

function findTaskLine(lines: string[], payload: { line?: number; keyword?: string; rawLine?: string }): number {
  const rawLine = typeof payload.rawLine === "string" ? payload.rawLine : "";
  if (rawLine) {
    const exact = lines.findIndex((line) => line === rawLine);
    if (exact >= 0) return exact;
  }
  const keyword = String(payload.keyword || "").trim();
  const lineNo = Number(payload.line);
  if (keyword) {
    const norm = keyword.toLowerCase();
    const byKeyword = lines.findIndex((line) => {
      if (!PLAN_PARSER_REGEX.test(line)) return false;
      const probe = normalizeCalKey(resolveTaskText(line.replace(/^\s*-\s*\[[^\]]\]\s*/, "")).plain);
      return probe.includes(normalizeCalKey(norm)) || line.toLowerCase().includes(norm);
    });
    if (byKeyword >= 0) return byKeyword;
  }
  if (Number.isFinite(lineNo) && lineNo >= 1 && lineNo <= lines.length) {
    const idx = lineNo - 1;
    if (PLAN_PARSER_REGEX.test(lines[idx])) return idx;
  }
  return -1;
}

function insertTaskLine(lines: string[], newLine: string, section?: string): string[] {
  const headingIdx = section
    ? lines.findIndex((line) => {
        const m = /^#{2,6}\s+(.*)$/.exec(line.trim());
        return Boolean(m && m[1].trim().toLowerCase() === section.toLowerCase());
      })
    : -1;
  if (headingIdx >= 0) {
    let insertAt = headingIdx + 1;
    for (let i = headingIdx + 1; i < lines.length; i += 1) {
      if (/^#{2,6}\s+/.test(lines[i].trim())) break;
      if (PLAN_PARSER_REGEX.test(lines[i])) insertAt = i + 1;
    }
    lines.splice(insertAt, 0, newLine);
    return lines;
  }
  let lastTask = -1;
  for (let i = 0; i < lines.length; i += 1) if (PLAN_PARSER_REGEX.test(lines[i])) lastTask = i;
  if (lastTask >= 0) {
    let end = lastTask;
    for (let i = lastTask + 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.trim() === "") break;
      if (/^\s+/.test(line)) {
        end = i;
        continue;
      }
      break;
    }
    lines.splice(end + 1, 0, newLine);
    return lines;
  }
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  if (lines.length > 0) lines.push("");
  if (!lines.some((line) => line.trim().endsWith("# Day Planner"))) lines.push("## Day Planner", "");
  lines.push(newLine, "");
  return lines;
}

function sortTaskBlock(lines: string[], sortBy: "time" | "sup"): string[] {
  const start = lines.findIndex((line) => PLAN_PARSER_REGEX.test(line));
  if (start < 0) return lines;
  let end = start;
  for (let i = start; i < lines.length; i += 1) {
    if (PLAN_PARSER_REGEX.test(lines[i]) || /^\s+/.test(lines[i])) end = i;
    else if (lines[i].trim() === "" && i + 1 < lines.length && /^\s+/.test(lines[i + 1])) end = i;
    else if (lines[i].trim() === "---" || /^#{2,6}\s+/.test(lines[i].trim())) break;
  }
  const block = lines.slice(start, end + 1);
  const items: string[][] = [];
  for (const line of block) {
    if (PLAN_PARSER_REGEX.test(line) || items.length === 0) items.push([line]);
    else items[items.length - 1].push(line);
  }
  const keyOf = (item: string[]): number => {
    const m = PLAN_PARSER_REGEX.exec(item[0]);
    if (!m || !m.groups) return Number.POSITIVE_INFINITY;
    if (sortBy === "time") {
      return Number.parseInt(m.groups.hours, 10) * 60 + Number.parseInt(m.groups.minutes, 10);
    }
    const sup = /<sup>([\s\S]*?)<\/sup>/i.exec(item[0]);
    return sup ? parseDurationMins(sup[1]) : Number.POSITIVE_INFINITY;
  };
  const withIndex = items.map((item, index) => ({ item, index, key: keyOf(item) }));
  withIndex.sort((a, b) => {
    if (a.key !== b.key) return a.key - b.key;
    return a.index - b.index;
  });
  const reordered = withIndex.flatMap((entry) => entry.item);
  lines.splice(start, block.length, ...reordered);
  return lines;
}

export interface ActionPayload {
  action: string;
  date?: string;
  line?: number;
  keyword?: string;
  rawLine?: string;
  rawBlock?: string;
  newLine?: string;
  oldLine?: string;
  marker?: string;
  time?: string;
  duration?: number;
  loop?: number | string;
  reason?: string;
  title?: string;
  section?: string;
  doing?: boolean;
  push?: boolean;
  sortBy?: "time" | "sup";
  mark?: string;
  after?: string;
  setStartNow?: boolean;
  hasEmbed?: boolean;
  parentLine?: number;
  parentRawLine?: string;
  subIndex?: number;
  subRawLine?: string;
  text?: string;
  done?: boolean;
}

export interface ActionResult {
  content: string;
  changed: boolean;
  note?: string;
}

/** Apply one Day Planner action to the raw daily-note markdown. */
export function applyAction(content: string, payload: ActionPayload, parts: NowParts): ActionResult {
  const doc = splitLines(content);
  const lines = doc.lines;
  const action = String(payload.action || "").trim();

  const commit = (changed: boolean, note?: string): ActionResult => ({
    content: joinLines(doc),
    changed,
    note,
  });

  if (action === "done") {
    const idx = findTaskLine(lines, payload);
    if (idx < 0) return { content, changed: false, note: "not found" };
    const raw = lines[idx];
    const parsed = cleanTaskBodyForReset(raw);
    const nowMins = parts.minsOfDay;
    let duration = Number(payload.duration);
    if (!Number.isFinite(duration) || duration <= 0) {
      const startMins = parsed ? Number.parseInt(parsed.time.slice(0, 2), 10) * 60 + Number.parseInt(parsed.time.slice(3, 5), 10) : NaN;
      duration = Number.isFinite(startMins) && nowMins > startMins ? nowMins - startMins : 0;
    }
    const sup = /<sup>([\s\S]*?)<\/sup>/i.exec(raw);
    const supMins = sup ? parseDurationMins(sup[1]) : 0;
    if (duration <= 0 && supMins > 0) duration = supMins;
    let body = raw.replace(/^(\s*-\s*\[)[^\]](\]\s*)/, "$1x$2");
    body = body.replace(/^(\s*-\s*\[x\]\s*(?:\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s+)?)(?:TODO|DOING|DONE)\s+/i, "$1");
    if (!/^(\s*-\s*\[x\]\s*(?:\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s+)?)DONE\b/i.test(body)) {
      body = body.replace(/^(\s*-\s*\[x\]\s*)(?=\d{1,2}:\d{2})/, "$1DONE ");
      if (!/\bDONE\b/.test(body)) body = body.replace(/^(\s*-\s*\[x\]\s*)/, "$1DONE ");
    }
    if (duration > 0) {
      body = body.replace(/\s*<sub>[\s\S]*?<\/sub>\s*/i, " ");
      body = `${body.trimEnd()} <sub>${Math.round(duration)}m</sub>`;
    }
    if (!/(?<!#)\^[A-Za-z0-9_-]+/.test(body)) {
      body = `${body}\n  STARTED: [${parts.stamp}]\n  CLOSED: [${parts.stamp}]`;
    }
    lines[idx] = body;
    return commit(true, "done");
  }

  if (action === "doing") {
    const rawBlock = String(payload.rawBlock || payload.rawLine || "");
    let idx = lines.findIndex((line) => line === (rawBlock.split("\n")[0] || ""));
    if (idx < 0) idx = findTaskLine(lines, payload);
    if (idx < 0) return { content, changed: false, note: "not found" };
    const firstLine = lines[idx];
    const parsed = cleanTaskBodyForReset(firstLine);
    if (!parsed) return { content, changed: false, note: "cannot parse" };
    const useTime = payload.setStartNow ? parts.hhmm : parsed.time;
    const hasAnchor = /(?<!#)\^[A-Za-z0-9_-]+/.test(parsed.body);
    lines[idx] = hasAnchor
      ? `- [/] ${useTime} DOING ${parsed.body}`
      : `- [/] ${useTime} DOING ${parsed.body}\n  STARTED: [${parts.stamp}]`;
    sortTaskBlock(lines, "time");
    return commit(true, "doing");
  }

  if (action === "postpone") {
    const idx = findTaskLine(lines, payload);
    if (idx < 0) return { content, changed: false, note: "not found" };
    const reason = String(payload.reason || "").trim();
    let newLine = replaceMarker(lines[idx], ">");
    if (reason && !newLine.includes(reason)) {
      newLine = /<sup>/.test(newLine)
        ? newLine.replace(/(\s*<sup>)/, `（${reason}）$1`)
        : `${newLine}（${reason}）`;
    }
    lines[idx] = newLine;
    return commit(true, "postpone");
  }

  if (action === "setMarker") {
    const idx = findTaskLine(lines, payload);
    if (idx < 0) return { content, changed: false, note: "not found" };
    let next = replaceMarker(lines[idx], String(payload.marker ?? " ").slice(0, 1) || " ");
    const time = String(payload.time || "");
    if (/^\d{1,2}:\d{2}$/.test(time) && /^(\s*-\s*\[[^\]]\]\s*)(?=\d{1,2}:\d{2})/.test(next)) {
      next = next.replace(/^(\s*-\s*\[[^\]]\]\s*)(\d{1,2}:\d{2})/, (_m, head: string) => `${head}${time}`);
    }
    lines[idx] = next
      .replace(/^(\s*-\s*\[[^\]]\]\s*(?:\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s+)?)(?:TODO|DOING|DONE)\s+/i, "$1")
      .replace(/\n\s*(?:STARTED|CLOSED):\s*\[[^\]]*\]/gi, "");
    return commit(true, "setMarker");
  }

  if (action === "editLine") {
    const newLine = String(payload.newLine ?? "");
    if (!newLine) return { content, changed: false, note: "missing newLine" };
    const oldLine = String(payload.oldLine ?? "");
    let idx = oldLine ? lines.findIndex((line) => line === oldLine) : -1;
    if (idx < 0) idx = findTaskLine(lines, payload);
    if (idx < 0) return { content, changed: false, note: "not found" };
    lines.splice(idx, 1, ...newLine.split(/\r?\n/));
    return commit(true, "editLine");
  }

  if (action === "add") {
    const rawLineInput = typeof payload.rawLine === "string" ? payload.rawLine.replace(/\r?\n/g, " ").trim() : "";
    let newLine = "";
    if (rawLineInput) {
      newLine = normalizeRawTaskLine(rawLineInput);
      const stripped = newLine
        .replace(/^-\s*\[[^\]]\]\s*/, "")
        .replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*/, "")
        .replace(/^(?:TODO|DOING|DONE)\s+/i, "")
        .replace(/<(?:sup|sub)>[\s\S]*?<\/(?:sup|sub)>/gi, "")
        .trim();
      if (!stripped) return { content, changed: false, note: "missing task content" };
    } else {
      const title = String(payload.title || "").trim();
      if (!title) return { content, changed: false, note: "missing title" };
      const isDoing = payload.doing === true || /^DOING\s+/i.test(title);
      const time = typeof payload.time === "string" && /^\d{1,2}:\d{2}$/.test(payload.time.trim()) ? payload.time.trim().padStart(5, "0") : "";
      const duration = Number(payload.duration);
      const marker = isDoing ? "/" : payload.push === true ? ">" : " ";
      const bodyTitle = title.replace(/^(?:TODO|DOING|DONE)\s+/i, "");
      newLine = `- [${marker}]${time ? ` ${time}` : ""} ${isDoing ? "DOING " : ""}${bodyTitle}${Number.isFinite(duration) && duration > 0 ? ` <sup>${Math.round(duration)}m</sup>` : ""}`;
    }
    const section = typeof payload.section === "string" ? payload.section.trim() : "";
    insertTaskLine(lines, newLine, section);
    if (/^\s*-\s*\[(?:\/|x|X|!)\]/.test(newLine)) sortTaskBlock(lines, "time");
    return commit(true, "add");
  }

  if (action === "reorder") {
    sortTaskBlock(lines, payload.sortBy === "sup" ? "sup" : "time");
    return commit(true, "reorder");
  }

  if (action === "gather") {
    const mark = String(payload.mark || "[!]").trim();
    const after = String(payload.after || "[x]").trim();
    const marker = mark.replace(/[[\]]/g, "").slice(0, 1) || "!";
    const afterMarker = after.replace(/[[\]]/g, "").slice(0, 1) || "x";
    const gathered: string[] = [];
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const m = /^\s*-\s*\[(.)\]/.exec(lines[i]);
      if (m && m[1] === marker) {
        gathered.unshift(lines[i]);
        lines.splice(i, 1);
      }
    }
    if (gathered.length === 0) return commit(false, "gather");
    let anchor = -1;
    for (let i = 0; i < lines.length; i += 1) {
      const m = /^\s*-\s*\[(.)\]/.exec(lines[i]);
      if (m && m[1] === afterMarker) anchor = i;
    }
    const at = anchor >= 0 ? anchor + 1 : lines.length;
    lines.splice(at, 0, ...gathered);
    return commit(true, "gather");
  }

  if (
    action === "toggleSubtodo" ||
    action === "addSubtodo" ||
    action === "deleteSubtodo" ||
    action === "editSubtodo"
  ) {
    let parentIdx = -1;
    const parentRaw = String(payload.parentRawLine || "").trim();
    if (parentRaw) parentIdx = lines.findIndex((line) => line.trim() === parentRaw);
    if (parentIdx < 0 && Number.isFinite(Number(payload.parentLine))) {
      const candidate = Number(payload.parentLine) - 1;
      if (candidate >= 0 && candidate < lines.length) parentIdx = candidate;
    }
    if (parentIdx < 0) return { content, changed: false, note: "parent not found" };
    let subStart = parentIdx + 1;
    while (subStart < lines.length && !/^[ \t]+-\s*\[.\]/.test(lines[subStart])) {
      if (lines[subStart].trim() === "" || PLAN_PARSER_REGEX.test(lines[subStart])) break;
      subStart += 1;
    }
    const subLines: number[] = [];
    for (let i = subStart; i < lines.length; i += 1) {
      if (/^[ \t]+-\s*\[.\]/.test(lines[i])) subLines.push(i);
      else break;
    }
    const subIndex = Number(payload.subIndex);
    const targetLineNo = Number.isFinite(subIndex) ? subLines[subIndex] : -1;

    if (action === "addSubtodo") {
      const text = String(payload.text || "").trim();
      if (!text) return { content, changed: false, note: "missing text" };
      const at = subLines.length > 0 ? subLines[subLines.length - 1] + 1 : parentIdx + 1;
      lines.splice(at, 0, `  - [ ] ${text}`);
      return commit(true, "addSubtodo");
    }
    if (targetLineNo < 0) return { content, changed: false, note: "subtodo not found" };
    if (action === "deleteSubtodo") {
      lines.splice(targetLineNo, 1);
      return commit(true, "deleteSubtodo");
    }
    if (action === "editSubtodo") {
      const text = String(payload.text || "").replace(/\r?\n/g, " ").trim();
      if (!text) return { content, changed: false, note: "missing text" };
      lines[targetLineNo] = lines[targetLineNo].replace(/^([ \t]+-\s*\[.\]\s+).*$/, `$1${text}`);
      return commit(true, "editSubtodo");
    }
    const current = /^([ \t]+-\s*\[)(.)(\])/.exec(lines[targetLineNo]);
    const done = payload.done === true;
    const nextMarker = done ? "x" : " ";
    lines[targetLineNo] = current
      ? `${current[1]}${nextMarker}${current[3]}${lines[targetLineNo].slice(current[0].length)}`
      : lines[targetLineNo];
    return commit(true, "toggleSubtodo");
  }

  return { content, changed: false, note: `unsupported action: ${action}` };
}

/** Path helper matching the plugin's `notes/<dir>/<date>.md` layout. */
export function dailyNotePath(dir: string, date: string): string {
  const clean = String(dir || "notes/dailynotes").replace(/^\/+|\/+$/g, "");
  return `${clean}/${date}.md`;
}
