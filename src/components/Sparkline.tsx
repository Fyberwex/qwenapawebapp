import { useMemo, useRef } from "react";
import type { HistoryPoint } from "../hooks/useLiveMonitor";
import { formatCount } from "../lib/aparat";

const W = 620;
const H = 170;
const PAD_X = 6;
const PAD_TOP = 14;
const PAD_BOTTOM = 22;

interface SparklineProps {
  data: HistoryPoint[];
  lastDelta: number | null;
}

export default function Sparkline({ data, lastDelta }: SparklineProps) {
  const firstDrawRef = useRef(true);

  const model = useMemo(() => {
    if (data.length < 2) return null;
    const values = data.map((d) => d.v);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const span = rawMax - rawMin || Math.max(4, rawMax * 0.08) || 8;
    const min = rawMin - span * 0.12;
    const max = rawMax + span * 0.12;

    const x = (i: number) => PAD_X + (i / (data.length - 1)) * (W - PAD_X * 2);
    const y = (v: number) =>
      PAD_TOP + (1 - (v - min) / (max - min)) * (H - PAD_TOP - PAD_BOTTOM);

    const line = data.map((d, i) => `${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join(" ");
    const area =
      `M ${x(0).toFixed(1)},${(H - PAD_BOTTOM).toFixed(1)} L ` +
      data.map((d, i) => `${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join(" L ") +
      ` L ${x(data.length - 1).toFixed(1)},${(H - PAD_BOTTOM).toFixed(1)} Z`;

    const last = data[data.length - 1];
    if (firstDrawRef.current) firstDrawRef.current = false;

    return {
      line,
      area,
      lastX: x(data.length - 1),
      lastY: y(last.v),
      midY: y((min + max) / 2),
      maxLabel: formatCount(rawMax),
      minLabel: formatCount(rawMin),
      midLabel: formatCount(Math.round((rawMax + rawMin) / 2)),
    };
  }, [data]);

  if (!model) {
    return (
      <div className="flex h-[170px] flex-col items-center justify-center gap-2 text-fog-500">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" className="blink-soft">
          <path
            d="M3 17l4.5-6 3.5 3 5-7 5 5.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <p className="font-mono text-[0.7rem] tracking-[0.18em] uppercase">
          collecting samples…
        </p>
      </div>
    );
  }

  const trend = lastDelta === null ? "teal" : lastDelta >= 0 ? "gain" : "loss";
  const stroke =
    trend === "gain" ? "var(--color-gain)" : trend === "loss" ? "var(--color-loss)" : "var(--color-teal-hi)";

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Audience over time"
    >
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {[PAD_TOP, model.midY, H - PAD_BOTTOM].map((gy) => (
        <line
          key={gy}
          x1={PAD_X}
          x2={W - PAD_X}
          y1={gy}
          y2={gy}
          stroke="rgba(125,141,161,0.16)"
          strokeDasharray="3 5"
          strokeWidth="1"
        />
      ))}

      <path d={model.area} fill="url(#spark-fill)" />
      <polyline
        points={model.line}
        fill="none"
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="draw-in"
        style={{ ["--dash" as string]: "2400" }}
      />
      <circle cx={model.lastX} cy={model.lastY} r="3.2" fill={stroke} className="spark-dot" />
      <circle
        cx={model.lastX}
        cy={model.lastY}
        r="8"
        fill="none"
        stroke={stroke}
        strokeOpacity="0.35"
        className="spark-dot"
      />

      <text x={W - PAD_X} y={PAD_TOP - 4} textAnchor="end" className="spark-label">
        {model.maxLabel}
      </text>
      <text x={W - PAD_X} y={model.midY - 4} textAnchor="end" className="spark-label">
        {model.midLabel}
      </text>
      <text x={W - PAD_X} y={H - PAD_BOTTOM - 4} textAnchor="end" className="spark-label">
        {model.minLabel}
      </text>
    </svg>
  );
}
