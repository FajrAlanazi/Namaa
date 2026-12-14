/** Namaa — P&ID live process mimic & digital twin. ISA-101: grey in normal operation; colour only for abnormal states. */
import { useNamaa, fmt } from '../store';
import { Panel, Kpi, Pill, useL, sevTone, Btn } from '../components/ui';
import { PLANT } from '../engine/controller';
import { S } from '../engine/physics';
import { classLabel, valveState, sevLabel, episodeLabel, sourceLabel, U, flocLabel } from '../i18n';

const PIPE = 'var(--pid-pipe)', LINE = 'var(--pid-line)', HI = 'var(--pid-hi)';
const MONO = 'IBM Plex Mono, monospace';

function Valve({ x, y, tag, open, alarm, vertical, label }: { x: number; y: number; tag: string; open: boolean; alarm?: boolean; vertical?: boolean; label: string }) {
  const stroke = alarm && open ? 'var(--warn)' : open ? HI : LINE;
  const t = vertical ? `rotate(90 ${x} ${y})` : undefined;
  return (
    <g>
      <g transform={t}>
        <path d={`M${x - 11},${y - 8} L${x + 11},${y + 8} L${x + 11},${y - 8} L${x - 11},${y + 8} Z`} fill={open ? stroke : 'var(--bg)'} stroke={stroke} strokeWidth={1.5} />
        <line x1={x} y1={y} x2={x} y2={y - 14} stroke={LINE} strokeWidth={1} /><rect x={x - 5} y={y - 20} width={10} height={6} fill="var(--bg)" stroke={LINE} />
      </g>
      <text x={x} y={y + (vertical ? -2 : 24)} dx={vertical ? -16 : 0} textAnchor={vertical ? 'end' : 'middle'} fontSize={10} fill="var(--ink-2)" fontFamily={MONO}>{tag}</text>
      <text x={x} y={y + (vertical ? 10 : 36)} dx={vertical ? -16 : 0} textAnchor={vertical ? 'end' : 'middle'} fontSize={9.5} fill={alarm && open ? 'var(--warn)' : open ? 'var(--ink)' : 'var(--ink-3)'} fontWeight={600}>{label}</text>
    </g>
  );
}

function Pipe({ d, active }: { d: string; active: boolean }) {
  return (
    <g>
      <path d={d} fill="none" stroke={PIPE} strokeWidth={6} strokeLinejoin="miter" />
      {active && <path d={d} fill="none" stroke={LINE} strokeWidth={2} strokeDasharray="8 10" className="flow-anim" />}
    </g>
  );
}

function Tank({ x, y, w, h, level, cap, tag, label, m3 }: { x: number; y: number; w: number; h: number; level: number; cap: number; tag: string; label: string; m3: string }) {
  const f = Math.max(0, Math.min(1, level / cap));
  const ly = y + 1 + (h - 2) * (1 - f);
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="var(--panel)" stroke={LINE} strokeWidth={1} />
      <rect x={x + 1} y={ly} width={w - 2} height={(h - 2) * f} fill="var(--level)" fillOpacity={0.28} />
      <line x1={x + 1} x2={x + w - 1} y1={ly} y2={ly} stroke="var(--level)" strokeWidth={1.5} />
      <text x={x + w / 2} y={y - 8} textAnchor="middle" fontSize={11} fill={HI} fontWeight={600} fontFamily={MONO}>{tag}</text>
      <text x={x + w / 2} y={y + h / 2 - 2} textAnchor="middle" fontSize={10} fill="var(--ink-2)">{label}</text>
      <text x={x + w / 2} y={y + h / 2 + 14} textAnchor="middle" fontSize={11} fill="var(--ink)" fontFamily={MONO} style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>{`${level.toFixed(0)} ${m3}\u200e · ${(f * 100).toFixed(0)}%`}</text>
    </g>
  );
}

