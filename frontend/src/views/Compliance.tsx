/** Namaa — AI water-quality & regulatory compliance gate (MEWA ∩ FAO-29) + bioflocculant vs chemical comparison. */
import { useNamaa, fmt } from '../store';
import { Panel, Pill, Table, LineChart, useL, type Tone } from '../components/ui';
import { S, complianceDetail, flocculantDelta, ecFromCations, sar, gateLabel, waterRecovery, type FlocKey } from '../engine/physics';
import { PLANT } from '../engine/controller';
import { classLabel, statusLabel } from '../i18n';

const tone = (s: string): Tone => (s === 'OK' ? 'neutral' : s === 'ADVISORY' ? 'warn' : 'crit');

export default function Compliance() {
  const L = useL();
  const { snap, history, lang } = useNamaa();
  const PN: Record<string, string> = { pH: L('الأس الهيدروجيني', 'pH'), Turbidity: L('العكارة', 'Turbidity'), TDS: L('الأملاح الذائبة الكلية', 'TDS'), EC: L('الموصلية الكهربائية', 'EC'), SAR: L('نسبة امتزاز الصوديوم', 'SAR'), Infiltration: L('خطر التسرّب', 'Infiltration'), Na: L('الصوديوم', 'Na'), Ca: L('الكالسيوم', 'Ca'), Mg: L('المغنيسيوم', 'Mg') };
  const detail = snap ? complianceDetail(snap.water) : [];
  const labels = history.map((h) => h.ts.slice(5));
  const flocs: FlocKey[] = ['F1', 'F2', 'MF5250'];
  // Counterfactual: the same source water treated by each flocculant at its lab dose.
  const cf = snap ? flocs.map((fk) => {
    const dNow = flocculantDelta(snap.floc), dNew = flocculantDelta(fk);
    const w = snap.water;
    const na = Math.max(0, w.na - dNow.na + dNew.na), ca = Math.max(0.5, w.ca - dNow.ca + dNew.ca), mg = Math.max(0, w.mg - dNow.mg + dNew.mg);
    const ec = Math.max(0.01, w.ec + ecFromCations(na, ca, mg, w.k) - ecFromCations(w.na, w.ca, w.mg, w.k));
    const f = S.flocculants[fk];
    const cls = gateLabel({ na, ca, mg, ec, tds: 640 * ec, ph: w.ph - dNow.ph + dNew.ph, turb: w.turb });
    const solidsPerM3 = PLANT.solidsGL / 1000 / waterRecovery(fk, f.dose_opt); // t solids per m³ recovered water
    return { fk, name: L(f.name_ar, f.name_en), dose: f.dose_opt, rec: waterRecovery(fk, f.dose_opt) * 100, na, ec, sar: sar(na, ca, mg), cls, bio: f.biodegradable_pct, kgPer1000: f.dose_opt * solidsPerM3, tox: f.toxicity };
  }) : [];
  return (
    <div className="space-y-3">
      <Panel title={L('بوابة المطابقة الحية — MEWA ∩ FAO-29 (الأشد تقييداً)', 'Live compliance gate — MEWA ∩ FAO-29 (strictest)')}
        right={snap && <Pill tone={snap.final === 2 ? 'warn' : 'neutral'}>{classLabel(lang, snap.final)}</Pill>}>
        {snap ? (
          <Table cols={[
            { key: 'key', label: L('المعامل', 'Parameter'), render: (r) => PN[String(r.key)] ?? String(r.key) },
            { key: 'value', label: L('القيمة', 'Value'), num: true, render: (r) => `${fmt(r.value as number, r.key === 'pH' || r.key === 'SAR' ? 2 : 2)} ${r.unit}` },
            { key: 'limit', label: L('حد نماء', 'Namaa limit') },
            { key: 'source', label: L('المرجع', 'Source') },
            { key: 'status', label: L('الحالة', 'Status'), render: (r) => <Pill tone={tone(String(r.status))}>{statusLabel(lang, String(r.status))}</Pill> },
          ]} rows={detail as unknown as Record<string, unknown>[]} />
        ) : <p className="text-xs text-ink3">{L('ابدئي ضخ البيانات لعرض المطابقة الحية.', 'Start the data stream to see live compliance.')}</p>}
        <p className="mt-2 text-[11px] text-ink3">{L('ملاحظة: معايير MEWA لإعادة الاستخدام لا تحدد SAR أو الصوديوم أو EC؛ هذه الحدود من FAO-29. «ADVISORY» = قيد طفيف-متوسط في FAO-29 (يُسمح مع إدارة).',
          'Note: MEWA reuse standards set no SAR, Na or EC limit; those come from FAO-29. "ADVISORY" = FAO-29 slight-to-moderate restriction (usable with management).')}</p>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title={`Na⁺ (mg/L)`}><LineChart labels={labels} series={[{ name: 'Na', color: 'var(--s1)', values: history.map((h) => h.na) }]} thresholds={[{ value: 69, label: 'FAO 3 meq/L' }]} fmt={(v) => v.toFixed(0)} /></Panel>
        <Panel title="EC (dS/m)"><LineChart labels={labels} series={[{ name: 'EC', color: 'var(--s1)', values: history.map((h) => h.ec) }]} thresholds={[{ value: 3, label: 'FAO-29 3.0' }]} /></Panel>
        <Panel title={L('العكارة (NTU)', 'Turbidity (NTU)')}><LineChart labels={labels} series={[{ name: 'NTU', color: 'var(--s1)', values: history.map((h) => h.turb) }]} thresholds={[{ value: 5, label: 'MEWA 5' }]} /></Panel>
      </div>

      <Panel title={L('المخثّر الحيوي F1/F2 مقابل الكيميائي MF5250 — نفس ماء المصدر الحالي', 'Bioflocculant F1/F2 vs chemical MF5250 — same current source water')}>
        {snap ? (
          <>
            <Table cols={[
              { key: 'name', label: L('المادة', 'Material') },
              { key: 'dose', label: 'g/tds', num: true, render: (r) => fmt(r.dose as number, 0) },
              { key: 'rec', label: L('استرجاع %', 'Recovery %'), num: true, render: (r) => fmt(r.rec as number, 1) },
              { key: 'na', label: 'Na mg/L', num: true, render: (r) => fmt(r.na as number, 1) },
              { key: 'ec', label: 'EC dS/m', num: true, render: (r) => fmt(r.ec as number, 2) },
              { key: 'sar', label: 'SAR', num: true, render: (r) => fmt(r.sar as number, 2) },
              { key: 'kgPer1000', label: L('كغ / 1000 م³', 'kg / 1000 m³'), num: true, render: (r) => fmt(r.kgPer1000 as number, 0) },
              { key: 'bio', label: L('تحلل حيوي', 'Biodegradable'), num: true, render: (r) => `${r.bio}%` },
              { key: 'cls', label: L('قرار البوابة', 'Gate'), render: (r) => <Pill tone={r.cls === 2 ? 'warn' : 'neutral'}>{classLabel(lang, r.cls as number)}</Pill> },
            ]} rows={cf as unknown as Record<string, unknown>[]} />
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {cf.map((c) => (
                <div key={c.fk} className="border border-line bg-panel2 p-2">
                  <div className="text-[11px] text-ink3">{c.fk} — Na⁺</div>
                  <div className="mt-1 h-3 bg-panel"><div className="h-3 " style={{ width: `${Math.min(100, (c.na / Math.max(...cf.map((q) => q.na))) * 100)}%`, background: c.fk === 'MF5250' ? 'var(--warn)' : 'var(--ink-2)' }} /></div>
                  <div className="mt-1 font-mono text-sm text-ink">{c.na.toFixed(1)} mg/L</div>
                  <div className="text-[11px] text-ink3">{c.tox}</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-ink3">{L('الكتلة: جرعة × مواد صلبة (200 غ/لتر افتراض) ÷ الاسترجاع. لا تُعرض أسعار — التكلفة تُحدَّد بعد التجربة شبه الصناعية كما في المخرج الأول.',
              'Mass = dose × solids (200 g/L assumption) ÷ recovery. No prices are shown — cost will be set after the semi-industrial trial, as stated in Deliverable 1.')}</p>
          </>
        ) : <p className="text-xs text-ink3">—</p>}
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={L('جداول المعايير التنظيمية', 'Regulatory reference tables')}>
          <Table dense cols={[{ key: 'p', label: L('المعامل', 'Parameter') }, { key: 'a', label: 'MEWA 2025' }, { key: 'b', label: L('اللائحة التنفيذية MWE', 'MWE Exec. Reg.') }]}
            rows={Object.keys(S.mewa.MEWA_2025).map((p) => ({ p, a: S.mewa.MEWA_2025[p], b: S.mewa.MWE_EXEC[p] ?? '—' }))} />
          <div className="mt-2" />
          <Table dense cols={[{ key: 'p', label: 'FAO-29' }, { key: 'u', label: L('الوحدة', 'Unit') }, { key: 'n', label: L('لا قيد', 'None') }, { key: 's', label: L('طفيف-متوسط', 'Slight–moderate') }, { key: 'v', label: L('شديد', 'Severe') }]}
            rows={Object.entries(S.fao29_table1).map(([p, v]) => ({ p, u: v.unit, n: v.none, s: v.slight, v: v.severe }))} />
        </Panel>
        <Panel title={L('خطر التسرّب: SAR × ECw (FAO-29)', 'Infiltration hazard: SAR × ECw (FAO-29)')}>
          <Table dense cols={[{ key: 'r', label: 'SAR' }, { key: 'n', label: L('لا قيد: EC >', 'None: EC >') }, { key: 's', label: L('شديد: EC <', 'Severe: EC <') }]}
            rows={S.fao29_infiltration.map(([lo, hi, n, s]) => ({ r: `${lo} – ${hi}`, n, s }))} />
          <div className="mt-3 space-y-1 text-[11px] text-ink3">
            <p>{L('بوابة الري (الفئة 0)', 'Irrigation gate (class 0)')}: pH {S.irrigation.ph_min.value}–{S.irrigation.ph_max.value} · NTU ≤ {S.irrigation.turbidity_max.value} · TDS ≤ {S.irrigation.tds_max.value} · EC ≤ {S.irrigation.ec_max.value} · SAR ≤ {S.irrigation.sar_max.value} · {L('بلا خطر تسرّب شديد', 'no severe infiltration hazard')}</p>
            <p>{L('بوابة إعادة الاستخدام التعديني (الفئة 1، افتراض هندسي)', 'Mining-reuse gate (class 1, engineering assumption)')}: pH {S.process.ph_min.value}–{S.process.ph_max.value} · NTU ≤ {S.process.turbidity_max.value} · TDS ≤ {S.process.tds_max.value}</p>
            <p>{L('غير ذلك ← إعادة تدوير (الفئة 2)', 'Otherwise → recirculate (class 2)')}</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
