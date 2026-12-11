import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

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
  borderRadius: 10,
  fontSize: 12,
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

/** Clean donut with one centre message and a non-overlapping counted legend. */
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
  const ringHeight = Math.max(174, height - Math.min(92, 12 + legendRows * 20));
  return (
    <div
      className="w-full min-w-0"
      role="img"
      aria-label={`${centerLabel ?? top.name}: ${number(top.value)} of ${number(total)}, ${topPct} percent`}
    >
      <div className="relative w-full min-w-0" style={{ height: ringHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 10, right: 16, bottom: 10, left: 16 }}>
            <Pie
              data={ordered}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="58%"
              outerRadius="82%"
              paddingAngle={ordered.length > 1 ? 1.5 : 0}
              cornerRadius={4}
              stroke="hsl(var(--card))"
              strokeWidth={2}
              labelLine={false}
              isAnimationActive={false}
              cursor={onSelect ? "pointer" : undefined}
              onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}
            >
              {ordered.map((item, index) => <Cell key={item.name} fill={colors[index]} />)}
            </Pie>
            <Tooltip
              contentStyle={CHECKLIST_TOOLTIP_STYLE}
              formatter={(value: any, name: any) => [`${number(Number(value))} (${percentage(Number(value), total)})`, name]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-3xl font-extrabold leading-none tracking-tight" style={{ color: colors[0] }}>
            {topPct}%
          </span>
          <span className="mt-1 max-w-[46%] truncate text-[10px] font-semibold text-muted-foreground" title={centerLabel ?? top.name}>
            {centerLabel ?? top.name}
          </span>
          <span className="mt-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">n = {number(total)}</span>
        </div>
      </div>
      <div className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
        {ordered.map((item, index) => (
          <button
            key={item.name}
            type="button"
            disabled={!onSelect}
            onClick={() => onSelect?.(item.name)}
            className={`flex min-h-7 min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left text-[10px] ${onSelect ? "hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : "cursor-default"}`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: colors[index] }} />
            <span className="min-w-0 flex-1 truncate font-medium text-foreground" title={item.name}>{item.name}</span>
            <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">{number(item.value)} · {percentage(item.value, total)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Ranked horizontal bars with bounded height and exact value labels. */
export function ChecklistBarH({
  data, color = CHECKLIST_COLORS[0], axisLabel = "Number of responses", colorByName = false, maxBars = 12, onSelect,
}: {
  data: ChecklistDatum[];
  color?: string;
  axisLabel?: string;
  colorByName?: boolean;
  maxBars?: number;
  onSelect?: (name: string) => void;
}) {
  if (!data.length) return <ChecklistChartEmpty />;
  const limited = limitChartRows(data, maxBars);
  const rows = limited.rows;
  const max = Math.max(...rows.map((item) => Number(item.value) || 0), 1);
  return (
    <div className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={Math.min(520, Math.max(220, rows.length * 40 + 54))}>
        <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 58, top: 10, bottom: 28 }}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, Math.ceil(max * 1.12)]}
            allowDecimals={false}
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            tickLine={false}
            axisLine={{ stroke: "hsl(var(--border))" }}
            label={{ value: axisLabel, position: "insideBottom", offset: -18, fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={150}
            tick={{ fontSize: 10, fontWeight: 600, fill: "hsl(var(--foreground))" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: string) => String(value).length > 27 ? `${String(value).slice(0, 26)}…` : String(value)}
          />
          <Tooltip
            contentStyle={CHECKLIST_TOOLTIP_STYLE}
            cursor={{ fill: "hsl(var(--muted) / .55)" }}
            formatter={(value: any) => [number(Number(value)), "Responses"]}
          />
          <Bar
            dataKey="value"
            radius={[0, 5, 5, 0]}
            maxBarSize={22}
            isAnimationActive={false}
            cursor={onSelect ? "pointer" : undefined}
            onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}
          >
            {rows.map((item, index) => <Cell key={item.name} fill={colorByName ? checklistColor(item.name, index) : color} />)}
            <LabelList dataKey="value" position="right" formatter={(value: any) => number(Number(value))} style={{ fontSize: 11, fontWeight: 700, fill: "hsl(var(--foreground))" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {limited.hidden > 0 && <p className="mt-1 text-right text-[10px] text-muted-foreground">Top {rows.length} of {data.length.toLocaleString()} categories</p>}
    </div>
  );
}

/** Vertical category bars with semantic colours and stable value labels. */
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
  if (!data.length) return <ChecklistChartEmpty height={height} />;
  const max = Math.max(...data.map((item) => Number(item.value) || 0), 1);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: 6, right: 12, top: 26, bottom: xLabel ? 38 : 18 }}>
        <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 11, fontWeight: 600, fill: "hsl(var(--foreground))" }}
          tickLine={false}
          axisLine={{ stroke: "hsl(var(--border))" }}
          interval={0}
          height={xLabel ? 54 : 40}
          angle={data.length > 5 ? -14 : 0}
          textAnchor={data.length > 5 ? "end" : "middle"}
          label={xLabel ? { value: xLabel, position: "insideBottom", offset: -6, fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" } : undefined}
        />
        <YAxis
          allowDecimals={false}
          domain={[0, Math.ceil(max * 1.15)]}
          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
          tickLine={false}
          axisLine={false}
          width={54}
          label={{ value: yLabel, angle: -90, position: "insideLeft", fontSize: 10, fontWeight: 600, fill: "hsl(var(--muted-foreground))" }}
        />
        <Tooltip contentStyle={CHECKLIST_TOOLTIP_STYLE} cursor={{ fill: "hsl(var(--muted) / .55)" }} formatter={(value: any) => [number(Number(value)), "Count"]} />
        <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={68} isAnimationActive={false} cursor={onSelect ? "pointer" : undefined} onClick={(item: any) => onSelect?.(String(item?.name ?? item?.payload?.name ?? ""))}>
          {data.map((item, index) => <Cell key={item.name} fill={colorOf ? colorOf(item.name, index) : checklistColor(item.name, index)} />)}
          <LabelList dataKey="value" position="top" formatter={(value: any) => number(Number(value))} style={{ fontSize: 11, fontWeight: 700, fill: "hsl(var(--foreground))" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ChecklistTrend({ data }: { data: { date: string; visits: number }[] }) {
  if (!data.length) return <ChecklistChartEmpty height={240} />;
  return (
    <ResponsiveContainer width="100%" height={250}>
      <LineChart data={data} margin={{ top: 18, right: 18, bottom: 8, left: 0 }}>
        <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} minTickGap={24} />
        <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} width={48} />
        <Tooltip contentStyle={CHECKLIST_TOOLTIP_STYLE} formatter={(value: any) => [number(Number(value)), "Supervision visits"]} />
        <Line type="monotone" dataKey="visits" stroke="hsl(var(--chart-primary))" strokeWidth={2.5} dot={false} activeDot={{ r: 4, fill: "hsl(var(--chart-primary))", stroke: "hsl(var(--card))", strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