export function PID() {
  const L = useL();
  const { snap, valves, tanks, plots, playing, lang } = useNamaa();
  const u = U(lang);
  const run = playing && !!snap;
  const w = snap?.water;
  const lim = S.irrigation;
  const tag = (x: number, y: number, k: string, v: string, alarm = false) => (
    <g><rect x={x} y={y} width={112} height={18} fill="var(--bg)" stroke={alarm ? 'var(--crit)' : 'var(--line)'} />
      <text x={x + 4} y={y + 13} fontSize={10} fill="var(--ink-3)">{k}</text>
      <text x={x + 108} y={y + 13} textAnchor="end" fontSize={10.5} fill={alarm ? 'var(--crit)' : 'var(--ink)'} fontFamily={MONO}>{alarm ? '◆ ' : ''}{v}</text></g>
  );
  const decisionFill = !snap ? 'var(--ink-3)' : snap.final === 2 ? 'var(--warn)' : 'var(--ink)';
  const cropName = (id: number) => L(S.crops[String(id)].name_ar, S.crops[String(id)].key.toUpperCase());
  const anyIrr = valves.IV1 || valves.IV2 || valves.IV3;
  return (
    <div dir="ltr" className="overflow-x-auto">
      <svg viewBox="0 0 1060 520" className="w-full min-w-[780px]" role="img" aria-label="P&ID" fontFamily="var(--font-ui)">
        <text x={14} y={128} fontSize={10} fill="var(--ink-3)">{L('مخلفات الفوسفات', 'PHOSPHATE TAILINGS')}</text>
        <Pipe d="M14,140 L120,140" active={run} />
        <circle cx={135} cy={140} r={14} fill="var(--panel)" stroke={LINE} strokeWidth={1} /><path d="M129,133 L143,140 L129,147 Z" fill={LINE} />
        <text x={135} y={172} textAnchor="middle" fontSize={10} fill="var(--ink-2)" fontFamily={MONO}>P-101</text>
        {tag(80, 178, L('التدفق', 'Flow'), fmt(snap?.flow, 1))}
        {tag(80, 198, L('عكارة الدخول', 'Feed NTU'), fmt(snap?.feedTurb, 0))}
        <Pipe d="M149,140 L210,140" active={run} />
        <rect x={232} y={8} width={80} height={40} fill="var(--panel)" stroke={LINE} />
        <text x={272} y={25} textAnchor="middle" fontSize={10} fill={HI} fontWeight={600} fontFamily={MONO}>{snap?.floc ?? 'F1'}</text>
        <text x={272} y={40} textAnchor="middle" fontSize={9} fill="var(--ink-3)">{snap?.floc === 'MF5250' ? L('مخثّر كيميائي', 'chemical') : L('مخاط بذور الكتان', 'flax mucilage')}</text>
        <Pipe d="M272,48 L272,96" active={run} />
        <circle cx={272} cy={64} r={8} fill="var(--panel)" stroke={LINE} /><text x={258} y={68} textAnchor="end" fontSize={9.5} fill="var(--ink-2)" fontFamily={MONO}>DP-101</text>
        {tag(318, 20, L('الجرعة', 'Dose'), fmt(snap?.dose, 0))}
        <Tank x={210} y={96} w={122} h={96} level={tanks.tk101} cap={PLANT.tk101} tag="TK-101" label={L('خزان المعالجة والخلط', 'Treatment / mix')} m3={u.m3} />
        <Pipe d="M332,150 L380,150" active={run} />
        <path d="M380,110 L500,110 L470,190 L410,190 Z" fill="var(--panel)" stroke={LINE} strokeWidth={1} />
        <text x={440} y={100} textAnchor="middle" fontSize={11} fill={HI} fontWeight={600} fontFamily={MONO}>TH-201</text>
        <text x={440} y={142} textAnchor="middle" fontSize={10} fill="var(--ink-2)">{L('الاسترجاع', 'Recovery')}</text>
        <text x={440} y={158} textAnchor="middle" fontSize={10} fill="var(--ink)" fontFamily={MONO} style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>{fmt((snap?.recovery ?? 0) * 100, 1)}%</text>
        <Pipe d="M440,190 L440,250 L380,250" active={run} />
        <text x={374} y={254} textAnchor={lang === 'ar' ? 'start' : 'end'} fontSize={10} fill="var(--ink-3)" style={{ direction: lang === 'ar' ? 'rtl' : 'ltr', unicodeBidi: 'isolate' }}>{L('التدفق السفلي ← مرفق المخلفات', 'UNDERFLOW → TSF')}</text>
        <Pipe d="M500,124 L560,124" active={run} />
        <rect x={560} y={96} width={124} height={58} fill="var(--panel)" stroke={LINE} />
        <text x={622} y={112} textAnchor="middle" fontSize={11} fill={HI} fontWeight={600} fontFamily={MONO}>AT-201</text>
        <text x={622} y={127} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)">{L('محلّل جودة الماء', 'Water-quality analyser')}</text>
        <text x={622} y={145} textAnchor="middle" fontSize={10.5} fill={decisionFill} fontWeight={600} style={{ direction: lang === 'ar' ? 'rtl' : 'ltr', unicodeBidi: 'isolate' }}>{snap ? `${L('القرار', 'AI')}: ${classLabel(lang, snap.final)}` : '—'}</text>
        {tag(560, 160, L('الصوديوم', 'Na mg/L'), fmt(w?.na, 1))}
        {tag(560, 180, L('الموصلية', 'EC dS/m'), fmt(w?.ec, 2), !!w && w.ec > lim.ec_max.value)}
        {tag(560, 200, L('الأس الهيدروجيني', 'pH'), fmt(w?.ph, 2), !!w && (w.ph < lim.ph_min.value || w.ph > lim.ph_max.value))}
        {tag(560, 220, L('العكارة', 'Turbidity'), fmt(w?.turb, 2), !!w && w.turb > lim.turbidity_max.value)}
        {tag(560, 240, L('امتزاز الصوديوم', 'SAR'), fmt(w?.sar, 2), !!w && w.sar > lim.sar_max.value)}
        <text x={612} y={12} textAnchor="middle" fontSize={10} fill="var(--ink-3)">{L('ماء تعويض منخفض الملوحة', 'LOW-EC MAKE-UP')}</text>
        <Pipe d="M612,18 L612,96" active={run && valves.V204} />
        <Valve x={612} y={58} tag="V-204" open={valves.V204} vertical label={valveState(lang, valves.V204)} />
        <Pipe d="M684,124 L730,124" active={run} />
        <Pipe d="M730,60 L730,300" active={false} />
        <Pipe d="M730,60 L840,60" active={run && valves.V201} />
        <Valve x={780} y={60} tag="V-201" open={valves.V201} label={valveState(lang, valves.V201)} />
        <Pipe d="M730,200 L840,200" active={run && valves.V202} />
        <Valve x={780} y={200} tag="V-202" open={valves.V202} label={valveState(lang, valves.V202)} />
        <Pipe d="M730,300 L730,330 L272,330 L272,192" active={run && valves.V203} />
        <Valve x={600} y={330} tag="V-203" open={valves.V203} alarm label={valveState(lang, valves.V203, true)} />
        <text x={440} y={350} textAnchor="middle" fontSize={10} fill="var(--ink-3)" style={{ direction: lang === 'ar' ? 'rtl' : 'ltr', unicodeBidi: 'isolate' }}>{L('خط إعادة التدوير ← إعادة حساب الجرعة', 'RECIRCULATION → re-dose')}</text>
        <Tank x={840} y={22} w={120} h={82} level={tanks.tk301} cap={PLANT.tk301} tag="TK-301" label={L('الخزان النظيف للري', 'Clean reservoir')} m3={u.m3} />
        <Tank x={840} y={162} w={120} h={82} level={tanks.tk302} cap={PLANT.tk302} tag="TK-302" label={L('ماء العمليات', 'Process water')} m3={u.m3} />
        <Pipe d="M960,203 L1050,203" active={run} />
        <text x={1052} y={262} textAnchor="end" fontSize={9.5} fill="var(--ink-3)" style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>{L('إلى التعدين', 'TO MINING')} {PLANT.miningDemand} {u.m3h}</text>
        <Pipe d="M960,63 L1000,63 L1000,420" active={run && anyIrr} />
        <Pipe d="M1000,420 L540,420" active={run && anyIrr} />
        {plots.length > 0 && [0, 1, 2].map((i) => {
          const x = 900 - i * 165;
          const p = plots[i];
          const ivOpen = [valves.IV1, valves.IV2, valves.IV3][i];
          return (
            <g key={i}>
              <Pipe d={`M${x},420 L${x},452`} active={run && ivOpen} />
              <Valve x={x} y={436} tag={`IV-${i + 1}`} open={ivOpen} vertical label={valveState(lang, ivOpen)} />
              <rect x={x - 76} y={452} width={152} height={62} fill="var(--panel)" stroke={i === 0 ? HI : LINE} strokeWidth={i === 0 ? 1.5 : 1} />
              <text x={x} y={468} textAnchor="middle" fontSize={10.5} fill="var(--ink)" fontWeight={600} style={{ direction: lang === 'ar' ? 'rtl' : 'ltr', unicodeBidi: 'isolate' }}>{L(`القطعة ${i + 1}`, `PLOT ${i + 1}`)}{i === 0 ? L(' · أولوية ١', ' · PRIORITY 1') : ''} · {cropName(p.cropId)}</text>
              <text x={x} y={484} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)" fontFamily={MONO}>θ {p.sm.toFixed(1)}% · NDVI {p.ndvi.toFixed(2)}</text>
              <text x={x} y={502} textAnchor="middle" fontSize={11} fill="var(--ink)" fontFamily={MONO} style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>{p.demand_m3.toFixed(2)} {u.m3d}</text>
            </g>
          );
        })}
        {plots.length > 0 && <text x={990} y={410} textAnchor={lang === 'ar' ? 'start' : 'end'} fontSize={10} fill="var(--ink-3)" style={{ direction: lang === 'ar' ? 'rtl' : 'ltr', unicodeBidi: 'isolate' }}>{L(`محرّك الري الذكي · التبخر-نتح المرجعي ${plots[0].et0.toFixed(2)} مم/يوم · البدء ${S.drip.start_time}`, `AI irrigation engine · ET₀ ${plots[0].et0.toFixed(2)} mm/d · start ${S.drip.start_time}`)}</text>}
      </svg>
    </div>
  );
}

