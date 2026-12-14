/** Namaa — high-fidelity automation simulator (محاكاة واقعية تفاعلية للأتمتة). */
import { useNamaa, fmt, type Valves } from '../store';
import { Panel, Btn, Slider, Pill, LineChart, useL } from '../components/ui';
import { S, turbidityRemoval, waterRecovery, type FlocKey } from '../engine/physics';
import { can } from '../security/auth';
import PIDOnly from './PIDOnly';

const PRESETS = [
  { key: 'surge', ar: 'اندفاع تدفق المخلفات الخام', en: 'Raw tailings flow surge', dist: { surge: 2.2 } },
  { key: 'salinity', ar: 'ارتفاع الملوحة / الصوديوم', en: 'High salinity / sodium spike', dist: { salinity: 700 } },
  { key: 'heat', ar: 'موجة حر شديدة (ارتفاع ET₀)', en: 'Extreme heatwave (ET₀ spike)', dist: { heat: 8 } },
  { key: 'flax', ar: 'إجهاد مائي في قطعة الكتان', en: 'Flaxseed plot water stress', dist: { flaxStress: 6 } },
  { key: 'ph', ar: 'انحراف حمضي pH', en: 'Acid pH excursion', dist: { ph: -2 } },
] as const;

export default function Simulator() {
  const L = useL();
  const st = useNamaa();
  const { dist, control, manualValves, flocOverride, doseMode, fixedDose, snap, session } = st;
  const mayOverride = can(session, 'manual_override');
  const maySim = can(session, 'simulate');
  const setDist = (p: Partial<typeof dist>) => { st.set({ dist: { ...dist, ...p } }); st.audit('SIM_DISTURBANCE', JSON.stringify(p)); };
  const floc: FlocKey = flocOverride === 'AUTO' ? snap?.floc ?? 'F1' : flocOverride;
  const f = S.flocculants[floc];
  const doses = Array.from({ length: 41 }, (_, i) => (f.dose_max * 1.3 * i) / 40);
  const feed = snap?.feedTurb ?? 420;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title={L('وضع التحكم', 'Control mode')}>
          <div className="flex gap-2">
            <Btn active={control === 'AUTO'} onClick={() => { st.set({ control: 'AUTO' }); st.audit('MODE', 'AUTO closed-loop'); }}>{L('حلقة مغلقة آلية', 'Auto closed-loop')}</Btn>
            <Btn active={control === 'MANUAL'} disabled={!mayOverride} onClick={() => { st.set({ control: 'MANUAL', manualValves: { ...st.valves } }); st.audit('MODE', 'MANUAL operator override'); }}>{L('تجاوز يدوي', 'Manual override')}</Btn>
          </div>
          {control === 'MANUAL' && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(Object.keys(manualValves) as (keyof Valves)[]).map((k) => (
                <label key={k} className="flex items-center justify-between border border-line bg-panel2 px-2 py-1.5 text-xs">
                  <span className="font-mono text-ink2">{k.replace('V', 'V-').replace('IV', 'IV-')}</span>
                  <input type="checkbox" checked={manualValves[k]} onChange={(e) => { st.set({ manualValves: { ...manualValves, [k]: e.target.checked } }); st.audit('MANUAL_VALVE', `${k}=${e.target.checked ? 'OPEN' : 'CLOSED'}`); }} />
                </label>
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] text-ink3">{L('كل تجاوز يدوي يُسجَّل في سجل التدقيق المتسلسل بالتجزئة SHA-256.', 'Every manual override is written to the SHA-256 hash-chained audit trail.')}</p>
          {!mayOverride && <Pill tone="warn">{L('التجاوز اليدوي للمهندس/المدير', 'Override: Engineer/Admin only')}</Pill>}
        </Panel>

        <Panel title={L('المخثّر والجرعة', 'Flocculant & dosing')}>
          <div className="flex flex-wrap gap-2">
            {(['AUTO', 'F1', 'F2', 'MF5250'] as const).map((k) => <Btn key={k} active={flocOverride === k} disabled={!maySim} onClick={() => { st.set({ flocOverride: k }); st.audit('FLOCCULANT', k); }}>{k === 'AUTO' ? L('حسب الجدول', 'Scheduled') : k}</Btn>)}
          </div>
          <div className="mt-3 flex gap-2">
            <Btn active={doseMode === 'AI'} onClick={() => st.set({ doseMode: 'AI' })}>{L('جرعة محسوبة بالذكاء', 'AI-optimised dose')}</Btn>
            <Btn active={doseMode === 'FIXED'} disabled={!maySim} onClick={() => st.set({ doseMode: 'FIXED' })}>{L('جرعة ثابتة', 'Fixed dose')}</Btn>
          </div>
          {doseMode === 'FIXED' && <div className="mt-2"><Slider label={L('الجرعة', 'Dose')} unit="g/tds" min={0} max={1200} step={10} value={fixedDose} onChange={(v) => st.set({ fixedDose: v })} /></div>}
          {snap && <div className="mt-2 text-[12px] text-ink2">{L('التوصية', 'Recommendation')}: <span className="font-mono text-ink">{fmt(snap.doseRecommended, 0)} g/tds</span> · {L('العكارة المتوقعة', 'expected NTU')} <span className="font-mono text-ink">{fmt(snap.water.turb, 2)}</span> · {snap.doseFeasible ? <Pill>{L('ممكن', 'feasible')}</Pill> : <Pill tone="warn">{L('خارج المدى', 'out of range')}</Pill>}</div>}
          <p className="mt-2 text-[11px] text-ink3">{L('المحسِّن يختار أقل جرعة ضمن المدى المخبري تحقق عكارة ≤ 3.5 NTU (70% من حد 5) مع أعلى استرجاع.', 'The optimiser picks the lowest lab-range dose giving ≤ 3.5 NTU (70 % of the 5 NTU limit) with the best recovery.')}</p>
        </Panel>

        <Panel title={L('سيناريوهات جاهزة', 'Scenario presets')}>
          <div className="grid gap-2">
            {PRESETS.map((p) => <Btn key={p.key} disabled={!maySim} onClick={() => { setDist({ surge: 1, salinity: 0, heat: 0, flaxStress: 0, ph: 0, ...p.dist }); if (!st.playing) st.set({ playing: true }); }}>{L(p.ar, p.en)}</Btn>)}
            <Btn disabled={!maySim} onClick={() => { st.set({ flocOverride: 'MF5250', playing: true }); st.audit('SCENARIO', 'MF5250 comparison'); }}>{L('مقارنة حيّة: MF5250 مقابل F1/F2', 'Live comparison: MF5250 vs F1/F2')}</Btn>
            <Btn kind="danger" onClick={() => { st.set({ dist: { surge: 1, salinity: 0, heat: 0, flaxStress: 0, ph: 0 }, flocOverride: 'AUTO', doseMode: 'AI' }); st.audit('SCENARIO', 'reset'); }}>{L('إعادة ضبط الاضطرابات', 'Reset disturbances')}</Btn>
          </div>
        </Panel>
      </div>

      <Panel title={L('أشرطة الاضطرابات التشغيلية', 'Operational disturbance sliders')}>
        <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
          <Slider disabled={!maySim} label={L('مضاعف التدفق', 'Flow surge ×')} min={0.5} max={3} step={0.1} value={dist.surge} onChange={(v) => setDist({ surge: v })} />
          <Slider disabled={!maySim} label={L('إضافة صوديوم', 'Sodium spike')} unit="mg/L" min={0} max={1500} step={10} value={dist.salinity} onChange={(v) => setDist({ salinity: v })} />
          <Slider disabled={!maySim} label={L('ارتفاع الحرارة', 'Heatwave ΔT')} unit="°C" min={0} max={10} step={0.5} value={dist.heat} onChange={(v) => setDist({ heat: v })} />
          <Slider disabled={!maySim} label={L('نقص رطوبة قطعة الكتان', 'Flax plot θ drop')} unit="%" min={0} max={10} step={0.5} value={dist.flaxStress} onChange={(v) => setDist({ flaxStress: v })} />
          <Slider disabled={!maySim} label={L('انحراف pH', 'pH shift')} min={-3} max={3} step={0.1} value={dist.ph} onChange={(v) => setDist({ ph: v })} />
        </div>
      </Panel>

      <PIDOnly />

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={`${floc} — ${L('إزالة العكارة مقابل الجرعة', 'turbidity removal vs dose')}`}>
          <LineChart labels={doses.map((d) => d.toFixed(0))} series={[{ name: L('العكارة الناتجة', 'Clarified NTU'), color: 'var(--s1)', values: doses.map((d) => feed * (1 - turbidityRemoval(floc, d))) }]}
            thresholds={[{ value: 5, label: 'MEWA 5 NTU' }]} yMin={0} yMax={Math.min(60, feed * 0.3)} fmt={(v) => v.toFixed(1)} />
          <p className="text-[11px] text-ink3">{L('عكارة التغذية الحالية', 'Current feed turbidity')}: {fmt(feed, 0)} NTU · {L('المدى المخبري', 'lab range')} {f.dose_min}–{f.dose_max} g/tds</p>
        </Panel>
        <Panel title={`${floc} — ${L('استرجاع الماء مقابل الجرعة', 'water recovery vs dose')}`}>
          <LineChart labels={doses.map((d) => d.toFixed(0))} series={[{ name: L('الاسترجاع %', 'Recovery %'), color: 'var(--s1)', values: doses.map((d) => waterRecovery(floc, d) * 100) }]} fmt={(v) => v.toFixed(1)} />
          <p className="text-[11px] text-ink3">{L('منحنى معاير على نقاط المختبر (افتراض نمذجة)', 'Curve calibrated to the lab end-points (modelling assumption)')}: {f.recovery_min}–{f.recovery_max}%</p>
        </Panel>
      </div>
    </div>
  );
}
