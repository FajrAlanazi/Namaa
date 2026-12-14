/** Namaa — smart precision irrigation & priority plot matrix (AI Engine 2). */
import { useMemo } from 'react';
import { useNamaa, fmt } from '../store';
import { Panel, Pill, Kpi, LineChart, Table, useL } from '../components/ui';
import { S } from '../engine/physics';
import { query } from '../db/database';
import { stageLabel, valveState, U } from '../i18n';

export default function Irrigation() {
  const L = useL();
  const { plots, snap, valves, tanks, lang } = useNamaa();
  const u = U(lang);
  const log = useMemo(() => query('SELECT date, plot_id, volume_m3, gross_mm, et0_mm FROM irrigation_log ORDER BY date, plot_id'), []);
  const days = [...new Set(log.map((r) => String(r.date)))];
  const vol = (pid: number) => days.map((d) => Number(log.find((r) => r.date === d && r.plot_id === pid)?.volume_m3 ?? 0));
  const et0 = days.map((d) => Number(log.find((r) => r.date === d)?.et0_mm ?? 0));
  const ivs = [valves.IV1, valves.IV2, valves.IV3];
  const totalDemand = plots.reduce((a, p) => a + p.demand_m3, 0);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi label={L('التبخر-نتح المرجعي ET₀ (FAO-56 PM)', 'Reference ET₀ (FAO-56 PM)')} value={fmt(plots[0]?.et0, 2)} unit={u.mmd} tone={plots[0]?.et0 > 10 ? 'warn' : 'neutral'} />
        <Kpi label={L('المناخ اليومي', 'Daily climate')} value={snap ? `${fmt(snap.climate.tmax, 1)}/${fmt(snap.climate.tmin, 1)}` : '—'} unit="°C" sub={snap ? `RH ${fmt(snap.climate.rh, 0)}% · u₂ ${fmt(snap.climate.u2, 1)} m/s · Rs ${fmt(snap.climate.rs, 1)} MJ` : ''} />
        <Kpi label={L('إجمالي الطلب اليومي', 'Total daily demand')} value={fmt(totalDemand, 2)} unit={u.m3} sub={`${fmt(totalDemand * 1000, 0)} ${u.L}`} />
        <Kpi label={L('المتاح في TK-301', 'Available in TK-301')} value={fmt(tanks.tk301, 1)} unit={u.m3} tone={tanks.tk301 < totalDemand ? 'warn' : 'neutral'} sub={L('يُحجز 10% احتياطي', '10 % kept in reserve')} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {plots.length === 0 && <Panel className="lg:col-span-3"><p className="text-xs text-ink3">{L('ابدئي ضخ البيانات لحساب الري.', 'Start the data stream to compute irrigation.')}</p></Panel>}
        {plots.map((p, i) => {
          const c = S.crops[String(p.cropId)];
          const plot = S.plots[i];
          const pulses = Math.max(1, Math.ceil(p.durationMin / 60));
          return (
            <Panel key={p.id} title={`${L('القطعة', 'Plot')} ${p.id} — ${L(c.name_ar, c.name_en)}`}
              right={<>{p.id === 1 && <Pill>{L('أولوية ١ — مصدر البذور', 'Priority 1 — seed source')}</Pill>}<Pill>IV-{p.id} {valveState(lang, ivs[i])}</Pill></>}>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
                <span className="text-ink3">{L('رطوبة التربة θ', 'Soil moisture θ')}</span><span dir="ltr" className="text-end font-mono text-ink">{fmt(p.sm, 1)} %</span>
                <span className="text-ink3">NDVI (AS7265x 680/860)</span><span dir="ltr" className="text-end font-mono text-ink">{fmt(p.ndvi, 3)}</span>
                <span className="text-ink3">{L('مرحلة النمو / يوم', 'Stage / day')}</span><span dir="ltr" className="text-end font-mono text-ink">{stageLabel(lang, p.stage)} · {p.das}</span>
                <span className="text-ink3">Kc</span><span dir="ltr" className="text-end font-mono text-ink">{fmt(p.kc, 3)}</span>
                <span className="text-ink3">ETc = Kc·ET₀</span><span dir="ltr" className="text-end font-mono text-ink">{fmt(p.etc, 2)} {u.mm}</span>
                <span className="text-ink3">{L('النضوب Dr / TAW', 'Depletion Dr / TAW')}</span><span dir="ltr" className="text-end font-mono text-ink">{fmt(p.dr, 1)} / {fmt(p.taw, 1)} {u.mm}</span>
                <span className="text-ink3">{L('مؤشر الإجهاد الطيفي', 'Spectral stress')}</span><span dir="ltr" className="text-end font-mono text-ink">{fmt(p.stress * 100, 0)} %</span>
                <span className="text-ink3">{L('العمق الإجمالي — AI', 'Gross depth — AI')}</span><span dir="ltr" className="text-end font-mono text-ink">{fmt(p.grossAI, 2)} {u.mm}</span>
                <span className="text-ink3">{L('العمق — فيزياء FAO-56', 'Depth — FAO-56 physics')}</span><span dir="ltr" className="text-end font-mono text-ink3">{fmt(p.grossPhysics, 2)} {u.mm}</span>
              </div>
              <div className="mt-2 border border-line bg-panel2 p-2">
                <div className="text-[11px] text-ink3">{L('الحصة اليومية الدقيقة', 'Exact daily quota')} ({plot.area_m2} m²)</div>
                <div className="font-mono text-lg text-ink">{fmt(p.demand_m3, 3)} {u.m3} <span className="text-sm text-ink3">= {fmt(p.demand_m3 * 1000, 0)} {u.L}</span></div>
                <div className="text-[11px] text-ink3">{L('الجدول', 'Schedule')}: {S.drip.start_time} · {fmt(p.durationMin, 0)} {L('دقيقة', 'min')} · {pulses} {L('نبضة', 'pulse(s)')} @ {S.drip.application_rate_mm_h} mm/h</div>
                <div className="text-[11px] text-ink3">{L('المخصَّص اليوم', 'Allocated today')}: <span className="font-mono text-ink">{fmt(p.allocated_m3, 2)} {u.m3}</span></div>
              </div>
            </Panel>
          );
        })}
      </div>

      <Panel title={L('سجل التوزيع اليومي من namaa.db (irrigation_log)', 'Daily allocation history from namaa.db (irrigation_log)')}>
        <LineChart labels={days.map((d) => d.slice(5))} series={[
          { name: L('القطعة 1 الكتان', 'Plot 1 flax'), color: 'var(--s1)', values: vol(1) },
          { name: L('القطعة 2 قمح', 'Plot 2 wheat'), color: 'var(--s2)', values: vol(2) },
          { name: L('القطعة 3 نخيل', 'Plot 3 date palm'), color: 'var(--s3)', values: vol(3) },
        ]} fmt={(v) => `${v.toFixed(1)}`} height={200} />
        <p className="mt-1 text-[11px] text-ink3">m³/{L('يوم', 'day')} — {L('مناخ عرعر الحقيقي (Open-Meteo) خلال فترة التدفق.', 'Real Arar climate (Open-Meteo) over the stream period.')}</p>
      </Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="ET₀ (mm/day)"><LineChart labels={days.map((d) => d.slice(5))} series={[{ name: 'ET₀', color: 'var(--s1)', values: et0 }]} thresholds={[{ value: 10, label: L('موجة حر', 'heatwave') }]} /></Panel>
        <Panel title={L('منطق الأولوية والمعادلات', 'Priority logic & equations')}>
          <ol className="list-decimal space-y-1 ps-5 text-[12px] text-ink2">
            <li>ET₀ = [0.408Δ(Rn−G) + γ·900/(T+273)·u₂(es−ea)] / [Δ + γ(1+0.34u₂)] — FAO-56 Eq. 6</li>
            <li>ETc = Kc·ET₀ ؛ Kc {L('من جداول FAO-56 مع تصحيح المناخ (Eq. 62)', 'from FAO-56 tables with climate correction (Eq. 62)')}</li>
            <li>TAW = 1000(θFC−θWP)·Zr ؛ Dr = 1000(θFC−θ)·Zr ؛ RAW = p·TAW</li>
            <li>{L('الإجهاد', 'Stress')} = (NDVIexp − NDVI)/NDVIexp ؛ NDVIexp {L('من Kc للمرحلة', 'from stage Kc')} ؛ MAD = 0.5·RAW·(1−stress)</li>
            <li>In = ETc − 0.75·P + 0.25·max(0, Dr − MAD) ؛ Gross = In / 0.90 ({L('تنقيط', 'drip')}) ≤ {S.drip.max_gross_mm_day}{' '}{u.mm}</li>
            <li>{L('المحرّك 2 (MLP) يتنبأ بالعمق الإجمالي؛ الحجم = العمق × المساحة', 'Engine 2 (MLP) predicts gross depth; volume = depth × area')}</li>
            <li>{L('التوزيع: القطعة 1 أولاً بالكامل، ثم 2 و3 بوزن الطلب × (1 + Dr/TAW)', 'Allocation: Plot 1 first in full, then 2 & 3 weighted by demand × (1 + Dr/TAW)')}</li>
          </ol>
          <div className="mt-2"><Table dense cols={[{ key: 'k', label: '' }, { key: 'v', label: L('القيمة', 'Value') }]} rows={[
            { k: 'θFC / θWP', v: `${S.soil.theta_fc} / ${S.soil.theta_wp} (${S.soil.texture})` },
            { k: L('كفاءة التنقيط', 'Drip efficiency'), v: S.drip.efficiency },
            { k: 'Zr (m) flax / wheat / palm', v: [0, 1, 2].map((i) => S.crops[String(i)].zr_m).join(' / ') },
          ]} /></div>
        </Panel>
      </div>
    </div>
  );
}
