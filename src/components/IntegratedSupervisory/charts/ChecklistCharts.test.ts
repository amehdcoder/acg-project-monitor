import { describe, expect, it } from "vitest";
import { checklistColor, dominantPercent, limitChartRows } from "./ChecklistCharts";
import { wrapChartLabel } from "./chart3d";

describe("checklist chart presentation", () => {
  it("limits dense charts to twelve ranked categories and reports the remainder", () => {
    const input = Array.from({ length: 30 }, (_, index) => ({ name: `Category ${index + 1}`, value: 30 - index }));
    const limited = limitChartRows(input);
    expect(limited.rows).toHaveLength(12);
    expect(limited.rows[0]).toEqual({ name: "Category 1", value: 30 });
    expect(limited.hidden).toBe(18);
  });

  it("uses semantic status colours", () => {
    expect(checklistColor("Yes")).toBe("hsl(var(--chart-secondary))");
    expect(checklistColor("Not offered any required")).toBe("hsl(var(--chart-danger))");
  });

  it("keeps the real 99.5% dominant share instead of rounding it to 100%", () => {
    expect(dominantPercent(11_164, 11_220)).toBe(99.5);
    expect(dominantPercent(11_220, 11_220)).toBe(100);
  });

  it("wraps complete category names without ellipses or discarded words", () => {
    const label = "Community distributors unavailable during the follow-up supervision visit";
    const lines = wrapChartLabel(label, 20);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe(label);
    expect(lines.every((line) => line.length <= 20)).toBe(true);
    expect(lines.join("")).not.toContain("…");
  });

  it("splits long unbroken source labels while preserving every character", () => {
    const label = "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890";
    const lines = wrapChartLabel(label, 10);
    expect(lines).toEqual(["ABCDEFGHIJ", "KLMNOPQRST", "UVWXYZ1234", "567890"]);
  });
});
