/** Namaa — project identity, laboratory ratios, data provenance, industrial suitability and key references. */
import { Panel, Table, useL } from '../components/ui';
import { S } from '../engine/physics';
import { query } from '../db/database';

const REFS = [
  ['Ettoumi et al. (2025) J. Water Process Eng. 75:108001', 'https://doi.org/10.1016/j.jwpe.2025.108001'],
  ['Ettoumi et al. (2026) Sep. Purif. Technol. 138353', 'https://doi.org/10.1016/j.seppur.2026.138353'],
  ['Hamraoui et al. (2024) Minerals 14(3):319', 'https://doi.org/10.3390/min14030319'],
  ['Lee, Robinson & Chong (2014) PSEP 92(6):489–508', 'https://doi.org/10.1016/j.psep.2014.04.010'],
  ['MEWA (2025) Standards for treated wastewater', 'https://www.mewa.gov.sa/ar/InformationCenter/DocsCenter/RulesLibrary/Documents/StandardsForTreatedWastewater.pdf'],
  ['MWE Executive Regulations — treated sewage reuse (FAOLEX)', 'https://faolex.fao.org/docs/pdf/sau165261E.pdf'],
  ['Ayers & Westcot (1985) FAO Irrigation & Drainage Paper 29', 'https://www.fao.org/3/T0234E/T0234E01.htm'],
  ['Allen et al. (1998) FAO Irrigation & Drainage Paper 56', 'https://www.fao.org/3/X0490E/X0490E00.htm'],
  ['Open-Meteo Historical Weather API (ERA5)', 'https://open-meteo.com/en/docs/historical-weather-api'],
  ['Yang et al. (2022) WQChartPy, Groundwater', 'https://doi.org/10.1111/gwat.13185'],
  ['EcoIrrigate soil-moisture dataset (Mendeley Data)', 'https://doi.org/10.17632/8x4v7yy3ds.1'],
  ['Zegaar et al. (2024) Water Resour. Manage. 38:621–637', 'https://doi.org/10.1007/s11269-023-03690-y'],
];

