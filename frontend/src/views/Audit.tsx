/** Namaa — AI Training & 80/20 Validation Audit Panel (verified metrics from ml_pipeline/train_models.py). */
import M from '../generated/metrics.json';
import { Panel, Kpi, Table, BarList, Scatter, LineChart, Pill, useL } from '../components/ui';
import { classLabel } from '../i18n';
import { useNamaa } from '../store';

type Any = Record<string, unknown>;
const m = M as unknown as { engine1: Any; engine2: Any; et0_validation: Any; generated_utc: string; split: string };
const pct = (v: unknown, d = 2) => `${((v as number) * 100).toFixed(d)}%`;

function Confusion({ cm }: { cm: number[][] }) {
  const L = useL();
  const lang = useNamaa((s) => s.lang);
  const max = Math.max(...cm.flat());
  return (
    <div dir="ltr" className="inline-grid gap-1" style={{ gridTemplateColumns: `110px repeat(3, minmax(70px,1fr))` }}>
      <div />{[0, 1, 2].map((c) => <div key={c} className="text-center text-[10px] text-ink3">{L('متوقع', 'pred')}: {classLabel(lang, c)}</div>)}
      {cm.map((row, i) => [
        <div key={`l${i}`} className="self-center text-[10px] text-ink3">{L('فعلي', 'true')}: {classLabel(lang, i)}</div>,
        ...row.map((v, j) => (
          <div key={`${i}${j}`} title={`${classLabel(lang, i)} → ${classLabel(lang, j)}: ${v}`} className="py-3 text-center font-mono text-sm"
            style={{ background: `color-mix(in srgb, #6f6f6f ${Math.round((v / max) * 80) + (v ? 6 : 0)}%, var(--panel-2))`, color: 'var(--ink)' }}>{v}</div>
        )),
      ])}
    </div>
  );
}

