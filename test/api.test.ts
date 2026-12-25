import { describe, expect, it } from "vitest";
import { extractMarkdown, formatNotePath, tasksToMarkdown } from "../src/shared/api";

describe("extractMarkdown", () => {
  it("accepts plain strings", () => {
    expect(extractMarkdown("- [ ] 09:00 A")).toBe("- [ ] 09:00 A");
    expect(extractMarkdown("")).toBeNull();
  });

  it("unwraps nested response envelopes", () => {
    expect(extractMarkdown({ ok: true, data: { content: "## Schedule" } })).toBe("## Schedule");
    expect(extractMarkdown({ result: { data: { markdown: "- [ ] A" } } })).toBe("- [ ] A");
  });

  it("compiles task arrays into Day Planner lines", () => {
    const markdown = tasksToMarkdown([
      { title: "A", time: "9:00", estimateMinutes: 30 },
      { title: "B", status: "done" },
      { title: "C", status: "doing" },
    ]);
    expect(markdown).toBe("- [ ] 09:00 A <sup>30m</sup>\n- [x] B\n- [/] C");
  });

  it("returns null when nothing useful is present", () => {
    expect(extractMarkdown({ data: {} })).toBeNull();
    expect(extractMarkdown({ nested: { nothing: true } })).toBeNull();
    expect(extractMarkdown(null)).toBeNull();
  });
});

describe("formatNotePath", () => {
  it("expands the placeholders", () => {
    expect(formatNotePath("notes/dailynotes/{{YYYY-MM-DD}}.md", "2026-12-25")).toBe(
      "notes/dailynotes/2026-12-25.md",
    );
    expect(formatNotePath("{{YYYY}}/{{MM}}/{{DD}}.md", "2026-12-25")).toBe("2026/12/25.md");
  });

  it("falls back to the default daily note path", () => {
    expect(formatNotePath("", "2026-12-25")).toBe("notes/dailynotes/2026-12-25.md");
    expect(formatNotePath("   ", "2026-12-25")).toBe("notes/dailynotes/2026-12-25.md");
  });
});
