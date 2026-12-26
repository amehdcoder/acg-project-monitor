import { useId } from "react";
import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  Chart3DDot, HorizontalBar3D, HorizontalCategoryTick, VerticalBar3D,
  VerticalCategoryTick, wrapChartLabel, useChartContainerWidth,
} from "./chart3d";
import CenteredPieLabel from "./CenteredPieLabel";

export interface ChecklistDatum { name: string; value: number }

/** Consulting-exhibit sequence: deep navy, clear blue, teal, then functional alerts. */
export const CHECKLIST_COLORS = [
  "hsl(var(--exhibit-navy))",
  "hsl(var(--exhibit-blue))",
  "hsl(var(--exhibit-teal))",
  "hsl(var(--exhibit-sky))",
  "hsl(var(--chart-highlight))",
  "hsl(var(--chart-danger))",
];

export const CHECKLIST_TOOLTIP_STYLE = {
  background: "hsl(var(--popover))",
  color: "hsl(var(--popover-foreground))",
  border: "1px solid hsl(var(--border))",
  borderRadius: 6,
  fontSize: 12,
  lineHeight: 1.5,
  maxWidth: 320,
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  boxShadow: "var(--shadow-soft)",
} as const;

const EXHIBIT_INK = "hsl(var(--exhibit-ink))";
const EXHIBIT_RULE = "hsl(var(--exhibit-rule))";
const number = (value: number) => Number(value || 0).toLocaleString();
const percentage = (value: number, total: number) => `${dominantPercent(value, total).toFixed(1)}%`;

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
  return CHECKLIST_COLORS[index % CHECKLIST_COLORS.length]!;
}

export function limitChartRows<T>(rows: T[], maximum = 12) {
  const safeMaximum = Math.max(1, Math.floor(maximum));
  return { rows: rows.slice(0, safeMaximum), hidden: Math.max(0, rows.length - safeMaximum) };
}

export const ChecklistChartEmpty = ({ height = 220 }: { height?: number | undefined }) => (
  <div className="flex items-center justify-center rounded-lg border border-dashed bg-muted/20 text-xs text-muted-foreground" style={{ height }}>
    No data in the current selection
  </div>
);

/**
 * Reserve real space around every ring and constrain its centre copy to the
 * largest rectangle that fits inside the circular opening. Segment percentages
 * use measured centre labels when they fit and always remain in the legend.
 */
export function checklistDonutLayout(width: number, height: number, categories: number) {
  const safeWidth = Math.max(180, width || 360);
  const columns = safeWidth < 520 ? 1 : 2;
  const legendRows = Math.ceil(Math.max(1, categories) / columns);
  const ringHeight = Math.max(210, height - Math.min(72, 10 + legendRows * 18));
  const outerRadius = Math.max(48, Math.min(112, (safeWidth - 64) / 2, (ringHeight - 44) / 2));
  const innerRadius = outerRadius * 0.64;
  return {
    columns,
    ringHeight,
    outerRadius,
    innerRadius,
    centerTextWidth: innerRadius * 1.35,
    centerFontSize: Math.max(18, Math.min(30, innerRadius * 0.43)),
  };
}

