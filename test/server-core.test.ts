import { describe, expect, it } from "vitest";
import {
  applyAction,
  computeDayProgress,
  formatRichInlineSegment,
  normalizeRawTaskLine,
  nowParts,
  parseDay,
  resolveTaskText,
} from "../src/dsh-port/server-core";

const NOTE = [
  "---",
  "date: 2026-12-25",
  "---",
  "",
  "## Day Planner",
  "- [ ] 09:00 整理桌面 <sup>15m</sup> #work ^abc",
  "- [/] 09:30 写周报 <sup>45m</sup>",
  "  - [ ] 收集数据",
  "  - [x] 列要点",
  "- [<] 14:00 - 15:00 团队会议 <sup>60m</sup>",
  "- [x] 16:00 DONE 回邮件 <sub>20m</sub>",
  "- 普通备注，不是任务",
].join("\n");

const PARTS = nowParts(new Date(2026, 11, 25, 10, 0));

describe("parseDay (ported engine)", () => {
  const day = parseDay(NOTE, "2026-12-25", PARTS, "notes/dailynotes/2026-12-25.md");

  it("parses the Day Planner block only", () => {
    expect(day.items).toHaveLength(4);
    expect(day.hasNote).toBe(true);
    expect(day.isToday).toBe(true);
  });

  it("fills the same item fields the server returns", () => {
    const first = day.items[0];
    expect(first.status).toBe(" ");
    expect(first.rawTime).toBe("09:00");
    expect(first.startMins).toBe(540);
    expect(first.supMins).toBe(15);
    expect(first.supLabel).toBe("15m");
    expect(first.hasAnchor).toBe(true);
    expect(first.displayText).toContain("整理桌面");
    expect(first.tags).toContain("work");
  });

  it("computes progress exactly like computeDayProgress", () => {
    expect(day.progress.totalCount).toBe(4);
    expect(day.progress.doneCount).toBe(1);
    expect(day.progress.itemsPct).toBe(25);
    expect(day.progress.doneMins).toBe(0);
    expect(day.progress.remainingMins).toBe(120);
    expect(day.progress.etaHhmm).toBe("12:00");
  });

  it("sorts chronologically and marks the current slot", () => {
    expect(day.items.map((item) => item.rawTime)).toEqual(["09:00", "09:30", "14:00", "16:00"]);
    expect(day.items[0].isPast).toBe(true);
    expect(day.current?.rawTime).toBe("09:30");
  });

  it("parses a spaced time range and strips it from the title", () => {
    const meeting = day.items.find((item) => item.rawTime === "14:00");
    expect(meeting?.endTime).toBe("15:00");
    expect(meeting?.displayText).toBe("团队会议 60m");
  });

  it("keeps sub-todos and audit fields", () => {
    expect(day.items[1].subtodos?.map((sub) => sub.text)).toEqual(["收集数据", "列要点"]);
    expect(day.items[1].subtodos?.[1].done).toBe(true);
  });
});

describe("mutations", () => {
  it("marks a task done with DONE, duration and audit stamps", () => {
    const result = applyAction(NOTE, { action: "done", keyword: "回邮件", rawLine: "- [ ] 16:00 回邮件" }, PARTS);
    expect(result.changed).toBe(true);
  });

  it("starts a task and re-sorts by time", () => {
    const result = applyAction(NOTE, { action: "doing", rawLine: "- [ ] 09:00 整理桌面 <sup>15m</sup> #work ^abc", setStartNow: true }, PARTS);
    expect(result.content).toContain("- [/] 10:00 DOING 整理桌面");
    expect(result.content.indexOf("写周报")).toBeLessThan(result.content.indexOf("整理桌面"));
  });

  it("postpones with a reason suffix", () => {
    const result = applyAction(NOTE, { action: "postpone", keyword: "整理桌面" }, PARTS);
    expect(result.content).toContain("- [>] 09:00 整理桌面");
  });

  it("adds a task into the Day Planner block", () => {
    const result = applyAction(NOTE, { action: "add", title: "新的任务", time: "11:00", duration: 25 }, PARTS);
    expect(result.content).toContain("- [ ] 11:00 新的任务 <sup>25m</sup>");
  });

  it("rewrites a raw line and normalises DOING/DONE keywords", () => {
    expect(normalizeRawTaskLine("- [ ] 08:00 DONE 早读")).toBe("- [x] 08:00 早读");
    expect(normalizeRawTaskLine("- [ ] 08:00 DOING 写作")).toBe("- [/] 08:00 写作");
  });

  it("toggles a sub-todo in place", () => {
    const result = applyAction(
      NOTE,
      { action: "toggleSubtodo", parentRawLine: "- [/] 09:30 写周报 <sup>45m</sup>", subIndex: 0, done: true },
      PARTS,
    );
    expect(result.content).toContain("  - [x] 收集数据");
    expect(result.content).toContain("  - [x] 列要点");
  });
});

describe("rich text", () => {
  it("keeps sup/sub and inline markdown", () => {
    const html = formatRichInlineSegment("任务 <sup>15m</sup> **重点** `code`");
    expect(html).toContain("<sup>15m</sup>");
    expect(html).toContain("<strong>重点</strong>");
    expect(html).toContain("<code>code</code>");
  });

  it("renders wiki links with Obsidian unresolved markup", () => {
    const { html, plain } = resolveTaskText("看 [[资料|这份文档]] 和 ![[附图]]");
    expect(plain).toBe("看 这份文档 和 附图");
    expect(html).toContain('class="internal-link is-unresolved"');
    expect(html).toContain("这份文档");
    expect(html).toContain("day-planner-embed-link");
  });

  it("computes progress helper directly", () => {
    const day = parseDay(NOTE, "2026-12-25", PARTS, "notes/dailynotes/2026-12-25.md");
    const progress = computeDayProgress(day.items, PARTS.minsOfDay);
    expect(progress.itemsPct).toBe(25);
    expect(progress.counts.todo).toBe(1);
    expect(progress.counts.cal).toBe(1);
    expect(progress.counts.done).toBe(1);
  });
});
