/** Lightweight SVG depth and fully wrapped labels for Checklist charts. */
import { useEffect, useRef, useState } from "react";

/** One small observer lets category wrapping follow the real available width. */
export function useChartContainerWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const update = () => setWidth(Math.round(element.getBoundingClientRect().width));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

type CategoryTickProps = {
  x?: number | undefined;
  y?: number | undefined;
  payload?: { value?: unknown } | undefined;
  maxChars?: number | undefined;
  fill?: string | undefined;
};

/** Preserve every word, including unusually long unbroken source values. */
export function wrapChartLabel(value: unknown, maxChars = 20): string[] {
  const text = String(value ?? "").trim() || "Unspecified";
  const width = Math.max(6, Math.floor(maxChars));
  const words = text.split(/\s+/).flatMap((word) => {
    if (word.length <= width) return [word];
    const parts: string[] = [];
    for (let index = 0; index < word.length; index += width) parts.push(word.slice(index, index + width));
    return parts;
  });
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (!line) line = word;
    else if (`${line} ${word}`.length <= width) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function HorizontalCategoryTick({ x = 0, y = 0, payload, maxChars = 20, fill = "hsl(var(--exhibit-ink))" }: CategoryTickProps) {
  const lines = wrapChartLabel(payload?.value, maxChars);
  return (
    <text x={x - 8} y={y} textAnchor="end" fill={fill} fontSize={10.5} fontWeight={600} dominantBaseline="middle">
      {lines.map((line, index) => (
        <tspan key={`${line}-${index}`} x={x - 8} dy={index === 0 ? -(lines.length - 1) * 6.5 : 13}>{line}</tspan>
      ))}
    </text>
  );
}

export function VerticalCategoryTick({ x = 0, y = 0, payload, maxChars = 16, fill = "hsl(var(--exhibit-ink))" }: CategoryTickProps) {
  const lines = wrapChartLabel(payload?.value, maxChars);
  return (
    <text x={x} y={y + 9} textAnchor="middle" fill={fill} fontSize={10.5} fontWeight={600}>
      {lines.map((line, index) => (
        <tspan key={`${line}-${index}`} x={x} dy={index === 0 ? 0 : 13}>{line}</tspan>
      ))}
    </text>
  );
}

type BarShapeProps = {
  x?: number | undefined;
  y?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  fill?: string | undefined;
};

/** A front, top and end face give horizontal bars depth without WebGL. */
export function HorizontalBar3D({ x = 0, y = 0, width = 0, height = 0, fill = "hsl(var(--chart-primary))" }: BarShapeProps) {
  if (width <= 0 || height <= 0) return null;
  const depth = Math.min(6, Math.max(2, height * 0.22), Math.max(2, width * 0.3));
  const frontY = y + depth;
  const frontHeight = Math.max(1, height - depth);
  const right = x + width;
  return (
    <g>
      <polygon points={`${x},${frontY} ${x + depth},${y} ${right + depth},${y} ${right},${frontY}`} fill={fill} />
      <polygon points={`${x},${frontY} ${x + depth},${y} ${right + depth},${y} ${right},${frontY}`} fill="hsl(var(--card))" opacity={0.24} />
      <polygon points={`${right},${frontY} ${right + depth},${y} ${right + depth},${y + frontHeight} ${right},${y + height}`} fill={fill} />
      <polygon points={`${right},${frontY} ${right + depth},${y} ${right + depth},${y + frontHeight} ${right},${y + height}`} fill="hsl(var(--foreground))" opacity={0.2} />
      <rect x={x} y={frontY} width={width} height={frontHeight} rx={2.5} fill={fill} />
      <rect x={x + 1} y={frontY + 1} width={Math.max(0, width - 2)} height={Math.max(1, frontHeight * 0.3)} rx={1.5} fill="hsl(var(--card))" opacity={0.13} />
    </g>
  );
}

/** Matching three-face treatment for vertical columns. */
export function VerticalBar3D({ x = 0, y = 0, width = 0, height = 0, fill = "hsl(var(--chart-primary))" }: BarShapeProps) {
  if (width <= 0 || height <= 0) return null;
  const depth = Math.min(7, Math.max(2, width * 0.12), Math.max(2, height * 0.2));
  const frontWidth = Math.max(1, width - depth);
  const frontY = y + depth;
  const frontHeight = Math.max(1, height - depth);
  const right = x + frontWidth;
  return (
    <g>
      <polygon points={`${x},${frontY} ${x + depth},${y} ${x + width},${y} ${right},${frontY}`} fill={fill} />
      <polygon points={`${x},${frontY} ${x + depth},${y} ${x + width},${y} ${right},${frontY}`} fill="hsl(var(--card))" opacity={0.28} />
      <polygon points={`${right},${frontY} ${x + width},${y} ${x + width},${y + frontHeight} ${right},${y + height}`} fill={fill} />
      <polygon points={`${right},${frontY} ${x + width},${y} ${x + width},${y + frontHeight} ${right},${y + height}`} fill="hsl(var(--foreground))" opacity={0.2} />
      <rect x={x} y={frontY} width={frontWidth} height={frontHeight} rx={2.5} fill={fill} />
      <rect x={x + 1} y={frontY + 1} width={Math.max(1, frontWidth * 0.18)} height={Math.max(1, frontHeight - 2)} rx={1.5} fill="hsl(var(--card))" opacity={0.16} />
    </g>
  );
}

type DotProps = { cx?: number | undefined; cy?: number | undefined; fill?: string | undefined; stroke?: string | undefined; r?: number | undefined };

/** Small raised markers stay crisp and require no animation. */
export function Chart3DDot({ cx = 0, cy = 0, fill, stroke, r = 3.5 }: DotProps) {
  const color = fill ?? stroke ?? "hsl(var(--chart-primary))";
  return (
    <g>
      <circle cx={cx + 1.5} cy={cy + 2.5} r={r + 0.5} fill="hsl(var(--foreground))" opacity={0.18} />
      <circle cx={cx} cy={cy} r={r} fill={color} stroke="hsl(var(--card))" strokeWidth={1.5} />
      <circle cx={cx - r * 0.25} cy={cy - r * 0.3} r={Math.max(0.8, r * 0.25)} fill="hsl(var(--card))" opacity={0.65} />
    </g>
  );
}
