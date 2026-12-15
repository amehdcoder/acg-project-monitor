import { useId } from "react";
import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  Chart3DDot, HorizontalBar3D, HorizontalCategoryTick, VerticalBar3D,
  VerticalCategoryTick, wrapChartLabel, useChartContainerWidth,
} from "./chart3d";

export interface ChecklistDatum { name: string; value: number }

export const CHECKLIST_COLORS = [
  "hsl(var(--chart-primary))",
  "hsl(var(--chart-secondary))",
  "hsl(var(--chart-highlight))",
  "hsl(var(--chart-danger))",
  "hsl(var(--chart-accent))",
  "hsl(var(--health-teal))",
];

export const CHECKLIST_TOOLTIP_STYLE = {
  background: "hsl(var(--popover))",
  color: "hsl(var(--popover-foreground))",
  border: "1px solid hsl(var(--border))",
  borderRadius: 12,
  fontSize: 12,
  lineHeight: 1.5,
  maxWidth: 320,
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  boxShadow: "var(--shadow-soft)",
} as const;

const number = (value: number) => Number(value || 0).toLocaleString();
const percentage = (value: number, total: number) => total ? `${((value / total) * 100).toFixed(1)}%` : "0.0%";

/** Never label a mixed distribution as 100% merely because of rounding. */
export function dominantPercent(value: number, total: number): number {
  if (total <= 0) return 0;
  if (value >= total) return 100;
  return Math.min(99.9, Number(((value / total) * 100).toFixed(1)));
}

/** Consistent yes/no/status colour plus a calm categorical scale. */
export function checklistColor(name: string, index = 0): string {
  const value = String(name).trim();
  if (/^yes\b|^offered|^swallowed|^complete/i.test(value)) return "hsl(var(--chart-secondary))";
  if (/^no\b|^not offered|^not swallowed|^not\s*start|refus/i.test(value)) return "hsl(var(--chart-danger))";
  if (/unavailable|not available|vetting|halt|pending/i.test(value)) return "hsl(var(--chart-highlight))";
  if (/ongoing|in progress|partly|partial/i.test(value)) return "hsl(var(--chart-primary))";
  return CHECKLIST_COLORS[index % CHECKLIST_COLORS.length];
}

export function limitChartRows<T>(rows: T[], maximum = 12) {
  const safeMaximum = Math.max(1, Math.floor(maximum));
  return { rows: rows.slice(0, safeMaximum), hidden: Math.max(0, rows.length - safeMaximum) };
}

export const ChecklistChartEmpty = ({ height = 220 }: { height?: number }) => (
  <div className="flex items-center justify-center rounded-lg border border-dashed bg-muted/20 text-xs text-muted-foreground" style={{ height }}>
    No data in the current selection
  </div>
);

