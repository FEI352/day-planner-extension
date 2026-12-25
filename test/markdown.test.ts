import { describe, expect, it } from "vitest";
import {
  addTask,
  buildStarterPlan,
  clampBallPosition,
  cleanDisplayText,
  dateOffset,
  flattenTasks,
  minutesToTime,
  nowLocalParts,
  parseDayPlan,
  positionFromAnchor,
  postponeTask,
  reorderTasksBySup,
  reorderTasksByTime,
  setTaskDoing,
  snapSide,
  timeToMinutes,
  toggleSubtodo,
  toggleTaskDone,
} from "../src/shared/markdown";

const SAMPLE = `---
date: 2026-12-25
tags: [planner]
---

## Schedule
- [ ] 09:00 整理桌面的待办清单 <sup>15m</sup> #work ^abc
- [/] 09:30 撰写项目周报提纲
  - [ ] 先收集数据
  - [x] 列出要点
- [<] 14:00 - 15:00 团队同步会议 <sup>60m</sup>
- [x] 17:30 复盘今天的学习笔记 <sub>25m</sub>
- [ ] 阅读 [[书单|读书笔记]] 📅 2026-12-26

## Notes
- 只是普通备注，不是任务
`;

describe("parseDayPlan", () => {
  const plan = parseDayPlan(SAMPLE, "2026-12-25");

  it("collects top level tasks and ignores notes/frontmatter", () => {
    expect(plan.tasks).toHaveLength(5);
    expect(plan.sections).toEqual(["Schedule", "Notes"]);
    expect(plan.tasks[0].section).toBe("Schedule");
  });

  it("parses time, estimate, tags and anchor", () => {
    const first = plan.tasks[0];
    expect(first.startTime).toBe("09:00");
    expect(first.endTime).toBeNull();
    expect(first.estimateMinutes).toBe(15);
    expect(first.tags).toEqual(["work"]);
    expect(first.anchor).toBe("abc");
    expect(first.displayTitle).toBe("整理桌面的待办清单");
    expect(first.status).toBe("todo");
  });

  it("parses a time range and the doing marker", () => {
    expect(plan.tasks[1].status).toBe("doing");
    expect(plan.tasks[2].startTime).toBe("14:00");
    expect(plan.tasks[2].endTime).toBe("15:00");
    expect(plan.tasks[2].status).toBe("fixed");
  });

  it("builds a nested subtree with own ids", () => {
    const parent = plan.tasks[1];
    expect(parent.subtasks).toHaveLength(2);
    expect(parent.subtasks[0].displayTitle).toBe("先收集数据");
    expect(parent.subtasks[1].status).toBe("done");
    expect(parent.descendantIds).toHaveLength(2);
    expect(flattenTasks(plan)).toHaveLength(7);
  });

  it("reads duration, wikilinks and due dates", () => {
    expect(plan.tasks[3].actualMinutes).toBe(25);
    expect(plan.tasks[3].status).toBe("done");
    expect(plan.tasks[4].displayTitle).toBe("阅读 读书笔记");
    expect(plan.tasks[4].dueDate).toBe("2026-12-26");
  });

  it("computes plan statistics across nested tasks", () => {
    expect(plan.stats.total).toBe(7);
    expect(plan.stats.done).toBe(2);
    expect(plan.stats.doing).toBe(1);
    expect(plan.stats.scheduled).toBe(4);
    expect(plan.stats.percent).toBe(29);
  });

  it("skips fenced code blocks", () => {
    const markdown = ["```", "- [ ] 09:00 伪造任务", "```", "- [ ] 真实任务"].join("\n");
    const fenced = parseDayPlan(markdown, "2026-12-25");
    expect(fenced.tasks).toHaveLength(1);
    expect(fenced.tasks[0].displayTitle).toBe("真实任务");
  });
});