/** Raised donut with protected centre copy and a fully wrapping counted legend. */
export function ChecklistDonut({
  data, height = 292, centerLabel, onSelect,
}: {
  data: ChecklistDatum[];
  height?: number | undefined;
  centerLabel?: string | undefined;
  onSelect?: ((name: string) => void) | undefined;
}) {
  const { ref, width } = useChartContainerWidth();
  if (!data.length) return <ChecklistChartEmpty height={height} />;
  const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  if (total <= 0) return <ChecklistChartEmpty height={height} />;
  const ordered = [...data].sort((a, b) => Number(b.value) - Number(a.value));
  const colors = ordered.map((item, index) => checklistColor(item.name, index));
  const layout = checklistDonutLayout(width, height, ordered.length);
  const totalLabel = number(total);
  const totalFontSize = Math.min(layout.centerFontSize, layout.centerTextWidth / Math.max(2.8, totalLabel.length * 0.58));
  return (
    <div
      ref={ref}
      className="checklist-chart-3d checklist-donut-exhibit w-full min-w-0"
      role="img"
      aria-label={ordered.map((item) => `${item.name}: ${number(item.value)}, ${percentage(item.value, total)}`).join("; ")}
    >
      <div className="relative mx-auto w-full min-w-0" style={{ height: layout.ringHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 22, right: 30, bottom: 22, left: 30 }}>
            <Pie
              data={ordered}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy={layout.ringHeight / 2 + 5}
              innerRadius={layout.innerRadius}
              outerRadius={layout.outerRadius}
              paddingAngle={ordered.length > 1 ? 1.5 : 0}
              cornerRadius={2}
              stroke="none"
              isAnimationActive={false}
              tooltipType="none"
              style={{ pointerEvents: "none" }}
            >
              {ordered.map((item, index) => <Cell key={`base-${item.name}`} fill={colors[index]} opacity={0.48} />)}
            </Pie>
            <Pie
              data={ordered}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy={layout.ringHeight / 2 - 3}
              innerRadius={layout.innerRadius}
              outerRadius={layout.outerRadius}
              paddingAngle={ordered.length > 1 ? 1.5 : 0}
              cornerRadius={2}
              stroke="hsl(var(--card))"
              strokeWidth={2}
              label={(props: any) => <CenteredPieLabel {...props} />}
              labelLine={false}
              isAnimationActive={false}
              cursor={onSelect ? "pointer" : undefined}
              onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}
              style={{ filter: "drop-shadow(0 6px 4px hsl(var(--foreground) / .14))" }}
            >
              {ordered.map((item, index) => <Cell key={item.name} fill={colors[index]} />)}
            </Pie>
            <Tooltip
              contentStyle={CHECKLIST_TOOLTIP_STYLE}
              formatter={(value: any, name: any) => [`${number(Number(value))} (${percentage(Number(value), total)})`, name]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-[calc(50%+3px)] flex-col items-center justify-center text-center"
          style={{ width: layout.centerTextWidth }}
        >
          <span
            className="block w-full whitespace-nowrap font-display font-extrabold leading-none tracking-tight tabular-nums"
            style={{ color: colors[0], fontSize: totalFontSize }}
          >
            {totalLabel}
          </span>
          <span className="mt-1.5 block w-full whitespace-normal break-words text-[9px] font-semibold leading-[1.2] text-muted-foreground">
            {centerLabel ?? "Total responses"}
          </span>
        </div>
      </div>
      <div
        className="mt-1 grid items-start gap-x-5 gap-y-1.5 border-t pt-2"
        style={{ gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`, borderColor: EXHIBIT_RULE }}
      >
        {ordered.map((item, index) => (
          <button
            key={item.name}
            type="button"
            disabled={!onSelect}
            onClick={() => onSelect?.(item.name)}
            className={`grid min-h-9 min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded-sm px-1.5 py-1.5 text-left text-[10px] leading-snug ${onSelect ? "hover:bg-muted/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring" : "cursor-default"}`}
          >
            <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-[1px]" style={{ background: colors[index] }} />
            <span className="min-w-0 whitespace-normal break-words font-medium text-foreground">{item.name}</span>
            <span className="min-w-[64px] whitespace-nowrap pr-0.5 text-right font-semibold tabular-nums text-foreground">
              {number(item.value)} <span className="text-muted-foreground">· {percentage(item.value, total)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Clean ranked bars: strong category labels, no grid clutter, exact end values. */
export function ChecklistBarH({
  data, color = CHECKLIST_COLORS[0], axisLabel = "Number of responses", colorByName = false, colorOf, maxBars = 12, onSelect,
}: {
  data: ChecklistDatum[];
  color?: string | undefined;
  axisLabel?: string | undefined;
  colorByName?: boolean | undefined;
  colorOf?: ((name: string, index: number) => string) | undefined;
  maxBars?: number | undefined;
  onSelect?: ((name: string) => void) | undefined;
}) {
  const { ref, width } = useChartContainerWidth();
  if (!data.length) return <ChecklistChartEmpty />;
  const limited = limitChartRows(data, maxBars);
  const rows = limited.rows;
  const max = Math.max(...rows.map((item) => Number(item.value) || 0), 1);
  const labelWidth = width > 0 && width < 430 ? 122 : 164;
  const maxChars = Math.max(12, Math.min(21, Math.floor((labelWidth - 16) / 6)));
  const maxLabelLines = Math.max(1, ...rows.map((item) => wrapChartLabel(item.name, maxChars).length));
  const rowHeight = Math.max(42, maxLabelLines * 13 + 20);
  const chartHeight = Math.max(240, rows.length * rowHeight + 56);
  return (
    <div ref={ref} className="checklist-chart-3d checklist-bar-exhibit w-full min-w-0">
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart data={rows} layout="vertical" margin={{ left: 2, right: 68, top: 12, bottom: 10 }} barCategoryGap={13}>
          <XAxis
            type="number"
            domain={[0, Math.ceil(max * 1.22)]}
            allowDecimals={false}
            tick={false}
            tickLine={false}
            axisLine={false}
            height={32}
            label={{ value: axisLabel, position: "insideBottom", offset: -10, fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={labelWidth}
            interval={0}
            tick={<HorizontalCategoryTick maxChars={maxChars} fill={EXHIBIT_INK} />}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={CHECKLIST_TOOLTIP_STYLE}
            cursor={{ fill: "hsl(var(--exhibit-blue) / .055)" }}
            formatter={(value: any) => [number(Number(value)), "Responses"]}
          />
          <Bar
            dataKey="value"
            shape={<HorizontalBar3D />}
            maxBarSize={23}
            isAnimationActive={false}
            cursor={onSelect ? "pointer" : undefined}
            onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}
          >
            {rows.map((item, index) => <Cell key={item.name} fill={colorOf ? colorOf(item.name, index) : colorByName ? checklistColor(item.name, index) : color} />)}
            <LabelList dataKey="value" position="right" offset={9} formatter={(value: any) => number(Number(value))} style={{ fontSize: 11, fontWeight: 750, fill: EXHIBIT_INK }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {limited.hidden > 0 && <p className="mt-1 border-t pt-2 text-right text-[10px] text-muted-foreground" style={{ borderColor: EXHIBIT_RULE }}>Top {rows.length} of {data.length.toLocaleString()} categories</p>}
    </div>
  );
}

/** Vertical exhibit columns with complete multiline labels and quiet axes. */
export function ChecklistBarV({
  data, height = 280, colorOf, yLabel = "Number of activities", xLabel, onSelect,
}: {
  data: ChecklistDatum[];
  height?: number | undefined;
  colorOf?: ((name: string, index: number) => string) | undefined;
  yLabel?: string | undefined;
  xLabel?: string | undefined;
  onSelect?: ((name: string) => void) | undefined;
}) {
  const { ref, width } = useChartContainerWidth();
  if (!data.length) return <ChecklistChartEmpty height={height} />;
  if (width > 0 && width < 560) {
    return (
      <div ref={ref} className="checklist-chart-3d checklist-bar-exhibit w-full min-w-0">
        <ChecklistBarH data={data} colorOf={colorOf} axisLabel={yLabel} onSelect={onSelect} />
      </div>
    );
  }
  const max = Math.max(...data.map((item) => Number(item.value) || 0), 1);
  const categoryWidth = width > 0 ? (width - 64) / Math.max(1, data.length) : 160;
  const maxChars = Math.max(6, Math.min(20, Math.floor(categoryWidth / 6)));
  const maxLabelLines = Math.max(1, ...data.map((item) => wrapChartLabel(item.name, maxChars).length));
  const xAxisHeight = Math.max(42, maxLabelLines * 13 + (xLabel ? 34 : 16));
  return (
    <div ref={ref} className="checklist-chart-3d checklist-bar-exhibit w-full min-w-0">
      <ResponsiveContainer width="100%" height={height + Math.max(0, xAxisHeight - 40)}>
        <BarChart data={data} margin={{ left: 4, right: 16, top: 30, bottom: 8 }} barCategoryGap="32%">
          <XAxis
            dataKey="name"
            tick={<VerticalCategoryTick maxChars={maxChars} fill={EXHIBIT_INK} />}
            tickLine={false}
            axisLine={{ stroke: EXHIBIT_RULE }}
            interval={0}
            height={xAxisHeight}
            label={(xLabel ? { value: xLabel, position: "insideBottom", offset: -2, fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" } : undefined)!}
          />
          <YAxis
            allowDecimals={false}
            domain={[0, Math.ceil(max * 1.16)]}
            tick={false}
            tickLine={false}
            axisLine={false}
            width={34}
            label={{ value: yLabel, angle: -90, position: "insideLeft", fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }}
          />
          <Tooltip contentStyle={CHECKLIST_TOOLTIP_STYLE} cursor={{ fill: "hsl(var(--exhibit-blue) / .055)" }} formatter={(value: any) => [number(Number(value)), "Count"]} />
          <Bar dataKey="value" shape={<VerticalBar3D />} maxBarSize={56} isAnimationActive={false} cursor={onSelect ? "pointer" : undefined} onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}>
            {data.map((item, index) => <Cell key={item.name} fill={colorOf ? colorOf(item.name, index) : checklistColor(item.name, index)} />)}
            <LabelList dataKey="value" position="top" offset={9} formatter={(value: any) => number(Number(value))} style={{ fontSize: 11, fontWeight: 750, fill: EXHIBIT_INK }} />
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
              <stop offset="0%" stopColor="hsl(var(--exhibit-blue))" stopOpacity={0.28} />
              <stop offset="72%" stopColor="hsl(var(--exhibit-blue))" stopOpacity={0.07} />
              <stop offset="100%" stopColor="hsl(var(--exhibit-blue))" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={EXHIBIT_RULE} strokeDasharray="2 6" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={{ stroke: EXHIBIT_RULE }} minTickGap={28} height={44} label={{ value: "Submission date", position: "insideBottom", offset: -12, fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} width={52} label={{ value: "Supervision visits", angle: -90, position: "insideLeft", fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }} />
          <Tooltip contentStyle={CHECKLIST_TOOLTIP_STYLE} formatter={(value: any) => [number(Number(value)), "Supervision visits"]} />
          <Area type="monotone" dataKey="visits" stroke="none" fill={`url(#${gradientId})`} isAnimationActive={false} />
          <Line type="monotone" dataKey="visits" stroke="hsl(var(--exhibit-blue))" strokeWidth={3} dot={<Chart3DDot r={3} />} activeDot={{ r: 5, fill: "hsl(var(--exhibit-blue))", stroke: "hsl(var(--card))", strokeWidth: 2 }} isAnimationActive={false} style={{ filter: "drop-shadow(0 4px 3px hsl(var(--foreground) / .14))" }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
