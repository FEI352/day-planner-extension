import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createAdapter, errorMessage, testConnection } from "../shared/api";
import { t } from "../shared/i18n";
import {
  addTask as addTaskToMarkdown,
  dateOffset,
  flattenTasks,
  minutesToTime,
  nowLocalParts,
  parseDayPlan,
  postponeTask,
  reorderTasksBySup,
  reorderTasksByTime,
  setTaskDoing,
  timeToMinutes,
  toggleTaskDone,
} from "../shared/markdown";
import {
  DEFAULT_SETTINGS,
  PENDING_VIEW_KEY,
  SETTINGS_KEY,
  getSettings,
  saveSettings,
  takePendingView,
} from "../shared/storage";
import type {
  AddTaskInput,
  ConnectionResult,
  DayPlan,
  DayTask,
  Language,
  MutationHint,
  PanelView,
  Settings,
  ThemeName,
} from "../shared/types";
import { Icon, type IconName } from "./icons";

const THEMES: ThemeName[] = ["dark", "light", "paper"];
const FILTERS = ["all", "todo", "doing", "done", "postponed"] as const;
type FilterKey = (typeof FILTERS)[number];

function isPanelView(value: string | null | undefined): value is PanelView {
  return value === "axis" || value === "list" || value === "add" || value === "settings";
}

function initialView(): PanelView {
  try {
    const query = new URLSearchParams(window.location.search).get("view");
    if (isPanelView(query)) return query;
  } catch {
    /* ignore */
  }
  return "axis";
}

function matchesFilter(task: DayTask, key: FilterKey): boolean {
  if (key === "all") return true;
  if (key === "todo") return task.status === "todo" || task.status === "important" || task.status === "question";
  return task.status === key;
}

interface PlacedSlot {
  task: DayTask;
  top: number;
  height: number;
  startMin: number;
  endMin: number;
}

/** 56px per hour keeps a 12h day readable inside a 400px-wide panel. */
const PX_PER_HOUR = 56;
const CARD_MIN_HEIGHT = 46;
const CARD_GAP = 4;

function taskEndMinutes(task: DayTask, start: number): number {
  const explicit = timeToMinutes(task.endTime);
  if (explicit !== null && explicit > start) return explicit;
  const estimate = task.estimateMinutes ?? 30;
  return start + Math.max(15, estimate);
}

function computeRange(tasks: DayTask[], now: Date | null): { start: number; end: number } {
  let start = 8 * 60;
  let end = 21 * 60;
  for (const task of tasks) {
    const value = timeToMinutes(task.startTime);
    if (value === null) continue;
    start = Math.min(start, value);
    end = Math.max(end, taskEndMinutes(task, value));
  }
  if (now) {
    const minutes = now.getHours() * 60 + now.getMinutes();
    start = Math.min(start, minutes);
    end = Math.max(end, minutes + 30);
  }
  start = Math.max(0, Math.floor(start / 60) * 60 - 30);
  end = Math.min(1440, Math.ceil(end / 60) * 60 + 30);
  if (end - start < 150) end = start + 150;
  return { start, end };
}

/**
 * Place timed tasks on the axis. Cards flow downwards so dense mornings never
 * overlap: each card keeps its true duration, but is pushed below its
 * predecessor when the previous block is taller than the gap between them.
 */
function placeSlots(tasks: DayTask[], range: { start: number; end: number }): {
  slots: PlacedSlot[];
  height: number;
} {
  const sorted = tasks
    .map((task) => {
      const start = timeToMinutes(task.startTime) ?? 0;
      return { task, startMin: start, endMin: taskEndMinutes(task, start) };
    })
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  let cursor = 0;
  const slots: PlacedSlot[] = sorted.map((entry) => {
    const naturalTop = ((entry.startMin - range.start) / 60) * PX_PER_HOUR;
    const height = Math.max(CARD_MIN_HEIGHT, ((entry.endMin - entry.startMin) / 60) * PX_PER_HOUR);
    const top = Math.max(naturalTop, cursor);
    cursor = top + height + CARD_GAP;
    return { ...entry, top, height };
  });

  const baseHeight = ((range.end - range.start) / 60) * PX_PER_HOUR + 8;
  return { slots, height: Math.max(baseHeight, cursor + 8) };
}

function statusLabel(status: DayTask["status"], lang: Language): string {
  return t(`status.${status}`, lang);
}

