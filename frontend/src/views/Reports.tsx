/** Namaa — Employee / Operator Shift Reports Generator (تقارير الموظفين والمشغلين). */
import { useState } from 'react';
import { useNamaa, fmt } from '../store';
import { Panel, Btn, Table, useL, Kpi } from '../components/ui';
import { S } from '../engine/physics';
import { listAudit } from '../security/audit';

const SHIFTS = { A: '06:00–14:00', B: '14:00–22:00', C: '22:00–06:00' } as const;

export default function Reports() {
  const L = useL();
  const { totals, alarms, session, snap, lang } = useNamaa();
  const [op, setOp] = useState(session?.displayName ?? '');
  const [opId, setOpId] = useState(session?.username?.toUpperCase() ?? '');
  const [shift, setShift] = useState<keyof typeof SHIFTS>('A');
  const now = new Date();
  const docNo = `NAMAA-OPS-FR-001/${now.toISOString().slice(0, 10).replace(/-/g, '')}-${shift}`;
  const pass = totals.ticks ? (totals.decisions[0] / totals.ticks) * 100 : 0;
  const flocTotal = totals.flocKg.F1 + totals.flocKg.F2 + totals.flocKg.MF5250;
  const audit = listAudit(40);
  const rows: [string, string, string][] = [
    ['Document No.', docNo, 'رقم الوثيقة'], ['Revision', '01', 'الإصدار'], ['Generated (ISO 8601)', now.toISOString(), 'تاريخ الإصدار'],
    ['Operator', op, 'المشغّل'], ['Operator ID', opId, 'الرقم الوظيفي'], ['Role', session?.role ?? '—', 'الدور'], ['Shift', `${shift} (${SHIFTS[shift]})`, 'الوردية'],
    ['Session start', totals.started, 'بداية الجلسة'], ['Readings processed', String(totals.ticks), 'القراءات المعالجة'],
    ['Water recovered (m³)', fmt(totals.recovered, 2), 'الماء المسترجَع (م³)'], ['→ Irrigation reservoir (m³)', fmt(totals.toIrrigation, 2), '← الخزان النظيف للري'],
    ['→ Mining reuse (m³)', fmt(totals.toMining, 2), '← إعادة الاستخدام التعديني'], ['→ Recirculated (m³)', fmt(totals.recirculated, 2), '← إعادة التدوير'],
    ['F1 consumed (kg)', fmt(totals.flocKg.F1, 2), 'استهلاك F1 (كغ)'], ['F2 consumed (kg)', fmt(totals.flocKg.F2, 2), 'استهلاك F2 (كغ)'], ['MF5250 consumed (kg)', fmt(totals.flocKg.MF5250, 2), 'استهلاك MF5250 (كغ)'],
    ['Salinity/irrigation compliance pass rate (%)', fmt(pass, 2), 'نسبة اجتياز المطابقة (%)'],
    ['Decisions IRRIGATION / MINING / RECIRC', totals.decisions.join(' / '), 'القرارات ري / تعدين / تدوير'],
    ['AI–rule disagreements', String(totals.disagreements), 'اختلافات الذكاء/القواعد'], ['Rejected (spoofing/out-of-range) readings', String(totals.rejected), 'قراءات مرفوضة'],
    ...S.plots.map((p) => [`Water distributed — Plot ${p.id} (m³)`, fmt(totals.plotWater[p.id], 3), `المياه الموزعة — القطعة ${p.id} (م³)`] as [string, string, string]),
    ['Last reading', snap ? `${snap.ts} Na=${fmt(snap.water.na, 1)} EC=${fmt(snap.water.ec, 2)} NTU=${fmt(snap.water.turb, 2)}` : '—', 'آخر قراءة'],
  ];
  const csv = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const body = ['field,value,field_ar', ...rows.map((r) => r.map(esc).join(',')), '', 'alarm_ts,severity,code,message,acked',
      ...alarms.map((a) => [a.ts, a.sev, a.code, a.en, String(a.acked)].map(esc).join(',')), '', 'audit_seq,ts,actor,action,detail,hash',
      ...audit.map((a) => [String(a.seq), a.ts, a.actor, a.action, a.detail, a.hash].map(esc).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }));
    a.download = `${docNo.replace(/\//g, '_')}.csv`; a.click(); URL.revokeObjectURL(a.href);
    useNamaa.getState().audit('REPORT_CSV', docNo);
  };
  const print = () => { useNamaa.getState().audit('REPORT_PRINT', docNo); window.print(); };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi label={L('الماء المسترجَع', 'Water recovered')} value={fmt(totals.recovered, 1)} unit="m³" />
        <Kpi label={L('المخثّر المستهلك', 'Flocculant used')} value={fmt(flocTotal, 1)} unit="kg" />
        <Kpi label={L('نسبة المطابقة', 'Compliance pass rate')} value={fmt(pass, 1)} unit="%" tone={pass > 80 ? 'neutral' : 'warn'} />
        <Kpi label={L('الإنذارات', 'Alarms')} value={alarms.length} sub={`${alarms.filter((a) => !a.acked).length} ${L('غير مُقرّة', 'unacked')}`} />
      </div>
      <Panel title={L('تقرير تشغيل وامتثال الوردية (نموذج موثّق)', 'Shift operation & compliance report (controlled form)')}
        right={<><Btn onClick={print}>{L('طباعة / PDF', 'Print / PDF')}</Btn><Btn onClick={csv}>{L('تصدير CSV', 'Export CSV')}</Btn></>}>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-xs text-ink3">{L('اسم المشغّل', 'Operator name')}<input className="mt-1 w-full border border-line bg-panel2 px-2 py-1.5 text-ink" maxLength={60} value={op} onChange={(e) => setOp(e.target.value)} /></label>
          <label className="text-xs text-ink3">{L('الرقم الوظيفي', 'Operator ID')}<input className="mt-1 w-full border border-line bg-panel2 px-2 py-1.5 font-mono text-ink" maxLength={20} value={opId} onChange={(e) => setOpId(e.target.value.replace(/[^\w-]/g, ''))} /></label>
          <label className="text-xs text-ink3">{L('الوردية', 'Shift')}<select className="mt-1 w-full border border-line bg-panel2 px-2 py-1.5 text-ink" value={shift} onChange={(e) => setShift(e.target.value as keyof typeof SHIFTS)}>
            {Object.entries(SHIFTS).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}</select></label>
        </div>
      </Panel>

      <div id="print-report" className="border border-line bg-panel p-4 print:border-0">
        <div className="flex items-start justify-between border-b border-line pb-2">
          <div>
            <div className="text-base font-semibold text-ink">{L('نماء — تقرير تشغيل وامتثال الوردية', 'Namaa — Shift Operation & Compliance Report')}</div>
            <div className="text-[11px] text-ink3">Northern Border University · Mining Research Center · {L('نظام المخثّرات الحيوية والري الذكي', 'Bio-flocculant & smart irrigation system')}</div>
          </div>
          <div className="text-end font-mono text-[11px] text-ink3"><div>{docNo}</div><div>Rev 01 · {now.toISOString().slice(0, 19)}Z</div></div>
        </div>
        <div className="mt-3"><Table dense cols={[{ key: '0', label: lang === 'ar' ? 'البند' : 'Field' }, { key: '1', label: lang === 'ar' ? 'القيمة' : 'Value' }]}
          rows={rows.map((r) => ({ 0: lang === 'ar' ? r[2] : r[0], 1: r[1] }))} /></div>
        <h3 className="mt-4 text-sm font-semibold text-ink2">{L('سجل الإنذارات', 'Alarm audit trail')}</h3>
        <Table dense cols={[{ key: 'ts', label: 'ts' }, { key: 'sev', label: 'sev' }, { key: 'code', label: 'code' }, { key: 'msg', label: L('الرسالة', 'Message') }, { key: 'acked', label: 'ack' }]}
          rows={alarms.slice(0, 30).map((a) => ({ ts: a.ts, sev: a.sev, code: a.code, msg: L(a.ar, a.en), acked: a.acked ? '✓' : '—' }))} />
        <h3 className="mt-4 text-sm font-semibold text-ink2">{L('سجل التدقيق المتسلسل (آخر الإدخالات)', 'Hash-chained audit trail (latest)')}</h3>
        <Table dense cols={[{ key: 'seq', label: '#' }, { key: 'ts', label: 'ts' }, { key: 'actor', label: L('المستخدم', 'Actor') }, { key: 'action', label: L('الإجراء', 'Action') }, { key: 'hash', label: 'SHA-256', render: (r) => <span className="font-mono">{String(r.hash).slice(0, 16)}…</span> }]}
          rows={audit.slice(0, 15) as unknown as Record<string, unknown>[]} />
        <div className="mt-6 grid grid-cols-3 gap-6 text-[11px] text-ink3">
          <div className="border-t border-line pt-1">{L('أعدّه (المشغّل)', 'Prepared by (operator)')}</div>
          <div className="border-t border-line pt-1">{L('راجعه (مهندس العمليات)', 'Reviewed by (process engineer)')}</div>
          <div className="border-t border-line pt-1">{L('اعتمده (المشرف)', 'Approved by (supervisor)')}</div>
        </div>
      </div>
    </div>
  );
}