/** Raised donut with a shaded lower ring and a fully wrapping counted legend. */
export function ChecklistDonut({
  data, height = 292, centerLabel, onSelect,
}: {
  data: ChecklistDatum[];
  height?: number;
  centerLabel?: string;
  onSelect?: (name: string) => void;
}) {
  if (!data.length) return <ChecklistChartEmpty height={height} />;
  const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  if (total <= 0) return <ChecklistChartEmpty height={height} />;
  const ordered = [...data].sort((a, b) => Number(b.value) - Number(a.value));
  const top = ordered[0];
  const topPct = dominantPercent(top.value, total);
  const colors = ordered.map((item, index) => checklistColor(item.name, index));
  const legendRows = Math.ceil(ordered.length / 2);
  const ringHeight = Math.max(184, height - Math.min(92, 12 + legendRows * 20));
  return (
    <div
      className="checklist-chart-3d w-full min-w-0"
      role="img"
      aria-label={`${centerLabel ?? top.name}: ${number(top.value)} of ${number(total)}, ${topPct} percent`}
    >
      <div className="relative w-full min-w-0" style={{ height: ringHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 12, right: 18, bottom: 18, left: 18 }}>
            <Pie
              data={ordered}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy={ringHeight / 2 + 7}
              innerRadius="58%"
              outerRadius="80%"
              paddingAngle={ordered.length > 1 ? 1.5 : 0}
              cornerRadius={4}
              stroke="none"
              isAnimationActive={false}
              tooltipType="none"
              style={{ pointerEvents: "none" }}
            >
              {ordered.map((item, index) => <Cell key={`base-${item.name}`} fill={colors[index]} opacity={0.52} />)}
            </Pie>
            <Pie
              data={ordered}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy={ringHeight / 2 - 3}
              innerRadius="58%"
              outerRadius="80%"
              paddingAngle={ordered.length > 1 ? 1.5 : 0}
              cornerRadius={4}
              stroke="hsl(var(--card))"
              strokeWidth={2}
              labelLine={false}
              isAnimationActive={false}
              cursor={onSelect ? "pointer" : undefined}
              onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}
              style={{ filter: "drop-shadow(0 7px 5px hsl(var(--foreground) / .16))" }}
            >
              {ordered.map((item, index) => <Cell key={item.name} fill={colors[index]} />)}
            </Pie>
            <Tooltip
              contentStyle={CHECKLIST_TOOLTIP_STYLE}
              formatter={(value: any, name: any) => [`${number(Number(value))} (${percentage(Number(value), total)})`, name]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex -translate-y-[3px] flex-col items-center justify-center text-center">
          <span className="font-display text-3xl font-extrabold leading-none tracking-tight" style={{ color: colors[0] }}>
            {topPct}%
          </span>
          <span className="mt-1.5 w-[104px] whitespace-normal break-words text-[9px] font-semibold leading-[1.15] text-muted-foreground">
            {centerLabel ?? "Largest share"}
          </span>
          <span className="mt-1 text-[10px] font-medium tabular-nums text-muted-foreground">n = {number(total)}</span>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-1 items-start gap-x-4 gap-y-1.5 sm:grid-cols-2">
        {ordered.map((item, index) => (
          <button
            key={item.name}
            type="button"
            disabled={!onSelect}
            onClick={() => onSelect?.(item.name)}
            className={`flex min-h-8 min-w-0 items-start gap-2 rounded-md px-1.5 py-1.5 text-left text-[10px] leading-snug ${onSelect ? "hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : "cursor-default"}`}
          >
            <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-[3px] shadow-sm" style={{ background: colors[index] }} />
            <span className="min-w-0 flex-1 whitespace-normal break-words font-medium text-foreground">{item.name}</span>
            <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-muted-foreground">{number(item.value)} · {percentage(item.value, total)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Ranked horizontal 3D bars with complete category text and exact values. */
export function ChecklistBarH({
  data, color = CHECKLIST_COLORS[0], axisLabel = "Number of responses", colorByName = false, colorOf, maxBars = 12, onSelect,
}: {
  data: ChecklistDatum[];
  color?: string;
  axisLabel?: string;
  colorByName?: boolean;
  colorOf?: (name: string, index: number) => string;
  maxBars?: number;
  onSelect?: (name: string) => void;
}) {
  if (!data.length) return <ChecklistChartEmpty />;
  const limited = limitChartRows(data, maxBars);
  const rows = limited.rows;
  const max = Math.max(...rows.map((item) => Number(item.value) || 0), 1);
  const maxLabelLines = Math.max(1, ...rows.map((item) => wrapChartLabel(item.name, 20).length));
  const rowHeight = Math.max(42, maxLabelLines * 13 + 20);
  const chartHeight = Math.max(240, rows.length * rowHeight + 66);
  return (
    <div className="checklist-chart-3d w-full min-w-0">
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 84, top: 14, bottom: 38 }} barCategoryGap={12}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, Math.ceil(max * 1.32)]}
            allowDecimals={false}
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            tickLine={false}
            axisLine={{ stroke: "hsl(var(--border))" }}
            label={{ value: axisLabel, position: "insideBottom", offset: -24, fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={158}
            interval={0}
            tick={<HorizontalCategoryTick maxChars={20} />}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={CHECKLIST_TOOLTIP_STYLE}
            cursor={{ fill: "hsl(var(--muted) / .42)" }}
            formatter={(value: any) => [number(Number(value)), "Responses"]}
          />
          <Bar
            dataKey="value"
            shape={<HorizontalBar3D />}
            maxBarSize={25}
            isAnimationActive={false}
            cursor={onSelect ? "pointer" : undefined}
            onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}
          >
            {rows.map((item, index) => <Cell key={item.name} fill={colorOf ? colorOf(item.name, index) : colorByName ? checklistColor(item.name, index) : color} />)}
            <LabelList dataKey="value" position="right" offset={10} formatter={(value: any) => number(Number(value))} style={{ fontSize: 11, fontWeight: 700, fill: "hsl(var(--foreground))" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {limited.hidden > 0 && <p className="mt-1 text-right text-[10px] text-muted-foreground">Top {rows.length} of {data.length.toLocaleString()} categories</p>}
    </div>
  );
}

/** Vertical 3D columns with centred, multiline labels rather than rotation. */
export function ChecklistBarV({
  data, height = 280, colorOf, yLabel = "Number of activities", xLabel, onSelect,
}: {
  data: ChecklistDatum[];
  height?: number;
  colorOf?: (name: string, index: number) => string;
  yLabel?: string;
  xLabel?: string;
  onSelect?: (name: string) => void;
}) {
  const { ref, width } = useChartContainerWidth();
  if (!data.length) return <ChecklistChartEmpty height={height} />;
  if (width > 0 && width < 560) {
    return (
      <div ref={ref} className="checklist-chart-3d w-full min-w-0">
        <ChecklistBarH data={data} colorOf={colorOf} axisLabel={yLabel} onSelect={onSelect} />
      </div>
    );
  }
  const max = Math.max(...data.map((item) => Number(item.value) || 0), 1);
  const categoryWidth = width > 0 ? (width - 84) / Math.max(1, data.length) : 160;
  const maxChars = Math.max(6, Math.min(20, Math.floor(categoryWidth / 6)));
  const maxLabelLines = Math.max(1, ...data.map((item) => wrapChartLabel(item.name, maxChars).length));
  const xAxisHeight = Math.max(42, maxLabelLines * 13 + (xLabel ? 34 : 16));
  return (
    <div ref={ref} className="checklist-chart-3d w-full min-w-0">
      <ResponsiveContainer width="100%" height={height + Math.max(0, xAxisHeight - 40)}>
        <BarChart data={data} margin={{ left: 8, right: 18, top: 34, bottom: 8 }}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" vertical={false} />
          <XAxis
            dataKey="name"
            tick={<VerticalCategoryTick maxChars={maxChars} />}
            tickLine={false}
            axisLine={{ stroke: "hsl(var(--border))" }}
            interval={0}
            height={xAxisHeight}
            label={xLabel ? { value: xLabel, position: "insideBottom", offset: -2, fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" } : undefined}
          />
          <YAxis
            allowDecimals={false}
            domain={[0, Math.ceil(max * 1.18)]}
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            tickLine={false}
            axisLine={false}
            width={58}
            label={{ value: yLabel, angle: -90, position: "insideLeft", fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }}
          />
          <Tooltip contentStyle={CHECKLIST_TOOLTIP_STYLE} cursor={{ fill: "hsl(var(--muted) / .42)" }} formatter={(value: any) => [number(Number(value)), "Count"]} />
          <Bar dataKey="value" shape={<VerticalBar3D />} maxBarSize={68} isAnimationActive={false} cursor={onSelect ? "pointer" : undefined} onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}>
            {data.map((item, index) => <Cell key={item.name} fill={colorOf ? colorOf(item.name, index) : checklistColor(item.name, index)} />)}
            <LabelList dataKey="value" position="top" offset={10} formatter={(value: any) => number(Number(value))} style={{ fontSize: 11, fontWeight: 700, fill: "hsl(var(--foreground))" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A shaded depth plane and raised markers give the trend a quiet 3D finish. */
export function ChecklistTrend({ data }: { data: { date: string; visits: number }[] }) {
  const gradientId = `checklist-trend-${useId().replace(/:/g, "")}`;
  if (!data.length) return <ChecklistChartEmpty height={240} />;
  return (
    <div className="checklist-chart-3d w-full min-w-0">
      <ResponsiveContainer width="100%" height={270}>
        <ComposedChart data={data} margin={{ top: 22, right: 26, bottom: 34, left: 4 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--chart-primary))" stopOpacity={0.34} />
              <stop offset="72%" stopColor="hsl(var(--chart-primary))" stopOpacity={0.08} />
              <stop offset="100%" stopColor="hsl(var(--chart-primary))" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} minTickGap={28} height={44} label={{ value: "Submission date", position: "insideBottom", offset: -12, fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} width={52} label={{ value: "Supervision visits", angle: -90, position: "insideLeft", fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }} />
          <Tooltip contentStyle={CHECKLIST_TOOLTIP_STYLE} formatter={(value: any) => [number(Number(value)), "Supervision visits"]} />
          <Area type="monotone" dataKey="visits" stroke="none" fill={`url(#${gradientId})`} isAnimationActive={false} />
          <Line type="monotone" dataKey="visits" stroke="hsl(var(--chart-primary))" strokeWidth={3.5} dot={<Chart3DDot r={3} />} activeDot={{ r: 5, fill: "hsl(var(--chart-primary))", stroke: "hsl(var(--card))", strokeWidth: 2 }} isAnimationActive={false} style={{ filter: "drop-shadow(0 5px 3px hsl(var(--foreground) / .18))" }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
