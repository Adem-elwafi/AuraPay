import { useId } from "react";

export interface SparklineProps {
  data: number[];
  height?: number;
  className?: string;
  strokeColor?: string;
}

/** Tiny trend line for KPI tiles. Decorative: the tile states the value in text. */
export default function Sparkline({
  data,
  height = 56,
  className,
  strokeColor = "var(--accent)",
}: SparklineProps) {
  const gid = `spark-${useId().replace(/:/g, "")}`;
  const W = 100;
  const safeData = data.length > 0 ? data : [0, 0];
  const min = Math.min(...safeData);
  const max = Math.max(...safeData);
  const span = max - min || 1;
  const padY = 6;
  const pts = safeData.map((v, i) => [
    (i / Math.max(1, safeData.length - 1)) * W,
    padY + (1 - (v - min) / span) * (height - padY * 2),
  ]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = `${line} L${W},${height} L0,${height} Z`;
  const last = pts[pts.length - 1] ?? [W, height / 2];
  const baseY = Math.min(height - 2, Math.max(2, padY + (1 - (0 - min) / span) * (height - padY * 2)));

  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      preserveAspectRatio="none"
      className={className}
      style={{ height }}
      aria-hidden
    >
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.12" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line
        x1="0"
        y1={baseY.toFixed(2)}
        x2={W}
        y2={baseY.toFixed(2)}
        stroke="var(--line)"
        strokeWidth="1"
        strokeDasharray="3 3"
        vectorEffect="non-scaling-stroke"
        opacity="0.9"
      />
      <path d={area} fill={`url(#${gid})`} />
      <path
        d={line}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r="2.2" fill={strokeColor} stroke="var(--surface)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export { Sparkline };
