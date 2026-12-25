import type {
  AddTaskInput,
  DayPlan,
  DayTask,
  PlanStats,
  Point,
  Rect,
  TaskStatus,
} from "./types";

/**
 * Obsidian Day Planner grammar support.
 *
 * Task line:      - [ ] 09:00 任务 <sup>25m</sup> <sub>18m</sub> #tag ^anchor 📅 2026-12-25
 * Markers:        [ ] todo  [/] doing  [x]/[X] done  [<] fixed  [>] forwarded
 *                 [!] important  [?] question  [-] cancelled
 * Nesting:        two/four-space indented sub-todos under a parent task
 *
 * Every mutation is line-level and lossless: untouched lines are returned byte
 * for byte, so frontmatter, comments and unknown Obsidian plugins survive.
 */

const TASK_LINE = /^([ \t]*)[-*+][ \t]+\[(.)\][ \t]*([\s\S]*)$/;
const HEADING_LINE = /^[ \t]{0,3}(#{1,6})[ \t]+(.*)$/;
const FENCE_LINE = /^[ \t]*(?:```|~~~)/;
const TIME_PREFIX = /^(\d{1,2}):(\d{2})(?:[ \t]*(?:-|–|—|~|to)[ \t]*(\d{1,2}):(\d{2}))?[ \t]*/;
const SUP_TAG = /<sup>[ \t]*(\d+(?:\.\d+)?)[ \t]*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)?[ \t]*<\/sup>/i;
const SUB_TAG = /<sub>[ \t]*(\d+(?:\.\d+)?)[ \t]*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)?[ \t]*<\/sub>/i;
const SUP_TAG_G = /<sup>[ \t]*(\d+(?:\.\d+)?)[ \t]*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)?[ \t]*<\/sup>/gi;
const SUB_TAG_G = /<sub>[ \t]*(\d+(?:\.\d+)?)[ \t]*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)?[ \t]*<\/sub>/gi;
const TAG_PATTERN = /(^|[ \t])#([\p{L}\p{N}_/-]+)/gu;
const ANCHOR_PATTERN = /[ \t]+\^([A-Za-z0-9-]+)[ \t]*$/;
const WIKILINK_PATTERN = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
const DUE_PATTERN = /📅[ \t]*(\d{4}-\d{2}-\d{2})/u;
const STATUS_WORD = /^(DONE|DOING|TODO|CANCELED|CANCELLED|POSTPONED)[ \t]+/i;
const COMMENT_PATTERN = /%%[\s\S]*?%%/g;

const MARKER_TO_STATUS: Record<string, TaskStatus> = {
  " ": "todo",
  "/": "doing",
  x: "done",
  X: "done",
  "<": "fixed",
  ">": "postponed",
  "!": "important",
  "?": "question",
  "-": "cancelled",
};

const DEFAULT_MARKER = " ";

export function statusFromMarker(marker: string): TaskStatus {
  return MARKER_TO_STATUS[marker] ?? "todo";
}

export function isDoneStatus(status: TaskStatus): boolean {
  return status === "done";
}

export function markerForStatus(status: TaskStatus): string {
  switch (status) {
    case "doing":
      return "/";
    case "done":
      return "x";
    case "fixed":
      return "<";
    case "postponed":
      return ">";
    case "important":
      return "!";
    case "question":
      return "?";
    case "cancelled":
      return "-";
    default:
      return DEFAULT_MARKER;
  }
}

function indentWidth(line: string): number {
  const match = /^([ \t]*)/.exec(line);
  if (!match) return 0;
  let width = 0;
  for (const ch of match[1]) width += ch === "\t" ? 2 : 1;
  return width;
}

function unitToMinutes(value: number, unit: string | undefined): number {
  if (!unit) return value;
  const lower = unit.toLowerCase();
  if (lower.startsWith("h")) return value * 60;
  return value;
}

/** `"09:30"` → 570. Returns null for anything unparseable. */
export function timeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function minutesToTime(total: number): string {
  const wrapped = ((Math.round(total) % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

interface TimeParts {
  startTime: string | null;
  endTime: string | null;
  rest: string;
}

function extractTime(body: string): TimeParts {
  const withoutStatus = body.replace(STATUS_WORD, "");
  const match = TIME_PREFIX.exec(withoutStatus);
  if (!match) return { startTime: null, endTime: null, rest: body };
  const startHour = Number(match[1]);
  const startMinute = Number(match[2]);
  if (startHour > 23 || startMinute > 59) return { startTime: null, endTime: null, rest: body };
  const startTime = `${String(startHour).padStart(2, "0")}:${String(startMinute).padStart(2, "0")}`;
  let endTime: string | null = null;
  if (match[3] !== undefined && match[4] !== undefined) {
    const endHour = Number(match[3]);
    const endMinute = Number(match[4]);
    if (endHour <= 23 && endMinute <= 59) {
      endTime = `${String(endHour).padStart(2, "0")}:${String(endMinute).padStart(2, "0")}`;
    }
  }
  return { startTime, endTime, rest: withoutStatus.slice(match[0].length) };
}

/**
 * Flatten inline Obsidian markup so the panel can render a readable title.
 * Tags, estimate/actual tags, anchors, due dates, wiki-links and comments are
 * all removed; the raw line is kept on the task for editing.
 */
export function cleanDisplayText(text: string, options: { keepTime?: boolean } = {}): string {
  let out = text;
  out = out.replace(COMMENT_PATTERN, " ");
  out = out.replace(WIKILINK_PATTERN, (_match, target: string, label?: string) =>
    (label ?? target).trim(),
  );
  out = out.replace(SUP_TAG_G, " ").replace(SUB_TAG_G, " ");
  out = out.replace(DUE_PATTERN, " ");
  out = out.replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/, " ");
  out = out.replace(TAG_PATTERN, (_match, prefix: string) => (prefix === " " ? " " : ""));
  if (!options.keepTime) out = out.replace(TIME_PREFIX, " ");
  out = out.replace(STATUS_WORD, " ");
  out = out.trimStart();
  out = out.replace(STATUS_WORD, " ");
  out = out.replace(/[ \t]{2,}/g, " ");
  out = out.replace(/^[\s:·\-–—]+|[\s:·\-–—]+$/g, "");
  return out.trim();
}

function collectTags(text: string): string[] {
  const tags: string[] = [];
  TAG_PATTERN.lastIndex = 0;
  let match = TAG_PATTERN.exec(text);
  while (match) {
    const tag = match[2].trim();
    if (tag && !tags.includes(tag)) tags.push(tag);
    match = TAG_PATTERN.exec(text);
  }
  return tags;
}

export function parseTaskLine(line: string, lineIndex: number, section: string | null): DayTask | null {
  const match = TASK_LINE.exec(line);
  if (!match) return null;
  const indent = indentWidth(line);
  const marker = match[2];
  const body = match[3] ?? "";
  const { startTime, endTime, rest } = extractTime(body);
  const supMatch = SUP_TAG.exec(rest);
  const subMatch = SUB_TAG.exec(rest);
  const dueMatch = DUE_PATTERN.exec(rest);
  const anchorMatch = ANCHOR_PATTERN.exec(rest);
  const title = rest.trim();
  return {
    id: `L${lineIndex}`,
    lineIndex,
    indent,
    rawLine: line,
    marker,
    status: statusFromMarker(marker),
    title,
    displayTitle: cleanDisplayText(title, { keepTime: false }),
    startTime,
    endTime,
    estimateMinutes: supMatch ? unitToMinutes(Number(supMatch[1]), supMatch[2]) : null,
    actualMinutes: subMatch ? unitToMinutes(Number(subMatch[1]), subMatch[2]) : null,
    tags: collectTags(rest),
    anchor: anchorMatch ? anchorMatch[1] : null,
    dueDate: dueMatch ? dueMatch[1] : null,
    section,
    subtasks: [],
    descendantIds: [],
  };
}

function computeStats(flat: DayTask[]): PlanStats {
  const total = flat.length;
  const done = flat.filter((task) => task.status === "done").length;
  const doing = flat.filter((task) => task.status === "doing").length;
  const todo = flat.filter((task) => task.status === "todo").length;
  const postponed = flat.filter((task) => task.status === "postponed").length;
  const scheduled = flat.filter((task) => task.startTime !== null).length;
  return {
    total,
    done,
    doing,
    todo,
    postponed,
    scheduled,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}

export function parseDayPlan(markdown: string, date: string): DayPlan {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const roots: DayTask[] = [];
  const flat: DayTask[] = [];
  const sections: string[] = [];
  let section: string | null = null;
  let inFrontmatter = false;
  let inFence = false;
  const stack: DayTask[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && line.trim() === "---") {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (line.trim() === "---") inFrontmatter = false;
      continue;
    }
    if (FENCE_LINE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const heading = HEADING_LINE.exec(line);
    if (heading) {
      section = heading[2].trim();
      if (section && !sections.includes(section)) sections.push(section);
      stack.length = 0;
      continue;
    }
    const task = parseTaskLine(line, i, section);
    if (!task) continue;
    flat.push(task);
    while (stack.length > 0 && stack[stack.length - 1].indent >= task.indent) stack.pop();
    if (stack.length === 0) roots.push(task);
    else stack[stack.length - 1].subtasks.push(task);
    stack.push(task);
  }

  for (const task of flat) {
    const ids: string[] = [];
    const walk = (node: DayTask): void => {
      for (const child of node.subtasks) {
        ids.push(child.id);
        walk(child);
      }
    };
    walk(task);
    task.descendantIds = ids;
  }

  return {
    date,
    tasks: roots,
    sections,
    rawMarkdown: markdown,
    updatedAt: Date.now(),
    stats: computeStats(flat),
  };
}

/** Every task in document order, parents before children. */
export function flattenTasks(plan: DayPlan): DayTask[] {
  const out: DayTask[] = [];
  const walk = (tasks: DayTask[]): void => {
    for (const task of tasks) {
      out.push(task);
      walk(task.subtasks);
    }
  };
  walk(plan.tasks);
  return out;
}

/**
 * Lossless serializer. Parsed plans keep their original markdown, so this is a
 * passthrough; it only rebuilds text for plans created programmatically.
 */
export function serializeDayPlan(plan: DayPlan): string {
  if (plan.rawMarkdown && plan.rawMarkdown.trim().length > 0) return plan.rawMarkdown;
  const lines: string[] = [];
  const walk = (tasks: DayTask[], depth: number): void => {
    for (const task of tasks) {
      lines.push(`${"  ".repeat(depth)}- [${task.marker}] ${task.title}`.trimEnd());
      walk(task.subtasks, depth + 1);
    }
  };
  walk(plan.tasks, 0);
  return lines.join("\n");
}

interface Doc {
  lines: string[];
  eol: "\n" | "\r\n";
  hadTrailingNewline: boolean;
}

function splitDoc(markdown: string): Doc {
  const eol: "\n" | "\r\n" = markdown.includes("\r\n") ? "\r\n" : "\n";
  const normalized = markdown.replace(/\r\n/g, "\n");
  const hadTrailingNewline = normalized.endsWith("\n");
  const body = hadTrailingNewline ? normalized.slice(0, -1) : normalized;
  return { lines: body.length === 0 ? [] : body.split("\n"), eol, hadTrailingNewline };
}

function joinDoc(doc: Doc): string {
  const body = doc.lines.join(doc.eol);
  return doc.hadTrailingNewline ? `${body}${doc.eol}` : body;
}

function lineIndexFromId(id: string): number | null {
  const match = /^L(\d+)$/.exec(id.trim());
  return match ? Number(match[1]) : null;
}

function replaceMarker(line: string, marker: string): string {
  return line.replace(/^([ \t]*[-*+][ \t]+)\[.\]([ \t]*)/, (_match, head: string, tail: string) => {
    return `${head}[${marker}]${tail}`;
  });
}

function editBody(line: string, edit: (body: string) => string): string {
  const match = /^([ \t]*[-*+][ \t]+\[.\])([ \t]*)([\s\S]*)$/.exec(line);
  if (!match) return line;
  return `${match[1]}${match[2]}${edit(match[3])}`;
}

function insertAfterTime(body: string, token: string): string {
  const withoutStatus = body.replace(STATUS_WORD, "");
  const match = TIME_PREFIX.exec(withoutStatus);
  if (!match) return `${token}${withoutStatus.trimStart()}`;
  const head = withoutStatus.slice(0, match[0].length);
  const rest = withoutStatus.slice(match[0].length).trimStart();
  return `${head}${token}${rest}`;
}

function withStateWord(body: string, word: "DONE" | "DOING"): string {
  const stripped = stripStateWord(body);
  return insertAfterTime(stripped, `${word} `);
}

/** Remove a DONE/DOING/TODO token, both before and after a leading time. */
function stripStateWord(body: string): string {
  const match = TIME_PREFIX.exec(body);
  if (match) {
    const head = body.slice(0, match[0].length);
    const rest = body.slice(match[0].length).replace(STATUS_WORD, "");
    return `${head}${rest}`;
  }
  return body.replace(STATUS_WORD, "");
}

function mutateLine(markdown: string, id: string, edit: (line: string) => string): string {
  const index = lineIndexFromId(id);
  if (index === null) return markdown;
  const doc = splitDoc(markdown);
  if (index < 0 || index >= doc.lines.length) return markdown;
  if (!TASK_LINE.test(doc.lines[index])) return markdown;
  doc.lines[index] = edit(doc.lines[index]);
  return joinDoc(doc);
}

/** Toggle `[ ]` <-> `[x] DONE`, optionally stamping a measured duration. */
export function toggleTaskDone(markdown: string, taskId: string, durationMinutes?: number | null): string {
  const index = lineIndexFromId(taskId);
  if (index === null) return markdown;
  const doc = splitDoc(markdown);
  const line = doc.lines[index];
  if (!line || !TASK_LINE.test(line)) return markdown;
  const marker = TASK_LINE.exec(line)?.[2] ?? DEFAULT_MARKER;
  const wasDone = marker === "x" || marker === "X";
  const duration = durationMinutes && durationMinutes > 0 ? Math.round(durationMinutes) : null;
  const next = wasDone
    ? editBody(replaceMarker(line, DEFAULT_MARKER), (body) => stripStateWord(body).trimEnd())
    : editBody(replaceMarker(line, "x"), (body) => {
        let out = withStateWord(body, "DONE");
        if (duration) {
          out = out.replace(SUB_TAG_G, " ").replace(/[ \t]{2,}/g, " ").trimEnd();
          out = `${out} <sub>${duration}m</sub>`;
        }
        return out;
      });
  doc.lines[index] = next;
  return joinDoc(doc);
}

/** `[ ]` -> `[/] DOING` (and back to plain todo when already doing). */
export function setTaskDoing(markdown: string, taskId: string): string {
  const index = lineIndexFromId(taskId);
  if (index === null) return markdown;
  const doc = splitDoc(markdown);
  const line = doc.lines[index];
  if (!line || !TASK_LINE.test(line)) return markdown;
  const marker = TASK_LINE.exec(line)?.[2] ?? DEFAULT_MARKER;
  doc.lines[index] =
    marker === "/"
      ? editBody(replaceMarker(line, DEFAULT_MARKER), (body) => stripStateWord(body).trimEnd())
      : editBody(replaceMarker(line, "/"), (body) => withStateWord(body, "DOING"));
  return joinDoc(doc);
}

/** Mark the task as forwarded (`[>]`) with an optional reason suffix. */
export function postponeTask(markdown: string, taskId: string, reason?: string): string {
  return mutateLine(markdown, taskId, (line) => {
    const trimmed = reason?.trim();
    const next = editBody(replaceMarker(line, ">"), (body) => stripStateWord(body).trimEnd());
    return trimmed ? `${next}  ➡ ${trimmed}` : `${next}  ➡`;
  });
}

function buildTaskLine(input: AddTaskInput): string {
  const raw = input.raw?.trim();
  if (raw) {
    if (TASK_LINE.test(raw)) return raw;
    return `- [${input.marker ?? DEFAULT_MARKER}] ${raw}`;
  }
  const marker = input.marker ?? DEFAULT_MARKER;
  const segments: string[] = [`- [${marker}]`];
  const time = input.time?.trim();
  if (time && /^\d{1,2}:\d{2}$/.test(time)) segments.push(time.padStart(5, "0"));
  segments.push(input.title.trim());
  if (input.durationMinutes && input.durationMinutes > 0) {
    segments.push(`<sup>${Math.round(input.durationMinutes)}m</sup>`);
  }
  return segments.join(" ").replace(/\s+$/g, "");
}

/** Insert a task into the right section, or after the last existing task. */
export function addTask(markdown: string, input: AddTaskInput): string {
  const doc = splitDoc(markdown);
  const lines = doc.lines;
  const newLine = buildTaskLine(input);
  const section = input.section?.trim();
  let insertAt = -1;

  if (section) {
    const headingIndex = lines.findIndex((line) => {
      const heading = HEADING_LINE.exec(line);
      return heading !== null && heading[2].trim().toLowerCase() === section.toLowerCase();
    });
    if (headingIndex >= 0) {
      insertAt = headingIndex + 1;
      for (let i = headingIndex + 1; i < lines.length; i += 1) {
        if (HEADING_LINE.test(lines[i])) break;
        if (TASK_LINE.test(lines[i])) insertAt = i + 1;
      }
    }
  }

  if (insertAt < 0) {
    const taskLines: Array<{ line: string; index: number }> = [];
    for (let i = 0; i < lines.length; i += 1) {
      if (TASK_LINE.test(lines[i])) taskLines.push({ line: lines[i], index: i });
    }
    const lastTop = taskLines.length > 0
      ? taskLines
          .filter(({ line }) => indentWidth(line) === Math.min(...taskLines.map((entry) => indentWidth(entry.line))))
          .pop()
      : undefined;
    if (lastTop) {
      const baseIndent = indentWidth(lastTop.line);
      let end = lastTop.index;
      for (let i = lastTop.index + 1; i < lines.length; i += 1) {
        const line = lines[i];
        if (line.trim() === "") {
          let j = i + 1;
          while (j < lines.length && lines[j].trim() === "") j += 1;
          if (j < lines.length && indentWidth(lines[j]) > baseIndent) {
            end = j - 1;
            i = j - 1;
            continue;
          }
          break;
        }
        if (indentWidth(line) > baseIndent) {
          end = i;
          continue;
        }
        break;
      }
      insertAt = end + 1;
    }
  }

  if (insertAt < 0) {
    while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
    const hasHeading = lines.some((line) => HEADING_LINE.test(line));
    if (lines.length > 0) lines.push("");
    if (!hasHeading) lines.push("## Tasks", "");
    lines.push(newLine, "");
    return joinDoc(doc);
  }

  lines.splice(insertAt, 0, newLine);
  return joinDoc(doc);
}

/** Toggle a nested task (the child owns its own `L<n>` id). */
export function toggleSubtodo(markdown: string, subtaskId: string, durationMinutes?: number | null): string {
  return toggleTaskDone(markdown, subtaskId, durationMinutes);
}

interface SortableItem {
  task: DayTask;
  start: number;
  end: number;
  key: number | null;
  order: number;
}

function reorderTopLevel(markdown: string, keyOf: (task: DayTask) => number | null): string {
  const doc = splitDoc(markdown);
  const lines = doc.lines;
  const plan = parseDayPlan(markdown, "");
  const tops = plan.tasks;
  if (tops.length < 2) return markdown;

  const items: SortableItem[] = tops.map((task, order) => {
    let end = task.lineIndex;
    for (let i = task.lineIndex + 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.trim() === "") {
        let j = i + 1;
        while (j < lines.length && lines[j].trim() === "") j += 1;
        if (j < lines.length && indentWidth(lines[j]) > task.indent) {
          end = j - 1;
          i = j - 1;
          continue;
        }
        break;
      }
      if (indentWidth(line) > task.indent) {
        end = i;
        continue;
      }
      break;
    }
    return { task, start: task.lineIndex, end, key: keyOf(task), order };
  });

  const runs: SortableItem[][] = [];
  let current: SortableItem[] = [];
  for (const item of items) {
    if (current.length === 0) {
      current.push(item);
      continue;
    }
    const previous = current[current.length - 1];
    const gap = lines.slice(previous.end + 1, item.start);
    if (gap.every((line) => line.trim() === "")) current.push(item);
    else {
      runs.push(current);
      current = [item];
    }
  }
  if (current.length > 0) runs.push(current);

  const out = lines.slice();
  for (const run of runs) {
    if (run.length < 2) continue;
    const regionStart = run[0].start;
    const regionEnd = run[run.length - 1].end;
    const gaps: string[][] = [];
    for (let i = 0; i + 1 < run.length; i += 1) {
      gaps.push(lines.slice(run[i].end + 1, run[i + 1].start));
    }
    const chunks = run.map((item) => lines.slice(item.start, item.end + 1));
    const order = run
      .map((item, index) => ({ index, key: item.key }))
      .sort((a, b) => {
        if (a.key === null && b.key === null) return a.index - b.index;
        if (a.key === null) return 1;
        if (b.key === null) return -1;
        if (a.key !== b.key) return a.key - b.key;
        return a.index - b.index;
      })
      .map((entry) => entry.index);

    const rebuilt: string[] = [];
    order.forEach((sourceIndex, position) => {
      if (position > 0) rebuilt.push(...(gaps[position - 1] ?? []));
      rebuilt.push(...chunks[sourceIndex]);
    });
    out.splice(regionStart, regionEnd - regionStart + 1, ...rebuilt);
  }
  doc.lines = out;
  return joinDoc(doc);
}

/** Sort tasks with a `HH:mm` prefix chronologically; untimed tasks stay last. */
export function reorderTasksByTime(markdown: string): string {
  return reorderTopLevel(markdown, (task) => timeToMinutes(task.startTime));
}

/** Sort tasks by `<sup>` estimate ascending; unestimated tasks stay last. */
export function reorderTasksBySup(markdown: string): string {
  return reorderTopLevel(markdown, (task) => task.estimateMinutes);
}

export interface LocalTimeParts {
  date: string;
  time: string;
  hours: number;
  minutes: number;
}

/** Local (not UTC) parts, using the browser timezone. */
export function nowLocalParts(now: Date = new Date()): LocalTimeParts {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return {
    date: `${year}-${month}-${day}`,
    time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    hours: now.getHours(),
    minutes: now.getMinutes(),
  };
}

export function dateOffset(date: string, days: number): string {
  const [year, month, day] = date.split("-").map((part) => Number(part));
  const base = new Date(year, (month ?? 1) - 1, day ?? 1);
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Keep the floating ball fully inside the viewport. */
export function clampBallPosition(position: Point, viewport: Rect, size: number, margin = 12): Point {
  const maxX = Math.max(margin, viewport.width - size - margin);
  const maxY = Math.max(margin, viewport.height - size - margin);
  return {
    x: clamp(position.x, margin, maxX),
    y: clamp(position.y, margin, maxY),
  };
}

/** Decide which edge the ball snaps to after a drag. */
export function snapSide(x: number, viewportWidth: number, size: number): "left" | "right" {
  return x + size / 2 < viewportWidth / 2 ? "left" : "right";
}

/** Convert a stored side/topRatio pair back into pixel coordinates. */
export function positionFromAnchor(
  side: "left" | "right",
  topRatio: number,
  viewport: Rect,
  size: number,
  margin = 12,
): Point {
  const y = clamp(topRatio * viewport.height - size / 2, margin, Math.max(margin, viewport.height - size - margin));
  const x = side === "right" ? viewport.width - size - margin : margin;
  return clampBallPosition({ x, y }, viewport, size, margin);
}

/** Sample plan shipped with the local demo source, so a fresh install is usable. */
export function buildStarterPlan(date: string): string {
  return [
    "## 今日安排",
    "- [ ] 09:00 整理桌面的待办清单 <sup>15m</sup>",
    "- [/] 09:30 撰写项目周报提纲 <sup>45m</sup>",
    "- [<] 14:00 - 15:00 团队同步会议 <sup>60m</sup>",
    "- [ ] 16:00 回复待处理的邮件 <sup>20m</sup>",
    "  - [ ] 先处理客户来信",
    "  - [ ] 再归档订阅邮件",
    "- [x] 17:30 复盘今天的学习笔记 <sub>25m</sub>",
    "- [ ] 20:00 阅读 30 分钟并整理卡片 #study ^reading",
    "",
    "## 备注",
    `- 这是一份本地演示数据，日期 ${date}。`,
    "- 打开设置可以切换到 Day Planner API 或 FastNoteSync 数据源。",
    "",
  ].join("\n");
}
