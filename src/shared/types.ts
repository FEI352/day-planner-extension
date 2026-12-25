/**
 * Shared type contracts for the Day Planner extension.
 * Kept dependency-free so every surface (background, content, panel, options, tests)
 * can import from here without pulling in chrome APIs.
 */

export type TaskStatus =
  | "todo"
  | "doing"
  | "done"
  | "postponed"
  | "fixed"
  | "important"
  | "question"
  | "cancelled";

export type ThemeName = "light" | "paper" | "dark";

export type Language = "zh" | "en";

/** Where the planner content comes from. */
export type DataSourceMode = "local" | "day-planner-api" | "fastnotesync";

/** Floating ball docking edge. */
export type BallSide = "left" | "right";

/** How the panel is presented when the floating ball is clicked. */
export type PanelMode = "sidepanel" | "drawer";

export type PanelView = "axis" | "list" | "add" | "settings";

export interface DayTask {
  /** Stable id within one parsed document: `L<lineIndex>`. */
  id: string;
  /** Zero-based line index inside the raw markdown document. */
  lineIndex: number;
  /** Leading-space indentation width (tabs expanded to 2). */
  indent: number;
  /** The original, untouched line. */
  rawLine: string;
  /** Raw marker character inside the brackets, e.g. " ", "/", "x". */
  marker: string;
  status: TaskStatus;
  /** Title after time/estimate/anchor/tag extraction, raw inline markup preserved. */
  title: string;
  /** Human readable title: wikilinks flattened, tags/sup/sub/anchor stripped. */
  displayTitle: string;
  /** `HH:mm` 24h clock, when the line starts with a time. */
  startTime: string | null;
  endTime: string | null;
  /** `<sup>25m</sup>` → 25. */
  estimateMinutes: number | null;
  /** `<sub>12m</sub>` → 12. */
  actualMinutes: number | null;
  tags: string[];
  anchor: string | null;
  /** `📅 2026-12-25` → `2026-12-25`. */
  dueDate: string | null;
  /** Nearest markdown heading above the task, if any. */
  section: string | null;
  subtasks: DayTask[];
  /** Depth-first list of every nested task id, handy for filters. */
  descendantIds: string[];
}

export interface PlanStats {
  total: number;
  done: number;
  doing: number;
  todo: number;
  postponed: number;
  scheduled: number;
  /** 0-100, done / total. */
  percent: number;
}

export interface DayPlan {
  date: string;
  tasks: DayTask[];
  sections: string[];
  rawMarkdown: string;
  updatedAt: number;
  stats: PlanStats;
}

export interface BallState {
  side: BallSide;
  /** Vertical centre position, 0..1 of viewport height. */
  topRatio: number;
}

export interface BallSettings {
  enabled: boolean;
  side: BallSide;
  /** Diameter in px, 40-72. */
  size: number;
  opacity: number;
  hoverMenu: boolean;
  /** Hide the floating ball while this window's Day Planner panel is open. */
  hideWhenPanelOpen: boolean;
  panelMode: PanelMode;
  hiddenSites: string[];
}

export interface Settings {
  mode: DataSourceMode;
  language: Language;
  theme: ThemeName;
  /** Day Planner HTTP API root, e.g. https://example.com */
  apiBaseUrl: string;
  apiToken: string;
  /** FastNoteSync server root. */
  fnsBaseUrl: string;
  /** Optional secondary FastNoteSync endpoint (LAN / fallback). */
  fnsFallbackUrl: string;
  fnsToken: string;
  fnsVault: string;
  /** Path template, supports {{YYYY-MM-DD}} / {{YYYY}} / {{MM}} / {{DD}}. */
  fnsNotePath: string;
  /** Optional native CalDAV calendar fusion. */
  caldavEnabled: boolean;
  /** Email used for CalDAV discovery (server address is optional). */
  caldavEmail: string;
  /** Optional explicit server base, e.g. https://mail.example.com */
  caldavServerBase: string;
  /** Resolved collection URL, persisted after discovery. */
  caldavCollectionUrl: string;
  caldavUrl: string;
  caldavUsername: string;
  caldavPassword: string;
  caldavCalendarName: string;
  caldavReverseReconcile: boolean;
  caldavReconcileAllTodos: boolean;
  ball: BallSettings;
  /** Vault snapshot of the non-secret settings. */
  backupEnabled: boolean;
  backupPath: string;
  backupIncludeToken: boolean;
  hideDone: boolean;
  /** 0 disables the timer. */
  autoRefreshSeconds: number;
}

export interface NoteDocument {
  date: string;
  content: string;
  source: DataSourceMode;
  updatedAt: number;
}

export interface AddTaskInput {
  title: string;
  /** `HH:mm`. */
  time?: string | null;
  durationMinutes?: number | null;
  section?: string | null;
  /** Bracket marker, defaults to a plain todo `" "`. */
  marker?: string;
  /** When present the raw line wins over the structured fields. */
  raw?: string | null;
}

export type MutationKind =
  | "toggle-done"
  | "doing"
  | "postpone"
  | "add"
  | "sort-time"
  | "sort-sup";

export interface MutationHint {
  kind: MutationKind;
  task?: DayTask;
  input?: AddTaskInput;
  done?: boolean;
  reason?: string;
}

export interface ConnectionResult {
  ok: boolean;
  message: string;
  detail?: string;
}

export interface Rect {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}
