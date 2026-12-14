/** Namaa — ISA-101 high-performance HMI primitives (grey by default; colour only signals abnormal state). */
import { useState, type ReactNode } from 'react';
import { useNamaa, type Severity } from '../store';

export function useL() {
  const lang = useNamaa((s) => s.lang);
  return (ar: string, en: string) => (lang === 'ar' ? ar : en);
}

export function Panel({ title, right, children, className = '', id }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`border border-line bg-panel ${className}`}>
      {(title || right) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
          <h2 className="text-[13px] font-medium text-ink">{title}</h2>
          <div className="flex items-center gap-2 text-xs">{right}</div>
        </header>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

export type Tone = 'neutral' | 'good' | 'warn' | 'serious' | 'crit' | 'info';
// ISA-101: normal / informational states are neutral grey; only alarm states carry colour.
const toneCls: Record<Tone, string> = {
  neutral: 'border-strong text-ink2', good: 'border-strong text-ink2', info: 'border-strong text-ink2',
  warn: 'border-warn text-warn', serious: 'border-warn text-warn', crit: 'border-crit bg-crit/10 text-crit',
};
const toneMark: Record<Tone, string> = { neutral: '', good: '', info: '', warn: '▲ ', serious: '▲ ', crit: '◆ ' };

export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap border px-1.5 py-0.5 text-[11px] font-medium ${toneCls[tone]}`}>{toneMark[tone]}{children}</span>;
}

export const sevTone = (s: Severity): Tone => (s === 'CRITICAL' ? 'crit' : s === 'HIGH' || s === 'MEDIUM' ? 'warn' : 'neutral');

export function Kpi({ label, value, unit, sub, tone = 'neutral' }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode; tone?: Tone }) {
  const bar = tone === 'warn' || tone === 'serious' ? 'bg-warn' : tone === 'crit' ? 'bg-crit' : 'bg-strong';
  return (
    <div className="relative overflow-hidden border border-line bg-panel px-3 py-2.5">
      <span className={`absolute inset-y-0 start-0 w-[3px] ${bar}`} />
      <div className="text-[11px] text-ink3">{label}</div>
      <div className="mt-0.5"><bdi dir="ltr" className="inline-flex items-baseline gap-1">
        <span className={`text-xl font-medium text-ink ${typeof value === 'number' || (typeof value === 'string' && /^[\d\s.,%+\-—−×/]*$/.test(value)) ? 'num' : ''}`}>{value}</span>
        {unit && <span className="text-[11px] text-ink3">{unit}</span>}
      </bdi></div>
      {sub && <div className="mt-0.5 text-[11px] text-ink3">{sub}</div>}
    </div>
  );
}

export function Btn({ children, onClick, active, disabled, title, kind = 'default', type = 'button' }: { children: ReactNode; onClick?: () => void; active?: boolean; disabled?: boolean; title?: string; kind?: 'default' | 'primary' | 'danger'; type?: 'button' | 'submit' }) {
  const base = 'inline-flex items-center justify-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 min-h-[32px]';
  const k = kind === 'primary' ? 'border-accent bg-accent text-white hover:bg-[#0f62fe]' : kind === 'danger' ? 'border-crit text-crit hover:bg-crit/10' : active ? 'border-ink2 bg-[#393939] text-ink' : 'border-line bg-panel2 text-ink2 hover:bg-[#333] hover:text-ink';
  return <button type={type} title={title} disabled={disabled} onClick={onClick} className={`${base} ${k}`}>{children}</button>;
}

export function Slider({ label, value, min, max, step, unit, onChange, disabled }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <label className="block">
      <div className="flex justify-between text-[11px] text-ink3"><span>{label}</span><span className="font-mono text-ink2">{value.toFixed(step < 1 ? (step < 0.1 ? 2 : 1) : 0)} {unit}</span></div>
      <input type="range" className="namaa-range mt-1 w-full" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function Table({ cols, rows, dense, maxH }: { cols: { key: string; label: ReactNode; num?: boolean; render?: (r: Record<string, unknown>) => ReactNode }[]; rows: Record<string, unknown>[]; dense?: boolean; maxH?: number }) {
  return (
    <div className="overflow-auto border border-line" style={maxH ? { maxHeight: maxH } : undefined}>
      <table className="w-full border-collapse text-[12px]">
        <thead className="sticky top-0 z-10 bg-[#393939]">
          <tr>{cols.map((c) => <th key={c.key} className={`whitespace-nowrap border-b border-line px-2 py-1.5 text-start font-medium text-ink2 ${c.num ? 'text-end' : ''}`}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line hover:bg-[#333]">
              {cols.map((c) => <td key={c.key} dir={c.num ? 'ltr' : undefined} className={`px-2 ${dense ? 'py-0.5' : 'py-1'} ${c.num ? 'whitespace-nowrap text-end font-mono tabular-nums' : 'min-w-[90px]'} text-ink2`}>{c.render ? c.render(r) : String(r[c.key] ?? '—')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ------------------------------------------------------------------ charts (single y-axis, hover tooltip, legend for ≥2 series)
export interface Series { name: string; color: string; values: number[] }
export function LineChart({ series, labels, height = 180, yLabel, thresholds = [], yMin, yMax, fmt = (v: number) => v.toFixed(2) }: {
  series: Series[]; labels: string[]; height?: number; yLabel?: string; thresholds?: { value: number; label: string }[]; yMin?: number; yMax?: number; fmt?: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, padL = 44, padR = 10, padT = 10, padB = 22;
  const n = Math.max(...series.map((s) => s.values.length), 1);
  const all = series.flatMap((s) => s.values).concat(thresholds.map((t) => t.value)).filter(Number.isFinite);
  let lo = yMin ?? Math.min(...all), hi = yMax ?? Math.max(...all);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 1; }
  if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.08; if (yMin == null) lo -= pad; if (yMax == null) hi += pad;
  const x = (i: number) => padL + (i * (W - padL - padR)) / Math.max(n - 1, 1);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + f * (hi - lo));
  return (
    <div className="relative" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={yLabel}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => { const r = (e.currentTarget as SVGElement).getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; setHover(Math.round(((px - padL) / (W - padL - padR)) * (n - 1))); }}>
        {ticks.map((t, i) => (
          <g key={i}><line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize={10} fill="var(--ink-3)">{fmt(t)}</text></g>
        ))}
        {thresholds.map((t, i) => (
          <g key={`t${i}`}><line x1={padL} x2={W - padR} y1={y(t.value)} y2={y(t.value)} stroke="var(--ink-3)" strokeDasharray="4 3" strokeWidth={1} />
            <text x={W - padR - 2} y={y(t.value) - 3} textAnchor="end" fontSize={10} fill="var(--ink-2)">{t.label}</text></g>
        ))}
        {series.map((s) => (
          <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
            points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        ))}
        {labels.length > 1 && [0, Math.floor((labels.length - 1) / 2), labels.length - 1].map((i) => (
          <text key={i} x={x(i)} y={H - 6} fontSize={10} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} fill="var(--ink-3)">{labels[i]}</text>
        ))}
        {hover != null && hover >= 0 && hover < n && (
          <g><line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="var(--ink-3)" strokeWidth={1} />
            {series.map((s) => Number.isFinite(s.values[hover]) && <circle key={s.name} cx={x(hover)} cy={y(s.values[hover])} r={4} fill={s.color} stroke="var(--panel)" strokeWidth={2} />)}</g>
        )}
      </svg>
      {hover != null && hover >= 0 && hover < n && (
        <div className="pointer-events-none absolute top-1 border border-strong bg-[#393939] px-2 py-1 text-[11px] text-ink" style={{ left: `${Math.min(70, (x(hover) / W) * 100)}%` }}>
          <div className="text-ink3">{labels[hover]}</div>
          {series.map((s) => <div key={s.name} className="flex items-center gap-1.5"><span className="inline-block h-2 w-2" style={{ background: s.color }} />{s.name}: <span className="font-mono">{fmt(s.values[hover])}</span></div>)}
        </div>
      )}
      {series.length > 1 && (
        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-ink2">{series.map((s) => <span key={s.name} className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4" style={{ background: s.color }} />{s.name}</span>)}</div>
      )}
    </div>
  );
}

export function BarList({ items, color = 'var(--s1)', fmt = (v: number) => v.toFixed(3) }: { items: { label: string; value: number }[]; color?: string; fmt?: (v: number) => string }) {
  const max = Math.max(...items.map((i) => i.value), 1e-9);
  return (
    <div className="space-y-1">
      {items.map((it) => (
        <div key={it.label} className="grid grid-cols-[140px_1fr_64px] items-center gap-2 text-[11px]" title={`${it.label}: ${fmt(it.value)}`}>
          <span className="truncate font-mono text-ink2" dir="ltr">{it.label}</span>
          <div className="h-2.5 bg-panel2"><div className="h-2.5" style={{ width: `${Math.max(1, (it.value / max) * 100)}%`, background: color }} /></div>
          <span className="text-end font-mono text-ink3">{fmt(it.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Scatter({ points, size = 220, label, xLabel = 'actual (mm/day)', yLabel = 'predicted' }: { points: [number, number][]; size?: number; label: string; xLabel?: string; yLabel?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...points.flat(), 1);
  const p = 30, s = (v: number) => p + (v / max) * (size - 2 * p);
  return (
    <div className="relative" dir="ltr">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[320px]" role="img" aria-label={label}>
        <rect x={p} y={p} width={size - 2 * p} height={size - 2 * p} fill="none" stroke="var(--grid)" />
        <line x1={s(0)} y1={size - s(0)} x2={s(max)} y2={size - s(max)} stroke="var(--ink-3)" strokeDasharray="4 3" />
        {points.map(([a, b], i) => <circle key={i} cx={s(a)} cy={size - s(b)} r={hover === i ? 5 : 3} fill="var(--s1)" fillOpacity={0.55} stroke="var(--panel)" strokeWidth={1}
          onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />)}
        <text x={size / 2} y={size - 6} fontSize={10} textAnchor="middle" fill="var(--ink-3)">{xLabel}</text>
        <text x={10} y={size / 2} fontSize={10} textAnchor="middle" fill="var(--ink-3)" transform={`rotate(-90 10 ${size / 2})`}>{yLabel}</text>
      </svg>
      {hover != null && <div className="absolute start-2 top-2 border border-strong bg-[#393939] px-2 py-1 font-mono text-[11px] text-ink">actual {points[hover][0].toFixed(2)} · pred {points[hover][1].toFixed(2)}</div>}
    </div>
  );
}
