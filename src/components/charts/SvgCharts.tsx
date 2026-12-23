import React from 'react';

export function AreaTrendChart({
  data,
}: {
  data: Array<{ date: string; revenue: number; profit?: number }>;
}) {
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center text-xs text-slate-400">
        Chưa có dữ liệu doanh thu để hiển thị biểu đồ.
      </div>
    );
  }

  const width = 620;
  const height = 220;
  const padL = 62;
  const padR = 26;
  const padT = 26;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(...data.map((d) => d.revenue), 50_000_000);
  const ceilMax = Math.ceil(maxVal / 50_000_000) * 50_000_000;
  const ticks = 5;

  const points = data.map((d, idx) => {
    const x = padL + (data.length === 1 ? plotW / 2 : (idx / (data.length - 1)) * plotW);
    const y = padT + plotH - (d.revenue / ceilMax) * plotH;
    return { ...d, x, y };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const lastIdx = points.length - 1;
  const activeIdx = hoverIdx ?? lastIdx;

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-56 w-full overflow-visible">
        <defs>
          <linearGradient id="techpcRevArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {Array.from({ length: ticks + 1 }).map((_, idx) => {
          const val = (ceilMax / ticks) * idx;
          const y = padT + plotH - (val / ceilMax) * plotH;
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-navy-700"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
              >
                {val === 0 ? '0' : `${Math.round(val / 1_000_000)} tr`}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#techpcRevArea)" />
        <path d={linePath} fill="none" stroke="#2563EB" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

        {points.map((p, idx) => {
          const isFocus = idx === activeIdx;
          const millions = Math.round(p.revenue / 1_000_000);
          return (
            <g
              key={p.date}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <text
                x={p.x}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-400 text-[10px]"
              >
                {p.date}
              </text>

              {isFocus ? (
                <g transform={`translate(${p.x}, ${Math.max(18, p.y - 24)})`}>
                  <rect x="-24" y="-12" width="48" height="20" rx="6" fill="#2563EB" />
                  <text x="0" y="2" textAnchor="middle" className="fill-white text-[10px] font-semibold">
                    {millions} tr
                  </text>
                </g>
              ) : (
                <text
                  x={idx === 0 ? p.x + 12 : p.x}
                  y={p.y - 11}
                  textAnchor="middle"
                  className="fill-slate-600 text-[10px] font-semibold dark:fill-slate-300"
                >
                  {millions} tr
                </text>
              )}

              <circle
                cx={p.x}
                cy={p.y}
                r={isFocus ? 5.5 : 4}
                fill="#FFFFFF"
                stroke="#2563EB"
                strokeWidth="2.5"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function DonutChart({
  total,
  segments,
}: {
  total: number;
  segments: Array<{ label: string; value: number; color: string }>;
}) {
  const radius = 52;
  const stroke = 16;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(1, total);

  let cumulative = 0;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
        <svg viewBox="0 0 140 140" className="h-40 w-40 -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="transparent"
            stroke="currentColor"
            strokeWidth={stroke}
            className="text-slate-100 dark:text-navy-800"
          />
          {segments.map((seg) => {
            const pct = seg.value / safeTotal;
            const dash = pct * circumference;
            const offset = -cumulative * circumference;
            cumulative += pct;
            if (seg.value <= 0) return null;
            return (
              <circle
                key={seg.label}
                cx="70"
                cy="70"
                r={radius}
                fill="transparent"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-[#17263B] dark:text-white">{total}</span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Hồ sơ</span>
        </div>
      </div>

      <div className="min-w-[160px] flex-1 space-y-2.5">
        {segments.map((seg) => {
          const pct = total > 0 ? ((seg.value / total) * 100).toFixed(1) : '0.0';
          return (
            <div key={seg.label} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-slate-600 dark:text-slate-300">{seg.label}</span>
              </div>
              <span className="font-semibold text-[#17263B] dark:text-white">
                {seg.value}{' '}
                <span className="font-normal text-slate-400">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