describe("mutations", () => {
  it("toggles a task done and stamps DONE plus duration", () => {
    const markdown = "- [ ] 09:00 任务A <sup>15m</sup>";
    const done = toggleTaskDone(markdown, "L0", 20);
    expect(done).toBe("- [x] 09:00 DONE 任务A <sup>15m</sup> <sub>20m</sub>");
    const reopened = toggleTaskDone(done, "L0");
    expect(reopened).toBe("- [ ] 09:00 任务A <sup>15m</sup> <sub>20m</sub>");
  });

  it("does not touch other lines", () => {
    const markdown = ["## S", "- [ ] 09:00 任务A", "- [ ] 10:00 任务B", ""].join("\n");
    const next = toggleTaskDone(markdown, "L1", 5);
    expect(next).toBe(["## S", "- [x] 09:00 DONE 任务A <sub>5m</sub>", "- [ ] 10:00 任务B", ""].join("\n"));
  });

  it("marks a task as doing and back", () => {
    const markdown = "- [ ] 09:00 任务A";
    const doing = setTaskDoing(markdown, "L0");
    expect(doing).toBe("- [/] 09:00 DOING 任务A");
    expect(setTaskDoing(doing, "L0")).toBe("- [ ] 09:00 任务A");
  });

  it("postpones a task, optionally with a reason", () => {
    const markdown = "- [ ] 09:00 任务A";
    expect(postponeTask(markdown, "L0")).toBe("- [>] 09:00 任务A  ➡");
    expect(postponeTask(markdown, "L0", "等客户回复")).toBe("- [>] 09:00 任务A  ➡ 等客户回复");
  });

  it("toggles a nested subtask without touching the parent", () => {
    const markdown = ["- [ ] 09:00 任务A", "  - [ ] 子任务1", "  - [ ] 子任务2"].join("\n");
    const next = toggleSubtodo(markdown, "L2");
    expect(next).toBe(["- [ ] 09:00 任务A", "  - [ ] 子任务1", "  - [x] DONE 子任务2"].join("\n"));
  });

  it("ignores unknown ids and non task lines", () => {
    const markdown = "## S\n- 普通列表";
    expect(toggleTaskDone(markdown, "L9")).toBe(markdown);
    expect(toggleTaskDone(markdown, "L1")).toBe(markdown);
    expect(toggleTaskDone(markdown, "bogus")).toBe(markdown);
  });
});

describe("addTask", () => {
  it("appends after the last top level task, keeping children together", () => {
    const markdown = ["## Schedule", "- [ ] 09:00 A", "  - [ ] A1", "- [ ] 10:00 B"].join("\n");
    const next = addTask(markdown, { title: "C", time: "11:00" });
    expect(next).toBe(["## Schedule", "- [ ] 09:00 A", "  - [ ] A1", "- [ ] 10:00 B", "- [ ] 11:00 C"].join("\n"));
  });

  it("adds an estimate and honours a fixed marker", () => {
    const markdown = "- [ ] 09:00 A";
    const next = addTask(markdown, { title: "会议", time: "14:00", durationMinutes: 45, marker: "<" });
    expect(next).toBe(["- [ ] 09:00 A", "- [<] 14:00 会议 <sup>45m</sup>"].join("\n"));
  });

  it("inserts inside the requested section", () => {
    const markdown = ["## Morning", "- [ ] 09:00 A", "## Evening", "- [ ] 20:00 B"].join("\n");
    const next = addTask(markdown, { title: "C", section: "Morning" });
    expect(next.split("\n")).toEqual(["## Morning", "- [ ] 09:00 A", "- [ ] C", "## Evening", "- [ ] 20:00 B"]);
  });

  it("creates a task heading for an empty document", () => {
    const next = addTask("", { title: "第一条任务" });
    expect(next.startsWith("## Tasks")).toBe(true);
    expect(parseDayPlan(next, "2026-12-25").tasks).toHaveLength(1);
  });

  it("accepts a raw markdown line", () => {
    const next = addTask("- [ ] 09:00 A", { title: "ignored", raw: "- [x] 08:00 早读 <sub>10m</sub>" });
    expect(next.split("\n")[1]).toBe("- [x] 08:00 早读 <sub>10m</sub>");
  });
});