function CheckButton({
  task,
  onToggle,
  lang,
}: {
  task: DayTask;
  onToggle: (task: DayTask) => void;
  lang: Language;
}) {
  const done = task.status === "done";
  return (
    <button
      type="button"
      className={`dp-check ${done ? "is-done" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(task);
      }}
      aria-pressed={done}
      aria-label={`${done ? t("toast.taskReopened", lang) : t("toast.taskDone", lang)}: ${task.displayTitle}`}
    >
      {done ? <Icon name="check" size={10} /> : null}
    </button>
  );
}

function TaskRow({
  task,
  lang,
  showSubtasks,
  onToggle,
  onDoing,
  onPostpone,
}: {
  task: DayTask;
  lang: Language;
  showSubtasks: boolean;
  onToggle: (task: DayTask) => void;
  onDoing: (task: DayTask) => void;
  onPostpone: (task: DayTask) => void;
}) {
  const done = task.status === "done";
  return (
    <>
      <div className={`dp-row ${done ? "is-done" : ""}`}>
        <CheckButton task={task} onToggle={onToggle} lang={lang} />
        <div className="dp-row-body">
          <span className="dp-row-title">{task.displayTitle || t("common.untitled", lang)}</span>
          <span className="dp-row-meta">
            {task.startTime ? (
              <span className="dp-chip is-accent">
                {task.startTime}
                {task.endTime ? `–${task.endTime}` : ""}
              </span>
            ) : null}
            {task.estimateMinutes !== null ? <span>~{task.estimateMinutes}m</span> : null}
            {task.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="dp-chip">
                #{tag}
              </span>
            ))}
            {task.status !== "todo" && task.status !== "done" ? (
              <span>{statusLabel(task.status, lang)}</span>
            ) : null}
            {task.subtasks.length > 0 ? (
              <span>{t("axis.subtasks", lang, { n: task.subtasks.length })}</span>
            ) : null}
          </span>
        </div>
        {!done ? (
          <span className="dp-row-actions">
            <button
              type="button"
              className="dp-icon-btn"
              title={t("action.doing", lang)}
              aria-label={t("action.doing", lang)}
              onClick={() => onDoing(task)}
            >
              <Icon name="play" size={13} filled />
            </button>
            <button
              type="button"
              className="dp-icon-btn"
              title={t("action.postpone", lang)}
              aria-label={t("action.postpone", lang)}
              onClick={() => onPostpone(task)}
            >
              <Icon name="forward" size={13} filled />
            </button>
          </span>
        ) : null}
      </div>
      {showSubtasks && task.subtasks.length > 0 ? (
        <div className="dp-sublist">
          {task.subtasks.map((child) => (
            <div key={child.id} className={`dp-subrow ${child.status === "done" ? "is-done" : ""}`}>
              <CheckButton task={child} onToggle={onToggle} lang={lang} />
              <span className="dp-row-title">{child.displayTitle || t("common.untitled", lang)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

function AxisView({
  plan,
  now,
  hideDone,
  isToday,
  lang,
  onToggle,
  onDoing,
  onPostpone,
  onAdd,
}: {
  plan: DayPlan;
  now: Date;
  hideDone: boolean;
  isToday: boolean;
  lang: Language;
  onToggle: (task: DayTask) => void;
  onDoing: (task: DayTask) => void;
  onPostpone: (task: DayTask) => void;
  onAdd: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const axisRef = useRef<HTMLDivElement | null>(null);

  const visible = useMemo(
    () => plan.tasks.filter((task) => !(hideDone && task.status === "done")),
    [plan.tasks, hideDone],
  );
  const timed = useMemo(() => visible.filter((task) => task.startTime !== null), [visible]);
  const untimed = useMemo(() => visible.filter((task) => task.startTime === null), [visible]);

  const range = useMemo(() => computeRange(timed, isToday ? now : null), [timed, isToday, now]);
  const layout = useMemo(() => placeSlots(timed, range), [timed, range]);

  const y = useCallback(
    (minutes: number): number => ((minutes - range.start) / 60) * PX_PER_HOUR,
    [range.start],
  );

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let minute = Math.ceil(range.start / 60) * 60; minute <= range.end; minute += 60) list.push(minute);
    return list;
  }, [range.start, range.end]);

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNow = isToday && nowMinutes >= range.start && nowMinutes <= range.end;
  const [showJump, setShowJump] = useState(false);

  const scrollToNow = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;
    const offset = y(nowMinutes);
    container.scrollTo({ top: Math.max(0, offset - container.clientHeight / 3), behavior: "smooth" });
  }, [nowMinutes, y]);

  useEffect(() => {
    if (!isToday) return;
    if (hideDone) return;
    const container = scrollRef.current;
    if (!container) return;
    container.scrollTop = Math.max(0, y(nowMinutes) - container.clientHeight / 3);
    setShowJump(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isToday, hideDone, plan.rawMarkdown, range.start, range.end]);

  if (plan.tasks.length === 0) {
    return (
      <div className="dp-scroll">
        <div className="dp-empty">
          <span className="dp-empty-icon">
            <Icon name="calendar" size={18} />
          </span>
          <span className="dp-empty-title">{t("state.empty", lang)}</span>
          <span className="dp-empty-hint">{t("state.emptyHint", lang)}</span>
          <button type="button" className="dp-btn is-primary" onClick={onAdd}>
            <Icon name="plus" size={13} />
            {t("action.add", lang)}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="dp-scroll" ref={scrollRef}>
      <div className="dp-axis" style={{ height: `${layout.height}px` }} ref={axisRef}>
        {hours.map((minute) => (
          <Fragment key={minute}>
            <div className="dp-hour-line" style={{ top: `${y(minute)}px` }} />
            <div className="dp-hour-label" style={{ top: `${y(minute)}px` }}>
              {minutesToTime(minute)}
            </div>
          </Fragment>
        ))}

        {layout.slots.map((slot) => {
          return (
            <article
              key={slot.task.id}
              className={`dp-card is-${slot.task.status}`}
              style={{
                top: `${slot.top}px`,
                height: `${slot.height}px`,
                left: 0,
                width: "calc(100% - 4px)",
              }}
              title={slot.task.rawLine}
            >
              <CheckButton task={slot.task} onToggle={onToggle} lang={lang} />
              <div className="dp-card-main">
                <span className="dp-card-meta">
                  <span>
                    {slot.task.startTime}
                    {slot.task.endTime ? `–${slot.task.endTime}` : ""}
                  </span>
                  {slot.task.estimateMinutes !== null ? <span>· {slot.task.estimateMinutes}m</span> : null}
                  {slot.task.tags.length > 0 ? <span className="dp-chip">#{slot.task.tags[0]}</span> : null}
                </span>
                <span className="dp-card-title">{slot.task.displayTitle || t("common.untitled", lang)}</span>
              </div>
            </article>
          );
        })}

        {showNow ? (
          <div className="dp-now" style={{ top: `${y(nowMinutes)}px` }}>
            <span className="dp-now-dot" />
            <span className="dp-now-label">{nowLocalParts(now).time}</span>
          </div>
        ) : null}
      </div>

      {untimed.length > 0 ? (
        <div style={{ marginTop: 14 }}>
          <div className="dp-section-title">
            <Icon name="list" size={12} />
            {t("axis.unscheduled", lang)}
          </div>
          <div className="dp-list">
            {untimed.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                lang={lang}
                showSubtasks
                onToggle={onToggle}
                onDoing={onDoing}
                onPostpone={onPostpone}
              />
            ))}
          </div>
        </div>
      ) : null}

      {showNow && showJump && !hideDone ? (
        <button type="button" className="dp-now-pill" onClick={scrollToNow}>
          <Icon name="clock" size={12} />
          {t("action.jumpNow", lang)}
        </button>
      ) : null}
    </div>
  );
}

function ListView({
  plan,
  lang,
  search,
  filter,
  showSubtasks,
  onSearch,
  onFilter,
  onSubtasks,
  onToggle,
  onDoing,
  onPostpone,
}: {
  plan: DayPlan;
  lang: Language;
  search: string;
  filter: FilterKey;
  showSubtasks: boolean;
  onSearch: (value: string) => void;
  onFilter: (value: FilterKey) => void;
  onSubtasks: (value: boolean) => void;
  onToggle: (task: DayTask) => void;
  onDoing: (task: DayTask) => void;
  onPostpone: (task: DayTask) => void;
}) {
  const query = search.trim().toLowerCase();
  const roots = useMemo(() => {
    const haystack = (task: DayTask): string =>
      `${task.displayTitle} ${task.tags.join(" ")} ${task.subtasks.map(haystack).join(" ")}`.toLowerCase();
    return plan.tasks.filter((task) => {
      if (!matchesFilter(task, filter)) return false;
      if (query && !haystack(task).includes(query)) return false;
      return true;
    });
  }, [plan.tasks, filter, query]);

  return (
    <div className="dp-scroll">
      <div className="dp-toolbar">
        <div className="dp-filters">
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              className={`dp-pill ${filter === key ? "is-active" : ""}`}
              onClick={() => onFilter(key)}
            >
              {t(`list.filter.${key}`, lang)}
            </button>
          ))}
        </div>
        <label className="dp-search">
          <Icon name="search" size={13} />
          <input
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={t("list.search", lang)}
            spellCheck={false}
          />
          {search ? (
            <button type="button" className="dp-icon-btn" onClick={() => onSearch("")} aria-label={t("action.cancel", lang)}>
              <Icon name="close" size={12} />
            </button>
          ) : null}
        </label>
        <div className="dp-switch-row">
          <span>{t("list.showSubtasks", lang)}</span>
          <button
            type="button"
            className={`dp-switch ${showSubtasks ? "is-on" : ""}`}
            role="switch"
            aria-checked={showSubtasks}
            onClick={() => onSubtasks(!showSubtasks)}
          />
        </div>
      </div>

      {roots.length === 0 ? (
        <div className="dp-empty">
          <span className="dp-empty-icon">
            <Icon name="search" size={18} />
          </span>
          <span className="dp-empty-title">{t("state.empty", lang)}</span>
        </div>
      ) : (
        <div className="dp-list">
          {roots.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              lang={lang}
              showSubtasks={showSubtasks}
              onToggle={onToggle}
              onDoing={onDoing}
              onPostpone={onPostpone}
            />
          ))}
        </div>
      )}
      <div className="dp-meta-line" style={{ marginTop: 10 }}>
        <span>{t("list.count", lang, { n: roots.length })}</span>
        <span>{plan.stats.total > 0 ? `${plan.stats.done}/${plan.stats.total}` : ""}</span>
      </div>
    </div>
  );
}

export default function SidePanelApp() {
  const embedded = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get("embedded") === "1";
    } catch {
      return false;
    }
  }, []);

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [view, setView] = useState<PanelView>(initialView);
  const [date, setDate] = useState<string>(() => nowLocalParts().date);
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lastLoaded, setLastLoaded] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [showSubtasks, setShowSubtasks] = useState(true);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionResult | null>(null);
  const [draft, setDraft] = useState<AddTaskInput>({
    title: "",
    time: "",
    durationMinutes: null,
    section: "",
    marker: " ",
    raw: "",
  });
  const [rawMode, setRawMode] = useState(false);

  const toastTimer = useRef<number | null>(null);
  const adapter = useMemo(() => createAdapter(settings), [settings]);
  const lang = settings.language;
  const today = nowLocalParts(now).date;
  const plan = useMemo(() => parseDayPlan(content, date), [content, date]);
  const allTasks = useMemo(() => flattenTasks(plan), [plan]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 2600);
  }, []);

  const loadNote = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) setLoading(true);
      try {
        const result = await adapter.read(date);
        setContent(result.content);
        setError(null);
        setLastLoaded(nowLocalParts().time);
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        setLoading(false);
      }
    },
    [adapter, date],
  );

  useEffect(() => {
    void (async () => {
      const loaded = await getSettings();
      setSettings(loaded);
      const pending = await takePendingView();
      if (isPanelView(pending)) setView(pending);
    })();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.style.colorScheme = settings.theme === "dark" ? "dark" : "light";
  }, [settings.theme]);

  useEffect(() => {
    void loadNote();
  }, [loadNote]);

  useEffect(() => {
    const seconds = settings.autoRefreshSeconds;
    if (!seconds) return;
    const id = window.setInterval(() => void loadNote({ silent: true }), seconds * 1000);
    return () => window.clearInterval(id);
  }, [settings.autoRefreshSeconds, loadNote]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return;
    const listener = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string,
    ): void => {
      if (areaName !== "local") return;
      const pending = changes[PENDING_VIEW_KEY]?.newValue;
      if (typeof pending === "string" && isPanelView(pending)) {
        setView(pending);
        void takePendingView();
      }
      if (changes[SETTINGS_KEY]) {
        void getSettings().then(setSettings);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const next = await saveSettings(patch);
    setSettings(next);
  }, []);

  const mutate = useCallback(
    async (transform: (markdown: string) => string, hint: MutationHint, message?: string) => {
      const previous = content;
      const next = transform(previous);
      if (next === previous) return;
      setContent(next);
      try {
        await adapter.write(date, next, hint);
        if (message) showToast(message);
      } catch (cause) {
        setContent(previous);
        showToast(`${t("state.error", lang)}: ${errorMessage(cause)}`);
      }
    },
    [adapter, content, date, lang, showToast],
  );

  const handleToggle = useCallback(
    (task: DayTask) => {
      const willBeDone = task.status !== "done";
      let duration: number | null = null;
      if (willBeDone) {
        const start = timeToMinutes(task.startTime);
        if (start !== null) {
          const current = now.getHours() * 60 + now.getMinutes();
          if (current > start) duration = current - start;
        }
      }
      void mutate(
        (markdown) => toggleTaskDone(markdown, task.id, duration),
        { kind: "toggle-done", task, done: willBeDone },
        willBeDone ? t("toast.taskDone", lang) : t("toast.taskReopened", lang),
      );
    },
    [lang, mutate, now],
  );

  const handleDoing = useCallback(
    (task: DayTask) => {
      void mutate(
        (markdown) => setTaskDoing(markdown, task.id),
        { kind: "doing", task },
        t("toast.taskDoing", lang),
      );
    },
    [lang, mutate],
  );

  const handlePostpone = useCallback(
    (task: DayTask) => {
      void mutate(
        (markdown) => postponeTask(markdown, task.id),
        { kind: "postpone", task },
        t("toast.postponed", lang),
      );
    },
    [lang, mutate],
  );

  const handleAdd = useCallback(
    (input: AddTaskInput) => {
      void mutate(
        (markdown) => addTaskToMarkdown(markdown, input),
        { kind: "add", input },
        t("toast.taskAdded", lang),
      );
    },
    [lang, mutate],
  );

  const handleSort = useCallback(
    (by: "time" | "sup") => {
      void mutate(
        (markdown) => (by === "time" ? reorderTasksByTime(markdown) : reorderTasksBySup(markdown)),
        { kind: by === "time" ? "sort-time" : "sort-sup" },
        by === "time" ? t("toast.sortedTime", lang) : t("toast.sortedSup", lang),
      );
    },
    [lang, mutate],
  );

  const openOptions = useCallback(() => {
    try {
      void chrome.runtime.openOptionsPage();
    } catch {
      try {
        window.open(chrome.runtime.getURL("options.html"), "_blank");
      } catch {
        showToast(t("state.error", lang));
      }
    }
  }, [lang, showToast]);

  const closePanel = useCallback(() => {
    if (embedded) {
      window.parent.postMessage({ type: "DAY_PLANNER_CLOSE" }, "*");
      return;
    }
    window.close();
  }, [embedded]);

  const handleTest = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    const result = await testConnection(settings);
    setTestResult(result);
    setTesting(false);
  }, [settings]);

  const submitDraft = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (rawMode) {
        if (!draft.raw?.trim()) return;
        handleAdd({ title: draft.raw, raw: draft.raw, section: draft.section });
        setDraft((previous) => ({ ...previous, raw: "" }));
        return;
      }
      const title = draft.title.trim();
      if (!title) return;
      handleAdd({
        title,
        time: draft.time?.trim() || null,
        durationMinutes: draft.durationMinutes ?? null,
        section: draft.section?.trim() || null,
        marker: draft.marker ?? " ",
      });
      setDraft((previous) => ({ ...previous, title: "", time: "", durationMinutes: null, raw: "" }));
    },
    [draft, handleAdd, rawMode],
  );

  const cycleTheme = useCallback(() => {
    const next = THEMES[(THEMES.indexOf(settings.theme) + 1) % THEMES.length];
    void updateSettings({ theme: next });
  }, [settings.theme, updateSettings]);

  const railTop: Array<{ view: PanelView; icon: IconName; label: string }> = [
    { view: "axis", icon: "timeline", label: t("rail.timeline", lang) },
    { view: "list", icon: "list", label: t("rail.list", lang) },
    { view: "add", icon: "plus", label: t("rail.add", lang) },
    { view: "settings", icon: "settings", label: t("rail.settings", lang) },
  ];

  const sourceLabel =
    settings.mode === "local"
      ? t("settings.mode.local", lang)
      : settings.mode === "fastnotesync"
        ? t("settings.mode.fns", lang)
        : t("settings.mode.api", lang);

  return (
    <div className="dp-shell">
      <header className="dp-header">
        <div className="dp-brand">
          <span className="dp-logo">
            <Icon name="calendar" size={14} />
          </span>
          <span className="dp-brand-text">
            <span className="dp-brand-title">{t("app.title", lang)}</span>
            <span className="dp-brand-sub">
              {plan.stats.total > 0
                ? `${plan.stats.done}/${plan.stats.total} · ${plan.stats.percent}%`
                : t("app.subtitle", lang)}
            </span>
          </span>
        </div>
        <span className="dp-header-spacer" />
        <div className="dp-date">
          <button
            type="button"
            className="dp-icon-btn"
            onClick={() => setDate(dateOffset(date, -1))}
            aria-label="previous day"
          >
            <Icon name="chevronLeft" size={14} />
          </button>
          <input
            type="date"
            value={date}
            onChange={(event) => {
              if (event.target.value) setDate(event.target.value);
            }}
            aria-label={t("settings.localNotes", lang)}
          />
          <button
            type="button"
            className="dp-icon-btn"
            onClick={() => setDate(dateOffset(date, 1))}
            aria-label="next day"
          >
            <Icon name="chevronRight" size={14} />
          </button>
        </div>
        <button
          type="button"
          className={`dp-icon-btn ${loading ? "is-busy" : ""}`}
          onClick={() => void loadNote()}
          title={t("action.refresh", lang)}
          aria-label={t("action.refresh", lang)}
        >
          <Icon name="refresh" size={14} />
        </button>
        <button
          type="button"
          className="dp-icon-btn"
          onClick={closePanel}
          title={t("action.close", lang)}
          aria-label={t("action.close", lang)}
        >
          <Icon name="close" size={14} />
        </button>
      </header>

      <div className="dp-body">
        <main className="dp-main">
          {error ? (
            <div className="dp-scroll">
              <div className="dp-note is-error" style={{ marginBottom: 10 }}>
                {t("state.error", lang)}: {error}
              </div>
              <div className="dp-btn-row">
                <button type="button" className="dp-btn" onClick={() => void loadNote()}>
                  <Icon name="refresh" size={13} />
                  {t("action.refresh", lang)}
                </button>
                <button type="button" className="dp-btn" onClick={openOptions}>
                  <Icon name="settings" size={13} />
                  {t("action.openOptions", lang)}
                </button>
              </div>
            </div>
          ) : loading && !content ? (
            <div className="dp-scroll">
              <div className="dp-skeleton" />
              <div className="dp-skeleton" style={{ height: 64 }} />
              <div className="dp-skeleton" style={{ height: 48 }} />
              <div className="dp-skeleton" style={{ height: 92 }} />
            </div>
          ) : view === "axis" ? (
            <AxisView
              plan={plan}
              now={now}
              hideDone={settings.hideDone}
              isToday={date === today}
              lang={lang}
              onToggle={handleToggle}
              onDoing={handleDoing}
              onPostpone={handlePostpone}
              onAdd={() => setView("add")}
            />
          ) : view === "list" ? (
            <ListView
              plan={plan}
              lang={lang}
              search={search}
              filter={filter}
              showSubtasks={showSubtasks}
              onSearch={setSearch}
              onFilter={setFilter}
              onSubtasks={setShowSubtasks}
              onToggle={handleToggle}
              onDoing={handleDoing}
              onPostpone={handlePostpone}
            />
          ) : view === "add" ? (
            <div className="dp-scroll">
              <form onSubmit={submitDraft}>
                <div className="dp-section">
                  <div className="dp-section-title">
                    <Icon name="plus" size={12} />
                    {t("add.submit", lang)}
                  </div>
                  {rawMode ? (
                    <div className="dp-field">
                      <label htmlFor="dp-raw">{t("add.raw", lang)}</label>
                      <textarea
                        id="dp-raw"
                        className="dp-textarea"
                        value={draft.raw ?? ""}
                        onChange={(event) => setDraft((previous) => ({ ...previous, raw: event.target.value }))}
                        placeholder="- [ ] 09:00 写周报 <sup>25m</sup> #work"
                        spellCheck={false}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="dp-field">
                        <label htmlFor="dp-title">{t("add.title", lang)}</label>
                        <input
                          id="dp-title"
                          className="dp-input"
                          value={draft.title}
                          onChange={(event) =>
                            setDraft((previous) => ({ ...previous, title: event.target.value }))
                          }
                          placeholder={t("add.titlePlaceholder", lang)}
                          autoFocus
                        />
                      </div>
                      <div className="dp-field-row">
                        <div className="dp-field">
                          <label htmlFor="dp-time">{t("add.time", lang)}</label>
                          <input
                            id="dp-time"
                            className="dp-input"
                            type="time"
                            value={draft.time ?? ""}
                            onChange={(event) =>
                              setDraft((previous) => ({ ...previous, time: event.target.value }))
                            }
                          />
                        </div>
                        <div className="dp-field">
                          <label htmlFor="dp-duration">{t("add.duration", lang)}</label>
                          <input
                            id="dp-duration"
                            className="dp-input"
                            type="number"
                            min={0}
                            step={5}
                            value={draft.durationMinutes ?? ""}
                            onChange={(event) =>
                              setDraft((previous) => ({
                                ...previous,
                                durationMinutes: event.target.value ? Number(event.target.value) : null,
                              }))
                            }
                            placeholder="25"
                          />
                        </div>
                      </div>
                      <div className="dp-field">
                        <label htmlFor="dp-section">{t("add.section", lang)}</label>
                        <select
                          id="dp-section"
                          className="dp-select"
                          value={draft.section ?? ""}
                          onChange={(event) =>
                            setDraft((previous) => ({ ...previous, section: event.target.value }))
                          }
                        >
                          <option value="">{t("add.sectionNone", lang)}</option>
                          {plan.sections.map((section) => (
                            <option key={section} value={section}>
                              {section}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="dp-switch-row">
                        <span>{t("add.fixed", lang)}</span>
                        <button
                          type="button"
                          className={`dp-switch ${draft.marker === "<" ? "is-on" : ""}`}
                          role="switch"
                          aria-checked={draft.marker === "<"}
                          onClick={() =>
                            setDraft((previous) => ({
                              ...previous,
                              marker: previous.marker === "<" ? " " : "<",
                            }))
                          }
                        />
                      </div>
                    </>
                  )}
                  <div className="dp-btn-row" style={{ marginTop: 8 }}>
                    <button type="submit" className="dp-btn is-primary">
                      <Icon name="check" size={13} />
                      {t("add.submit", lang)}
                    </button>
                    <button
                      type="button"
                      className="dp-btn is-ghost"
                      onClick={() => setRawMode((previous) => !previous)}
                    >
                      <Icon name="tag" size={13} />
                      {t("add.rawToggle", lang)}
                    </button>
                  </div>
                </div>
              </form>

              <div className="dp-section">
                <div className="dp-section-title">
                  <Icon name="sortClock" size={12} />
                  {t("section.sort", lang)}
                </div>
                <p className="dp-hint" style={{ margin: "0 0 8px" }}>
                  {date} · {sourceLabel}
                </p>
                <div className="dp-btn-row">
                  <button type="button" className="dp-btn" onClick={() => handleSort("time")}>
                    <Icon name="sortClock" size={13} />
                    {t("action.sortTime", lang)}
                  </button>
                  <button type="button" className="dp-btn" onClick={() => handleSort("sup")}>
                    <Icon name="sortEstimate" size={13} />
                    {t("action.sortSup", lang)}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="dp-scroll">
              <div className="dp-section">
                <div className="dp-section-title">
                  <Icon name="settings" size={12} />
                  {t("settings.dataSource", lang)}
                </div>
                <div className="dp-mode-list">
                  {(["local", "day-planner-api", "fastnotesync"] as const).map((mode) => (
                    <label key={mode} className={`dp-mode ${settings.mode === mode ? "is-active" : ""}`}>
                      <input
                        type="radio"
                        name="dp-mode"
                        checked={settings.mode === mode}
                        onChange={() => void updateSettings({ mode })}
                      />
                      <span className="dp-mode-text">
                        <span className="dp-mode-name">
                          {mode === "local"
                            ? t("settings.mode.local", lang)
                            : mode === "day-planner-api"
                              ? t("settings.mode.api", lang)
                              : t("settings.mode.fns", lang)}
                        </span>
                        <span className="dp-mode-hint">
                          {mode === "local"
                            ? t("settings.modeHint.local", lang)
                            : mode === "day-planner-api"
                              ? t("settings.modeHint.api", lang)
                              : t("settings.modeHint.fns", lang)}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                {settings.mode !== "local" ? (
                  <div className="dp-hint" style={{ marginTop: 8 }}>
                    {t("settings.remoteHint", lang)}
                  </div>
                ) : null}
                <div className="dp-btn-row" style={{ marginTop: 10 }}>
                  <button type="button" className="dp-btn" onClick={() => void handleTest()} disabled={testing}>
                    <Icon name="refresh" size={13} />
                    {testing ? t("settings.testing", lang) : t("action.test", lang)}
                  </button>
                  <button type="button" className="dp-btn is-ghost" onClick={openOptions}>
                    <Icon name="external" size={13} />
                    {t("action.openOptions", lang)}
                  </button>
                </div>
                {testResult ? (
                  <div className={`dp-note ${testResult.ok ? "is-ok" : "is-error"}`} style={{ marginTop: 8 }}>
                    {testResult.ok ? t("settings.connOk", lang) : t("settings.connFail", lang)} ·{" "}
                    {testResult.message}
                  </div>
                ) : null}
              </div>

              <div className="dp-section">
                <div className="dp-section-title">
                  <Icon name="palette" size={12} />
                  {t("settings.appearance", lang)}
                </div>
                <div className="dp-seg">
                  {THEMES.map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      className={settings.theme === theme ? "is-active" : ""}
                      onClick={() => void updateSettings({ theme })}
                    >
                      {t(`settings.theme.${theme}`, lang)}
                    </button>
                  ))}
                </div>
                <div className="dp-seg" style={{ marginTop: 7 }}>
                  {(["zh", "en"] as const).map((language) => (
                    <button
                      key={language}
                      type="button"
                      className={settings.language === language ? "is-active" : ""}
                      onClick={() => void updateSettings({ language })}
                    >
                      {language === "zh" ? "中文" : "English"}
                    </button>
                  ))}
                </div>
                <div className="dp-switch-row">
                  <span>{t("settings.hideDone", lang)}</span>
                  <button
                    type="button"
                    className={`dp-switch ${settings.hideDone ? "is-on" : ""}`}
                    role="switch"
                    aria-checked={settings.hideDone}
                    onClick={() => void updateSettings({ hideDone: !settings.hideDone })}
                  />
                </div>
                <div className="dp-field" style={{ marginTop: 4 }}>
                  <label htmlFor="dp-refresh">{t("settings.autoRefresh", lang)}</label>
                  <input
                    id="dp-refresh"
                    className="dp-input"
                    type="number"
                    min={0}
                    step={15}
                    value={settings.autoRefreshSeconds}
                    onChange={(event) =>
                      void updateSettings({ autoRefreshSeconds: Number(event.target.value) || 0 })
                    }
                  />
                </div>
              </div>

              <div className="dp-section">
                <div className="dp-section-title">
                  <Icon name="eye" size={12} />
                  {t("settings.ball.title", lang)}
                </div>
                <div className="dp-switch-row">
                  <span>{t("settings.ball.enabled", lang)}</span>
                  <button
                    type="button"
                    className={`dp-switch ${settings.ball.enabled ? "is-on" : ""}`}
                    role="switch"
                    aria-checked={settings.ball.enabled}
                    onClick={() =>
                      void updateSettings({ ball: { ...settings.ball, enabled: !settings.ball.enabled } })
                    }
                  />
                </div>
                <div className="dp-switch-row">
                  <span>{t("settings.ball.hoverMenu", lang)}</span>
                  <button
                    type="button"
                    className={`dp-switch ${settings.ball.hoverMenu ? "is-on" : ""}`}
                    role="switch"
                    aria-checked={settings.ball.hoverMenu}
                    onClick={() =>
                      void updateSettings({ ball: { ...settings.ball, hoverMenu: !settings.ball.hoverMenu } })
                    }
                  />
                </div>
                <div className="dp-field">
                  <label htmlFor="dp-ball-size">
                    {t("settings.ball.size", lang)} · {settings.ball.size}px
                  </label>
                  <input
                    id="dp-ball-size"
                    className="dp-input"
                    type="range"
                    min={40}
                    max={72}
                    step={2}
                    value={settings.ball.size}
                    onChange={(event) =>
                      void updateSettings({
                        ball: { ...settings.ball, size: Number(event.target.value) },
                      })
                    }
                  />
                </div>
                <div className="dp-meta-line">
                  <span>{t("settings.ball.hidden", lang)}</span>
                  <span>{settings.ball.hiddenSites.length}</span>
                </div>
              </div>

              <div className="dp-section">
                <div className="dp-section-title">
                  <Icon name="calendar" size={12} />
                  {t("settings.about", lang)}
                </div>
                <p className="dp-hint" style={{ margin: 0 }}>
                  {t("settings.aboutBody", lang)}
                </p>
                <div className="dp-meta-line" style={{ marginTop: 8 }}>
                  <span>{t("settings.version", lang)}</span>
                  <span>v0.1.0</span>
                </div>
              </div>
            </div>
          )}

          <div className={`dp-toast ${toast ? "is-visible" : ""}`} role="status" aria-live="polite">
            {toast ?? ""}
          </div>
        </main>

        <nav className="dp-rail" aria-label="views">
          <div className="dp-rail-group">
            {railTop.map((item) => (
              <button
                key={item.view}
                type="button"
                className={`dp-rail-btn ${view === item.view ? "is-active" : ""}`}
                onClick={() => setView(item.view)}
                title={item.label}
                aria-label={item.label}
                aria-pressed={view === item.view}
              >
                <Icon name={item.icon} size={16} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          <div className="dp-rail-group">
            <button
              type="button"
              className="dp-rail-btn"
              onClick={cycleTheme}
              title={t("action.theme", lang)}
              aria-label={t("action.theme", lang)}
            >
              <Icon name="palette" size={16} />
              <span>{t("settings.theme", lang)}</span>
            </button>
            <button
              type="button"
              className="dp-rail-btn"
              onClick={openOptions}
              title={t("action.openOptions", lang)}
              aria-label={t("action.openOptions", lang)}
            >
              <Icon name="external" size={16} />
              <span>{t("rail.options", lang)}</span>
            </button>
            <button
              type="button"
              className={`dp-rail-btn ${settings.hideDone ? "is-active" : ""}`}
              onClick={() => void updateSettings({ hideDone: !settings.hideDone })}
              title={settings.hideDone ? t("action.showDone", lang) : t("action.hideDone", lang)}
              aria-label={settings.hideDone ? t("action.showDone", lang) : t("action.hideDone", lang)}
              aria-pressed={settings.hideDone}
            >
              <Icon name={settings.hideDone ? "eyeOff" : "eye"} size={16} />
              <span>{t("rail.hideDone", lang)}</span>
            </button>
          </div>
        </nav>
      </div>

      <footer className="dp-footer">
        <span>{sourceLabel}</span>
        <div className="dp-progress">
          <div className="dp-progress-bar">
            <span style={{ width: `${plan.stats.percent}%` }} />
          </div>
          <span>
            {plan.stats.done}/{plan.stats.total}
          </span>
        </div>
        <span className="dp-footer-spacer" />
        {allTasks.length > 0 ? <span>{`${t("stats.scheduled", lang)} ${plan.stats.scheduled}`}</span> : null}
        {lastLoaded ? <span>{t("settings.lastUpdated", lang, { time: lastLoaded })}</span> : null}
      </footer>
    </div>
  );
}
