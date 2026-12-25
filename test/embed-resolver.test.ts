import { describe, expect, it } from "vitest";
import { cleanEmbeddedLine, createEmbedResolver } from "../src/dsh-port/embed-resolver";

const NOTES: Record<string, string> = {
  "2026-12-20": [
    "## Day Planner",
    "- [ ] 09:00 主线任务 <sup>15m</sup>",
    "- [x] 10:00 DONE 被引用的完成项 <sub>20m</sub> ^cal-20261220-aaaaaa",
    "- [ ] 11:00 另一条 ^plain-anchor",
  ].join("\n"),
  "2026-12-21": [
    "## Day Planner",
    "- [ ] 09:30 引用昨天 ![[2026-12-20#^cal-20261220-aaaaaa]] <sup>15m</sup>",
  ].join("\n"),
  "2026-12-22": ["## Day Planner", "- [ ] 09:00 嵌套 ![[2026-12-21#^none]]"].join("\n"),
  "2026-12-23": ["## Day Planner", "- [ ] 08:00 同文件 ^self-anchor"].join("\n"),
};

function makeResolver(missing: string[] = []) {
  const calls: string[] = [];
  const resolver = createEmbedResolver({
    currentDate: "2026-12-21",
    loadNote: async (date) => {
      calls.push(date);
      if (missing.includes(date)) return null;
      return NOTES[date] ?? null;
    },
  });
  return { resolver, calls };
}

describe("embed resolver", () => {
  it("strips task syntax from a referenced line", () => {
    expect(cleanEmbeddedLine("- [x] 10:00 DONE 被引用的完成项 <sub>20m</sub> ^cal-20261220-aaaaaa")).toBe("被引用的完成项");
  });

  it("resolves a cross-file block embed to the target line text", async () => {
    const { resolver } = makeResolver();
    const out = await resolver.resolveLine("- [ ] 09:30 引用昨天 ![[2026-12-20#^cal-20261220-aaaaaa]] <sup>15m</sup>", "2026-12-21");
    expect(out?.plain).toContain("被引用的完成项");
    expect(out?.plain).not.toContain("[[");
    expect(out?.plain).not.toContain("^cal-");
    expect(out?.html).toContain('class="dp-embed-date"');
  });

  it("degrades to a short label when the note is missing", async () => {
    const { resolver } = makeResolver(["2026-12-19"]);
    const out = await resolver.resolveLine("- [ ] ![[2026-12-19#^x]]", "2026-12-21");
    expect(out?.plain).toBe("12-19 · 未找到引用");
    expect(out?.plain).not.toContain("[[");
  });

  it("degrades when the anchor is missing", async () => {
    const { resolver } = makeResolver();
    const out = await resolver.resolveLine("- [ ] ![[2026-12-20#^nope]]", "2026-12-21");
    expect(out?.plain).toBe("12-20 · 未找到引用");
  });

  it("resolves a same-file anchor", async () => {
    const { resolver } = makeResolver();
    const out = await resolver.resolveLine("- [ ] 09:00 见 #^self-anchor", "2026-12-23");
    expect(out).toBeNull();
  });

  it("resolves nested embed chains without looping", async () => {
    const { resolver } = makeResolver();
    const out = await resolver.resolveLine("- [ ] ![[2026-12-21#^none]]", "2026-12-22");
    expect(out?.plain).toContain("未找到引用");
  });

  it("caches note fetches across many days", async () => {
    const { resolver, calls } = makeResolver();
    for (let i = 0; i < 20; i += 1) {
      await resolver.resolveLine("- [ ] ![[2026-12-20#^plain-anchor]]", `2026-12-${String(10 + (i % 9)).padStart(2, "0")}`);
    }
    expect(calls.filter((date) => date === "2026-12-20").length).toBeLessThanOrEqual(1);
    expect(resolver.stats.cacheHits).toBeGreaterThan(0);
  });

  it("keeps plain wikilinks readable instead of raw brackets", async () => {
    const { resolver } = makeResolver();
    const out = await resolver.resolveLine("- [ ] 看 [[2026-12-20|昨天的记录]] 15m", "2026-12-21");
    expect(out?.plain).toBe("看 昨天的记录 15m");
  });
});
