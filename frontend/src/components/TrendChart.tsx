import type { InbodyTrend, TrendSeriesPoint } from '../types/fitpulse';

interface Props {
  trend: InbodyTrend | null;
}

export function TrendChart({ trend }: Props) {
  const series = trend?.series ?? [];
  const changes = Object.values(trend?.changes ?? {});

  const w = 520;
  const h = 175;
  const padX = 45;
  const padY = 22;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2 - 15;

  const renderMetricLine = (key: keyof Omit<TrendSeriesPoint, 'date'>, color: string) => {
    const pts = series
      .map((s, idx) => ({ idx, val: s[key] }))
      .filter((p): p is { idx: number; val: number } => typeof p.val === 'number');

    if (pts.length === 0) return null;
    const vals = pts.map((p) => p.val);
    const min = Math.min(...vals) - 1;
    const max = Math.max(...vals) + 1;
    const range = Math.max(1, max - min);

    const coords = pts.map((p) => {
      const x = series.length === 1 ? w / 2 : padX + (p.idx / (series.length - 1)) * plotW;
      const y = padY + plotH - ((p.val - min) / range) * plotH;
      return { x, y, val: p.val };
    });

    return (
      <g key={key}>
        {coords.length > 1 && (
          <polyline
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={coords.map((c) => `${c.x},${c.y}`).join(' ')}
          />
        )}
        {coords.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r="3.5" fill={color} />
            <text
              x={c.x}
              y={c.y - 7}
              fontSize="9"
              textAnchor="middle"
              fill={color}
              fontWeight="700"
            >
              {c.val}
            </text>
          </g>
        ))}
      </g>
    );
  };

  return (
    <>
      <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 border border-slate-100 dark:border-slate-800 min-h-[200px] flex items-center justify-center text-xs text-slate-400">
        {series.length === 0 ? (
          <span>확정된 인바디 기록이 쌓이면 체중 · 골격근량 · 체지방률 추이가 그려집니다.</span>
        ) : (
          <div className="w-full">
            <div className="flex items-center gap-4 text-[11px] font-semibold mb-2">
              <span className="text-indigo-500">● 체중 (kg)</span>
              <span className="text-emerald-500">● 골격근량 (kg)</span>
              <span className="text-amber-500">● 체지방률 (%)</span>
            </div>
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible">
              <line
                x1={padX}
                y1={padY}
                x2={w - padX}
                y2={padY}
                className="stroke-slate-200 dark:stroke-slate-700"
                strokeDasharray="3"
              />
              <line
                x1={padX}
                y1={padY + plotH / 2}
                x2={w - padX}
                y2={padY + plotH / 2}
                className="stroke-slate-200 dark:stroke-slate-700"
                strokeDasharray="3"
              />
              <line
                x1={padX}
                y1={padY + plotH}
                x2={w - padX}
                y2={padY + plotH}
                className="stroke-slate-300 dark:stroke-slate-600"
              />
              {renderMetricLine('weight', '#6366f1')}
              {renderMetricLine('skeletalMuscleMass', '#10b981')}
              {renderMetricLine('bodyFatPercent', '#f59e0b')}
              {series.map((s, idx) => {
                const x = series.length === 1 ? w / 2 : padX + (idx / (series.length - 1)) * plotW;
                return (
                  <text
                    key={idx}
                    x={x}
                    y={h - 4}
                    fontSize="9"
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400"
                  >
                    {s.date ? s.date.slice(5, 10) : ''}
                  </text>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {changes.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-4">
          {changes.map((c, idx) => (
            <span
              key={idx}
              className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {c.label} {c.from} → {c.to} ({c.diff > 0 ? `+${c.diff}` : c.diff})
            </span>
          ))}
        </div>
      )}
    </>
  );
}