describe("reordering", () => {
  it("sorts timed tasks chronologically and keeps untimed ones last", () => {
    const markdown = ["- [ ] 10:00 B", "- [ ] 随时做", "- [ ] 09:00 A"].join("\n");
    const next = reorderTasksByTime(markdown);
    expect(next.split("\n")).toEqual(["- [ ] 09:00 A", "- [ ] 10:00 B", "- [ ] 随时做"]);
  });

  it("moves child lines together with their parent", () => {
    const markdown = ["- [ ] 10:00 B", "  - [ ] B1", "- [ ] 09:00 A", "  - [ ] A1"].join("\n");
    expect(reorderTasksByTime(markdown).split("\n")).toEqual([
      "- [ ] 09:00 A",
      "  - [ ] A1",
      "- [ ] 10:00 B",
      "  - [ ] B1",
    ]);
  });

  it("sorts by estimate ascending", () => {
    const markdown = ["- [ ] 长任务 <sup>60m</sup>", "- [ ] 短任务 <sup>10m</sup>", "- [ ] 无估计"].join("\n");
    expect(reorderTasksBySup(markdown).split("\n")).toEqual([
      "- [ ] 短任务 <sup>10m</sup>",
      "- [ ] 长任务 <sup>60m</sup>",
      "- [ ] 无估计",
    ]);
  });

  it("does not move tasks across a heading boundary", () => {
    const markdown = ["## S", "- [ ] 10:00 B", "- [ ] 09:00 A", "", "## T", "- [ ] 08:00 C"].join("\n");
    expect(reorderTasksByTime(markdown).split("\n")).toEqual([
      "## S",
      "- [ ] 09:00 A",
      "- [ ] 10:00 B",
      "",
      "## T",
      "- [ ] 08:00 C",
    ]);
  });
});

describe("helpers", () => {
  it("cleans inline markup for display", () => {
    expect(cleanDisplayText("09:00 DONE 写周报 <sup>25m</sup> #work ^a1")).toBe("写周报");
    expect(cleanDisplayText("看 [[资料|这份文档]] 的第 2 节")).toBe("看 这份文档 的第 2 节");
    expect(cleanDisplayText("")).toBe("");
  });

  it("parses and formats clock values", () => {
    expect(timeToMinutes("09:30")).toBe(570);
    expect(timeToMinutes("24:00")).toBeNull();
    expect(timeToMinutes(null)).toBeNull();
    expect(minutesToTime(570)).toBe("09:30");
    expect(minutesToTime(1439)).toBe("23:59");
  });

  it("returns local date parts", () => {
    const parts = nowLocalParts(new Date(2026, 11, 25, 9, 5));
    expect(parts).toEqual({ date: "2026-12-25", time: "09:05", hours: 9, minutes: 5 });
  });

  it("offsets dates across month boundaries", () => {
    expect(dateOffset("2026-12-31", 1)).toBe("2027-01-01");
    expect(dateOffset("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("clamps and snaps the floating ball", () => {
    const viewport = { width: 1200, height: 800 };
    expect(clampBallPosition({ x: -50, y: 900 }, viewport, 52, 12)).toEqual({ x: 12, y: 736 });
    expect(snapSide(20, 1200, 52)).toBe("left");
    expect(snapSide(1100, 1200, 52)).toBe("right");
    const docked = positionFromAnchor("right", 0.5, viewport, 52, 12);
    expect(docked).toEqual({ x: 1136, y: 374 });
  });

  it("ships a starter plan that parses cleanly", () => {
    const plan = parseDayPlan(buildStarterPlan("2026-12-25"), "2026-12-25");
    expect(plan.tasks.length).toBeGreaterThanOrEqual(6);
    expect(plan.stats.total).toBeGreaterThanOrEqual(7);
    expect(plan.sections).toEqual(["Day Planner", "备注"]);
  });
});
