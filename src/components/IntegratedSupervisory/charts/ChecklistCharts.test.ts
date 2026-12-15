import { describe, expect, it } from "vitest";
import { checklistColor, checklistDonutLayout, dominantPercent, limitChartRows } from "./ChecklistCharts";
import { wrapChartLabel } from "./chart3d";
import { centeredPieLabelLayout, centeredPieLabelText } from "./CenteredPieLabel";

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

  it.each([180, 240, 320, 520, 840])("keeps donut centre percentages inside the ring at %ipx", (width) => {
    for (const categories of [1, 2, 5, 9]) {
      const layout = checklistDonutLayout(width, 292, categories);
      expect(layout.outerRadius).toBeLessThanOrEqual((Math.max(180, width) - 64) / 2);
      expect(layout.outerRadius).toBeLessThanOrEqual((layout.ringHeight - 44) / 2);
      expect(layout.centerTextWidth).toBeLessThanOrEqual(layout.innerRadius * Math.SQRT2);
      expect(layout.centerFontSize * 2.75).toBeLessThanOrEqual(layout.centerTextWidth + 0.01);
    }
  });

  it("uses one legend column on narrow cards so category percentages never crowd the ring", () => {
    expect(checklistDonutLayout(320, 292, 4).columns).toBe(1);
    expect(checklistDonutLayout(640, 292, 4).columns).toBe(2);
  });

  it("centres segment percentages at the mid-radius with radial and arc clearance", () => {
    const input = { cx: 160, cy: 120, midAngle: 90, innerRadius: 56, outerRadius: 88, percent: 0.25 };
    const layout = centeredPieLabelLayout(input);
    expect(layout).not.toBeNull();
    expect(Math.hypot(layout!.x - input.cx, layout!.y - input.cy)).toBeCloseTo(72);
    expect(layout!.x).toBeCloseTo(160);
    expect(layout!.y).toBeCloseTo(48);
    expect(layout!.fontSize).toBeLessThanOrEqual(layout!.thickness * 0.32);
    expect(layout!.fontSize * 3.4).toBeLessThanOrEqual(layout!.arcLength);
  });

  it("keeps cramped segment percentages in the legend and never rounds mixed data to 100%", () => {
    expect(centeredPieLabelLayout({ innerRadius: 56, outerRadius: 88, percent: 0.02 })).toBeNull();
    expect(centeredPieLabelText(0.9996)).toBe("99.9%");
    expect(centeredPieLabelText(1)).toBe("100.0%");
  });
});