export default function Overview() {
  const L = useL();
  const { snap, alarms, totals, plots, models, ack, ackAll, session, lang } = useNamaa();
  const u = U(lang);
  const active = alarms.filter((a) => a.active || !a.acked).slice(0, 8);
  const passRate = totals.ticks ? (totals.decisions[0] / totals.ticks) * 100 : 0;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-3 xl:grid-cols-6">
        <Kpi label={L('قرار البوابة الذكية', 'AI gate decision')} value={snap ? classLabel(lang, snap.final) : '—'}
          tone={!snap ? 'neutral' : snap.final === 2 ? 'warn' : 'neutral'} sub={snap ? `${L('الثقة', 'Confidence')} ${fmt(snap.confidence * 100, 1)}%` : L('اضغطي «تشغيل الضخ»', 'Press RUN')} />
        <Kpi label={L('الماء المسترجَع', 'Water recovered')} value={fmt(snap?.recovered_m3h, 1)} unit={u.m3h} sub={`${L('الاسترجاع', 'Recovery')} ${fmt((snap?.recovery ?? 0) * 100, 1)}%`} />
        <Kpi label={L('الصوديوم', 'Sodium Na⁺')} value={fmt(snap?.water.na, 1)} unit={u.mgL} tone={snap && snap.water.na > 200 ? 'warn' : 'neutral'} sub={`${L('خط الأساس', 'Baseline')} ${S.raw_water_na}`} />
        <Kpi label={L('نسبة امتزاز الصوديوم', 'SAR')} value={fmt(snap?.water.sar, 2)} sub={`${L('الحد', 'Limit')} ≤ ${S.irrigation.sar_max.value}`} tone={snap && snap.water.sar > 9 ? 'crit' : 'neutral'} />
        <Kpi label={L('جرعة المخثّر المحسوبة', 'AI flocculant dose')} value={fmt(snap?.dose, 0)} unit={u.gt} sub={snap ? `${flocLabel(lang, snap.floc)} · ${fmt(snap.flocKgH, 2)} ${u.kgh}` : '—'} />
        <Kpi label={L('نسبة المطابقة للري', 'Irrigation compliance')} value={fmt(passRate, 1)} unit="%" sub={`${totals.ticks} ${L('قراءة', 'readings')}`} />
      </div>
      <Panel title={L('مخطط الأنابيب والأجهزة الحي — التوأم الرقمي', 'Live P&ID process mimic — digital twin')}
        right={<><Pill>{L('محرّك الجودة', 'Engine 1')}: {models.e1 ? models.e1.algo : L('قناة القواعد فقط', 'rule channel only')}</Pill><Pill>{L('محرّك الري', 'Engine 2')}: {models.e2 ? models.e2.algo : '—'}</Pill></>}>
        <PID />
        <div className="mt-2 flex flex-wrap gap-4 border-t border-line pt-2 text-[11px] text-ink3">
          <span><span className="me-1 inline-block h-2.5 w-3.5 align-middle" style={{ background: 'var(--pid-hi)' }} />{L('صمام مفتوح', 'Valve open')}</span>
          <span><span className="me-1 inline-block h-2.5 w-3.5 border align-middle" style={{ borderColor: 'var(--pid-line)' }} />{L('صمام مغلق', 'Valve closed')}</span>
          <span><span className="me-1 inline-block h-2.5 w-3.5 align-middle" style={{ background: 'var(--level)', opacity: 0.6 }} />{L('مستوى السائل', 'Liquid level')}</span>
          <span className="text-warn">▲ {L('حالة غير طبيعية (إعادة تدوير)', 'Abnormal state (recirculation)')}</span>
          <span className="text-crit">◆ {L('قيمة خارج الحد', 'Value out of limit')}</span>
        </div>
      </Panel>
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title={L('الإنذارات وفق ISA-18.2', 'Alarms (ISA-18.2)')} className="lg:col-span-2" right={session && <Btn onClick={ackAll}>{L('إقرار الكل', 'Acknowledge all')}</Btn>}>
          {active.length === 0 ? <p className="text-xs text-ink3">{L('لا توجد إنذارات نشطة.', 'No active alarms.')}</p> : (
            <ul className="divide-y divide-line border border-line">
              {active.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2 bg-panel2 px-2 py-1.5 text-xs">
                  <div className="flex items-start gap-2"><Pill tone={sevTone(a.sev)}>{sevLabel(lang, a.sev)}</Pill>
                    <div><div className="text-ink">{L(a.ar, a.en)}</div><div className="num text-[10px] text-ink3" dir="ltr">{a.ts} · {a.code} · {a.active ? 'ACTIVE' : 'RTN'}</div></div></div>
                  {!a.acked && <Btn onClick={() => ack(a.id)}>{L('إقرار', 'Ack')}</Btn>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={L('القناتان: النموذج الذكي مقابل القواعد', 'Dual channel: AI model vs rule')}>
          {snap ? (
            <div className="space-y-2 text-xs">
              {(snap.probs ?? [0, 0, 0]).map((p, i) => (
                <div key={i}><div className="flex justify-between text-ink2"><span>{classLabel(lang, i)}</span><span className="num">{(p * 100).toFixed(2)}%</span></div>
                  <div className="h-1.5 bg-panel2"><div className="h-1.5 bg-ink2" style={{ width: `${p * 100}%` }} /></div></div>
              ))}
              <div className="flex flex-wrap gap-2 pt-1">
                <Pill>{L('النموذج', 'Model')}: {snap.ml != null ? classLabel(lang, snap.ml) : '—'}</Pill>
                <Pill>{L('القاعدة', 'Rule')}: {classLabel(lang, snap.rule)}</Pill>
                {snap.disagree ? <Pill tone="warn">{L('اختلاف — طُبّق القرار الأحوط', 'Disagree — conservative applied')}</Pill> : <Pill>{L('متطابقتان', 'Agree')}</Pill>}
              </div>
              {snap.dilution > 0 && <p className="text-ink3">{L('نسبة خلط ماء التعويض الموصى بها', 'Recommended make-up blend')}: <span className="num text-ink">{(snap.dilution * 100).toFixed(0)}%</span></p>}
              <p className="text-ink3">{L('المصدر', 'Source')}: {sourceLabel(lang, snap.source)} · <span className="num" dir="ltr">{snap.ts}</span> · {episodeLabel(lang, snap.episode)}</p>
            </div>
          ) : <p className="text-xs text-ink3">{L('اضغطي «تشغيل الضخ» في الشريط العلوي لبدء ضخ البيانات من قاعدة البيانات.', 'Press RUN in the top bar to start pumping data from the database.')}</p>}
          {plots.length > 0 && <p className="mt-2 text-[11px] text-ink3">{L('الطلب اليومي', 'Daily demand')}: {plots.map((p) => `${L('ق', 'P')}${p.id} ${p.demand_m3.toFixed(1)} ${u.m3}`).join(' · ')}</p>}
        </Panel>
      </div>
    </div>
  );
}