export default function Audit() {
  const L = useL();
  const lang = useNamaa((s) => s.lang);
  const e1 = m.engine1 as Any & { test: Any; benchmark: Any[]; iterations: Any[]; feature_importance: Any[] };
  const e2 = m.engine2 as Any & { test: Any; benchmark: Any[]; iterations: Any[]; feature_importance: Any[]; scatter_sample: [number, number][] };
  const et = m.et0_validation as Any & { monthly: Any[] };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi label={L('دقة المحرّك 1 (اختبار 20%)', 'Engine 1 accuracy (20 % test)')} value={pct((e1.test as Any).accuracy)}  sub={`${e1.winner} · ${e1.rows_test} ${L('صف', 'rows')}`} />
        <Kpi label={L('F1 الكلي للمحرّك 1', 'Engine 1 macro-F1')} value={pct((e1.test as Any).macro_f1)}  sub={`CV ${pct((e1.benchmark.find((b) => b.model === e1.winner) as Any).cv_accuracy_mean)}`} />
        <Kpi label={L('R² المحرّك 2 (اختبار 20%)', 'Engine 2 R² (20 % test)')} value={((e2.test as Any).r2 as number).toFixed(5)}  sub={`${e2.winner} · RMSE ${((e2.test as Any).rmse_mm as number).toFixed(3)} mm`} />
        <Kpi label={L('تحقق ET₀ مقابل Open-Meteo', 'ET₀ check vs Open-Meteo')} value={(et.r2 as number).toFixed(4)} unit="R²" sub={`${et.days} ${L('يوماً حقيقياً — عرعر', 'real days — Arar')}`} />
      </div>

      <Panel title={L('منهجية التقسيم 80% / 20%', '80 % / 20 % split methodology')}>
        <ul className="list-disc space-y-1 ps-5 text-[12px] text-ink2">
          <li>{L('المحرّك 1', 'Engine 1')}: {String(e1.rows_train)} {L('تدريب', 'train')} / {String(e1.rows_test)} {L('اختبار', 'test')} ({pct(e1.train_fraction, 1)}) — {L('طبقي حسب الفئة ومُجمَّع حسب العينة الحقيقية', 'stratified by class and grouped by real sample')} ({String(e1.real_source_samples)} {L('عينة مياه حقيقية', 'real water samples')}).</li>
          <li>{L('المحرّك 2', 'Engine 2')}: {String(e2.rows_train)} / {String(e2.rows_test)} ({pct(e2.train_fraction, 1)}) — {L('مُجمَّع حسب اليوم المناخي الحقيقي', 'grouped by real climate day')} ({String(e2.real_climate_days)} {L('يوماً', 'days')}).</li>
          <li>{L('الاختيار بالتحقق المتقاطع (3 طيات مُجمَّعة) على جزء التدريب فقط؛ ثم تقييم واحد على الاختبار المعزول.', 'Selection by 3-fold grouped CV on the training part only; one final evaluation on the untouched test part.')}</li>
          <li>{L('تطابق النموذج المشفّر في المتصفح مع Python', 'Browser (decrypted) model parity with Python')}: E1 {pct(e1.export_parity_agreement, 0)} · E2 max |Δ| {(e2.export_parity_max_abs_diff_mm as number).toExponential(1)} mm</li>
        </ul>
        <p className="mt-2 border border-line bg-panel2 p-2 text-[11px] text-ink3">{L(
          'تفسير صريح: تصنيف المحرّك 1 معرَّف بقواعد MEWA/FAO-29 الحتمية على قراءات الحساسات، والنموذج يتعلّم تطبيقها رغم ضجيج القياس، لذا الدقة على الاختبار عالية جداً. هذا لا يغني عن تحقق ميداني مقابل تحاليل مختبر معتمد؛ ولهذا تعمل قناة القواعد بالتوازي ويُطبَّق القرار الأكثر تحفّظاً عند الاختلاف.',
          'Plain statement: Engine 1 labels are defined by deterministic MEWA/FAO-29 rules over sensor readings; the model learns to apply them under measurement noise, hence the very high test accuracy. This does not replace field validation against accredited lab analyses — which is why the rule channel runs in parallel and the more conservative decision wins on disagreement.')}</p>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={L('المحرّك 1 — سجل التكرارات', 'Engine 1 — iteration log')}>
          <Table dense cols={[{ key: 'iteration', label: L('التكرار', 'Iteration') }, { key: 'cv', label: L('دقة التحقق المتقاطع', 'CV acc'), num: true, render: (r) => pct(r.cv_accuracy, 3) }, { key: 't', label: L('دقة الاختبار', 'Test acc'), num: true, render: (r) => pct(r.test_accuracy, 3) }]} rows={e1.iterations} />
          <div className="mt-3" />
          <Table dense cols={[
            { key: 'model', label: L('الخوارزمية', 'Algorithm'), render: (r) => <span className={r.model === e1.winner ? 'font-semibold text-ink' : ''}>{String(r.model)}{r.model === e1.winner ? ' ★' : ''}</span> },
            { key: 'cv', label: L('التحقق المتقاطع', 'CV'), num: true, render: (r) => `${pct(r.cv_accuracy_mean, 2)} ± ${((r.cv_accuracy_std as number) * 100).toFixed(2)}` },
            { key: 'ta', label: L('الاختبار', 'Test'), num: true, render: (r) => pct(r.test_accuracy, 2) },
            { key: 'f1', label: 'F1', num: true, render: (r) => pct(r.test_macro_f1, 2) },
            { key: 's', label: L('ثانية', 's'), num: true, render: (r) => String(r.fit_seconds) },
          ]} rows={e1.benchmark} />
        </Panel>
        <Panel title={L('المحرّك 1 — مصفوفة الالتباس ومقاييس الفئات', 'Engine 1 — confusion matrix & per-class metrics')}>
          <Confusion cm={(e1.test as Any).confusion_matrix as number[][]} />
          <div className="mt-3"><Table dense cols={[
            { key: 'class', label: L('الفئة', 'Class'), render: (r) => classLabel(lang, ['IRRIGATION', 'MINING_REUSE', 'RECIRCULATE'].indexOf(String(r.class))) }, { key: 'precision', label: L('الدقة الإيجابية', 'Precision'), num: true, render: (r) => pct(r.precision, 2) },
            { key: 'recall', label: L('الاستدعاء', 'Recall'), num: true, render: (r) => pct(r.recall, 2) }, { key: 'f1', label: 'F1', num: true, render: (r) => pct(r.f1, 2) },
            { key: 'support', label: L('العدد', 'n'), num: true }]} rows={(e1.test as Any).per_class as Any[]} /></div>
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={L('المحرّك 2 — مقارنة الخوارزميات', 'Engine 2 — algorithm benchmark')}>
          <Table dense cols={[{ key: 'iteration', label: L('التكرار', 'Iteration') }, { key: 'cv', label: 'CV R²', num: true, render: (r) => (r.cv_r2 as number).toFixed(5) }, { key: 't', label: 'Test R²', num: true, render: (r) => (r.test_r2 as number).toFixed(5) }]} rows={e2.iterations} />
          <div className="mt-3" />
          <Table dense cols={[
            { key: 'model', label: L('الخوارزمية', 'Algorithm'), render: (r) => <span className={r.model === e2.winner ? 'font-semibold text-ink' : ''}>{String(r.model)}{r.model === e2.winner ? ' ★' : ''}</span> },
            { key: 'cv', label: 'CV R²', num: true, render: (r) => (r.cv_r2_mean as number).toFixed(5) },
            { key: 'r2', label: 'Test R²', num: true, render: (r) => (r.test_r2 as number).toFixed(5) },
            { key: 'rmse', label: 'RMSE', num: true, render: (r) => (r.test_rmse_mm as number).toFixed(3) },
            { key: 'mae', label: 'MAE', num: true, render: (r) => (r.test_mae_mm as number).toFixed(3) },
          ]} rows={e2.benchmark} />
          <p className="mt-2 text-[11px] text-ink3">{L('ضمن ±0.5 مم/يوم', 'Within ±0.5 mm/day')}: {((e2.test as Any).within_0_5mm_pct as number).toFixed(1)}%</p>
        </Panel>
        <Panel title={L('المحرّك 2 — المتوقع مقابل الفعلي (عينة 400 من الاختبار)', 'Engine 2 — predicted vs actual (400 test samples)')}>
          <Scatter points={e2.scatter_sample} label="Engine 2 predicted vs actual" xLabel={L('الفعلي (مم/يوم)', 'actual (mm/day)')} yLabel={L('المتوقع', 'predicted')} />
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={L('أهمية الميزات (Permutation) — المحرّك 1', 'Feature importance (permutation) — Engine 1')}>
          <BarList items={e1.feature_importance.slice(0, 12).map((f) => ({ label: String(f.feature), value: Math.max(0, f.importance as number) }))} />
        </Panel>
        <Panel title={L('أهمية الميزات (Permutation) — المحرّك 2', 'Feature importance (permutation) — Engine 2')}>
          <BarList items={e2.feature_importance.slice(0, 12).map((f) => ({ label: String(f.feature), value: Math.max(0, f.importance as number) }))} />
        </Panel>
      </div>

      <Panel title={L('تحقق مستقل: ET₀ لنماء مقابل Open-Meteo لعرعر (متوسط شهري)', 'Independent check: Namaa ET₀ vs Open-Meteo for Arar (monthly mean)')}
        right={<Pill>RMSE {(et.rmse_mm as number).toFixed(2)} mm/d</Pill>}>
        <LineChart labels={et.monthly.map((r) => String(r.month))} series={[
          { name: L('نماء (FAO-56 يومي)', 'Namaa (FAO-56 daily)'), color: 'var(--s1)', values: et.monthly.map((r) => r.namaa_mm_day as number) },
          { name: 'Open-Meteo', color: 'var(--s2)', values: et.monthly.map((r) => r.openmeteo_mm_day as number) },
        ]} height={200} fmt={(v) => v.toFixed(1)} />
        <p className="mt-1 text-[11px] text-ink3">{L('التبخر السنوي 2023', 'Annual ET₀ 2023')}: {L('نماء', 'Namaa')} {(et.annual_et0_namaa_2023_mm as number).toFixed(0)} mm · Open-Meteo {(et.annual_et0_openmeteo_2023_mm as number).toFixed(0)} mm · bias {(et.bias_mm as number).toFixed(2)} mm/d · {L('تولّد', 'generated')} {m.generated_utc.slice(0, 16)} UTC</p>
      </Panel>
    </div>
  );
}