export default function About() {
  const L = useL();
  const meta = Object.fromEntries(query('SELECT key, value FROM meta').map((r) => [String(r.key), String(r.value)]));
  const lab = query('SELECT * FROM lab_reference');
  const counts = ['climate_arar_daily', 'water_samples_real', 'soil_moisture_real', 'sensor_stream', 'irrigation_log'].map((t) => ({ t, n: Number(query(`SELECT COUNT(*) c FROM ${t}`)[0].c) }));
  const fx = S.flaxseed;
  return (
    <div className="space-y-3">
      <Panel title={L('نماء — المواد المخثّرة الحيوية والري الذكي من أجل تعدين وزراعة مستدامين', 'Namaa — Bio-flocculants and Smart Irrigation for Sustainable Mining and Agriculture')}>
        <div className="grid gap-3 text-[13px] text-ink2 md:grid-cols-2">
          <div className="space-y-1">
            <p><span className="text-ink3">{L('التصميم والتطوير', 'Designed & developed by')}:</span> <span className="font-semibold text-ink">{L('فجر عاطف العنزي', 'Fajr Atif Alanazi')}</span> — {L('قسم الهندسة الصناعية ومركز أبحاث التعدين، جامعة الحدود الشمالية، عرعر', 'Industrial Engineering Dept. & Mining Research Center, Northern Border University, Arar')}</p>
            <p><span className="text-ink3">{L('فريق البحث', 'Research team')}:</span> {L('فجر عاطف العنزي، هاجر محمد المجلاد، لميس سالم الحازمي، جوري محمد النصر', 'Fajr Atif Alanazi, Hajar Mohammed Almijlad, Lamis Salem Alhazmi, Jory Mohammed Alnassr')}</p>
            <p><span className="text-ink3">{L('الإشراف الأكاديمي', 'Academic supervisor')}:</span> {L('د. منى التومي', 'Dr. Mouna Ettoumi')}</p>
          </div>
          <div className="space-y-1">
            <p>{L('احتياطي الفوسفات', 'Phosphate reserves')}: <span className="font-mono text-ink">{(S.mining.phosphate_reserves_t / 1e9).toFixed(1)}</span> {L('مليار طن', 'billion t')} · {L('الإنتاج', 'production')} <span className="font-mono text-ink">{(S.mining.annual_production_t / 1e6).toFixed(0)}</span> Mt/y · {S.mining.global_reserve_share_pct}% {L('من الاحتياطي العالمي', 'of global reserves')}</p>
            <p>{L('استهلاك الماء', 'Water use')}: <span className="font-mono text-ink">{S.mining.water_m3_per_t}</span> m³/t → <span className="font-mono text-ink">{(S.mining.annual_water_m3 / 1e6).toFixed(1)}</span> {L('مليون م³/سنة', 'million m³/yr')}</p>
            <p>{L('البذور', 'Seed')}: {fx.carbohydrates_pct}% {L('كربوهيدرات', 'carbohydrates')} · {fx.oils_pct}% {L('زيوت', 'oils')} · {fx.proteins_pct}% {L('بروتينات', 'proteins')}</p>
            <p>{L('الاستخلاص', 'Extraction')}: {fx.soak_ratio} · {fx.soak_temp_c}°C · {fx.soak_min} min → {fx.centrifuge_rpm} rpm · F1: {fx.f1_freeze_c}°C × {fx.f1_freeze_days} d, {fx.grind_um} µm · F2: {L('إيثانول', 'ethanol')} {fx.f2_ethanol_pct}% × {fx.f2_ethanol_h} h</p>
          </div>
        </div>
      </Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={L('النسب المخبرية المعتمدة (namaa.db › lab_reference)', 'Verified lab ratios (namaa.db › lab_reference)')}>
          <Table dense cols={[{ key: 'material', label: L('المادة', 'Material') }, { key: 'dose_g_tds', label: 'g/tds' }, { key: 'recovery_pct', label: L('الاسترجاع %', 'Recovery %') }, { key: 'na_mgL', label: 'Na mg/L', num: true }, { key: 'biodegradable_pct', label: L('تحلل %', 'Biodeg %'), num: true }]}
            rows={lab as unknown as Record<string, unknown>[]} />
        </Panel>
        <Panel title={L('مصدر البيانات (حقيقية)', 'Data provenance (real)')}>
          <Table dense cols={[{ key: 't', label: L('الجدول', 'Table') }, { key: 'n', label: L('الصفوف', 'Rows'), num: true }]} rows={counts} />
          <p className="mt-2 text-[11px] text-ink3">{meta.provenance_note}</p>
        </Panel>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={L('الملاءمة للمصانع والتعدين السعودي', 'Suitability for Saudi mining & industry')}>
          <ul className="list-disc space-y-1 ps-5 text-[12px] text-ink2">
            <li>{L('يُركَّب على دائرة المُكثِّف القائمة في مواقع الفوسفات بالحدود الشمالية (وعد الشمال / الجلاميد) كوحدة جرعات وقياس إضافية.', 'Retrofits onto the existing thickener circuit at Northern Borders phosphate sites (Wa\'ad Al Shamal / Al Jalamid) as an add-on dosing & analyser skid.')}</li>
            <li>{L('ينطبق على المدن الصناعية (مدن) لتدوير مياه العمليات نحو الري.', 'Applies to MODON industrial cities for process-water reuse to irrigation.')}</li>
            <li>{L('يدعم رؤية 2030 والاقتصاد الدائري ويقلّل سحب المياه الجوفية غير المتجددة.', 'Supports Vision 2030 circular-water goals and cuts non-renewable groundwater withdrawal.')}</li>
            <li>{L('المسار التنظيمي عبر البيئة التنظيمية التجريبية لوزارة البيئة والمياه والزراعة.', 'Regulatory path through the MEWA regulatory sandbox.')}</li>
          </ul>
        </Panel>
        <Panel title={L('مراجع رئيسية', 'Key references')}>
          <ul className="space-y-1 text-[12px]">{REFS.map(([t, u]) => <li key={u}><a className="text-[#78a9ff] underline-offset-2 hover:underline" href={u} target="_blank" rel="noopener noreferrer">{t}</a></li>)}</ul>
          <p className="mt-2 text-[11px] text-ink3">{L('القائمة الكاملة (36 مرجعاً) في README.md و docs/SOURCES_AND_ARCHITECTURE.md.', 'Full list (36 references) in README.md and docs/SOURCES_AND_ARCHITECTURE.md.')}</p>
        </Panel>
      </div>
      <p className="text-center text-[11px] text-ink3">© 2026 {L('فجر عاطف العنزي — جامعة الحدود الشمالية. جميع الحقوق محفوظة.', 'Fajr Atif Alanazi — Northern Border University. All rights reserved.')}</p>
    </div>
  );
}
