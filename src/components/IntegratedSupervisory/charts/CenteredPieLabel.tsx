/** Centred, collision-aware percentage labels for Checklist donut segments. */

export interface PieLabelGeometryInput {
  cx?: number | undefined;
  cy?: number | undefined;
  midAngle?: number | undefined;
  innerRadius?: number | undefined;
  outerRadius?: number | undefined;
  percent?: number | undefined;
}

export function centeredPieLabelLayout({
  cx = 0, cy = 0, midAngle = 0, innerRadius = 0, outerRadius = 0, percent = 0,
}: PieLabelGeometryInput) {
  if (percent <= 0 || outerRadius <= innerRadius) return null;
  const radius = innerRadius + (outerRadius - innerRadius) / 2;
  const arcLength = radius * Math.PI * 2 * percent;
  const thickness = outerRadius - innerRadius;
  // A bold percentage needs about 3.4 font units across. Both dimensions
  // must fit before a label is allowed onto the ring.
  const fontSize = Math.min(11, thickness * 0.32, arcLength / 3.4);
  if (fontSize < 8) return null;
  const angle = -midAngle * (Math.PI / 180);
  return {
    x: cx + radius * Math.cos(angle),
    y: cy + radius * Math.sin(angle),
    fontSize,
    radius,
    arcLength,
    thickness,
  };
}

export function centeredPieLabelText(percent: number) {
  if (percent >= 1) return "100.0%";
  return `${Math.min(99.9, Number((percent * 100).toFixed(1))).toFixed(1)}%`;
}

function labelInk(fill: unknown) {
  const color = String(fill ?? "");
  if (color.includes("chart-highlight") || color.includes("exhibit-sky")) return "hsl(var(--exhibit-ink))";
  return "hsl(var(--primary-foreground))";
}

export default function CenteredPieLabel(props: PieLabelGeometryInput & { fill?: string | undefined }) {
  const layout = centeredPieLabelLayout(props);
  if (!layout) return null;
  return (
    <text
      data-pie-label="centred"
      x={layout.x}
      y={layout.y}
      textAnchor="middle"
      dominantBaseline="central"
      fill={labelInk(props.fill)}
      fontSize={layout.fontSize}
      fontWeight={800}
      letterSpacing={-0.15}
      stroke="hsl(var(--card) / .18)"
      strokeWidth={0.6}
      paintOrder="stroke"
      style={{ pointerEvents: "none" }}
    >
      {centeredPieLabelText(Number(props.percent ?? 0))}
    </text>
  );
}
