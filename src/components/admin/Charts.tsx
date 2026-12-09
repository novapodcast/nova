'use client';
import React from 'react';

// Minimal dependency-free SVG charts for the admin analytics dashboard.
// All charts render real aggregated data only and degrade to an empty state.

const PRIMARY = 'var(--color-primary, #22c55e)';
const MUTED = '#71717a';

function niceMax(v: number): number {
  if (v <= 4) return 4;
  if (v <= 10) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

const W = 640;
const H = 220;
const PAD = { l: 36, r: 10, t: 12, b: 28 };

export function EmptyChart({ label = 'No data for this period' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center h-40 text-sm text-muted border border-dashed border-white/10 rounded-lg">
      {label}
    </div>
  );
}

/** Cumulative user growth (line/area) with per-month new-user bars. */
export function GrowthChart({
  data,
}: {
  data: Array<{ period: string; newUsers: number; totalUsers: number }>;
}) {
  if (!data.length) return <EmptyChart label="No user growth data yet" />;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const maxY = niceMax(Math.max(...data.map((d) => d.totalUsers)));
  const n = data.length;
  const bw = Math.min(28, (iw / n) * 0.5);
  const x = (i: number) => PAD.l + (iw / n) * (i + 0.5);
  const y = (v: number) => PAD.t + ih - (v / maxY) * ih;
  const pts = data.map((d, i) => `${x(i)},${y(d.totalUsers)}`).join(' ');
  const labelEvery = Math.ceil(n / 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="User growth chart">
      {[0, 0.5, 1].map((f) => {
        const yy = PAD.t + ih - f * ih;
        return (
          <g key={f}>
            <line x1={PAD.l} x2={W - PAD.r} y1={yy} y2={yy} stroke="rgba(255,255,255,0.08)" />
            <text x={PAD.l - 6} y={yy + 4} textAnchor="end" fontSize="10" fill={MUTED}>
              {Math.round(maxY * f)}
            </text>
          </g>
        );
      })}
      <polygon points={`${PAD.l},${y(0)} ${pts} ${x(n - 1)},${y(0)}`} fill="rgba(34,197,94,0.12)" />
      {data.map((d, i) => (
        <rect
          key={`b${d.period}`}
          x={x(i) - bw / 2}
          y={y(d.newUsers)}
          width={bw}
          height={PAD.t + ih - y(d.newUsers)}
          rx="2"
          fill="rgba(34,197,94,0.35)"
        >
          <title>{`${d.period}: +${d.newUsers} new`}</title>
        </rect>
      ))}
      <polyline points={pts} fill="none" stroke={PRIMARY} strokeWidth="2" />
      {data.map((d, i) => (
        <circle key={`p${d.period}`} cx={x(i)} cy={y(d.totalUsers)} r="3" fill={PRIMARY}>
          <title>{`${d.period}: ${d.totalUsers} total (+${d.newUsers})`}</title>
        </circle>
      ))}
      {data.map((d, i) =>
        i % labelEvery === 0 || i === n - 1 ? (
          <text
            key={`l${d.period}`}
            x={x(i)}
            y={H - 8}
            textAnchor="middle"
            fontSize="10"
            fill={MUTED}
          >
            {d.period}
          </text>
        ) : null,
      )}
    </svg>
  );
}

/** Weekly new-accounts vs returning-sign-ins grouped bars. */
export function ActivityChart({
  data,
}: {
  data: Array<{ period: string; newUsers: number; returningUsers: number }>;
}) {
  if (!data.length) return <EmptyChart />;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const maxY = niceMax(Math.max(...data.flatMap((d) => [d.newUsers, d.returningUsers]), 1));
  const n = data.length;
  const groupW = iw / n;
  const barW = Math.min(18, groupW * 0.3);
  const y = (v: number) => PAD.t + ih - (v / maxY) * ih;
  const labelEvery = Math.ceil(n / 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="New vs returning users">
      {[0, 0.5, 1].map((f) => {
        const yy = PAD.t + ih - f * ih;
        return (
          <g key={f}>
            <line x1={PAD.l} x2={W - PAD.r} y1={yy} y2={yy} stroke="rgba(255,255,255,0.08)" />
            <text x={PAD.l - 6} y={yy + 4} textAnchor="end" fontSize="10" fill={MUTED}>
              {Math.round(maxY * f)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const cx = PAD.l + groupW * i + groupW / 2;
        return (
          <g key={d.period}>
            <rect x={cx - barW - 1} y={y(d.newUsers)} width={barW} height={PAD.t + ih - y(d.newUsers)} rx="2" fill={PRIMARY}>
              <title>{`Week of ${d.period}: ${d.newUsers} new`}</title>
            </rect>
            <rect x={cx + 1} y={y(d.returningUsers)} width={barW} height={PAD.t + ih - y(d.returningUsers)} rx="2" fill="#38bdf8">
              <title>{`Week of ${d.period}: ${d.returningUsers} returning`}</title>
            </rect>
            {(i % labelEvery === 0 || i === n - 1) && (
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill={MUTED}>
                {d.period.slice(5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Paid vs free distribution — proportional bar + legend. */
export function DistributionBar({ paid, free }: { paid: number; free: number }) {
  const total = paid + free;
  if (!total) return <EmptyChart label="No users yet" />;
  const paidPct = Math.round((paid / total) * 100);
  const freePct = 100 - paidPct;
  return (
    <div>
      <div className="flex h-8 rounded-lg overflow-hidden ring-1 ring-white/10">
        {paid > 0 && (
          <div className="bg-primary flex items-center justify-center text-black text-xs font-semibold" style={{ width: `${paidPct}%` }}>
            {paidPct >= 12 ? `${paidPct}%` : ''}
          </div>
        )}
        {free > 0 && (
          <div className="bg-white/15 flex items-center justify-center text-xs text-white/80" style={{ width: `${freePct}%` }}>
            {freePct >= 12 ? `${freePct}%` : ''}
          </div>
        )}
      </div>
      <div className="flex gap-6 mt-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-primary" />
          <span className="text-muted">Paid</span>
          <span className="font-semibold">{paid.toLocaleString()}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-white/15" />
          <span className="text-muted">Free</span>
          <span className="font-semibold">{free.toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}
