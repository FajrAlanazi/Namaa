/** Namaa — Live Database Telemetry Pumping Feed (خانة ضخ البيانات الحية من قاعدة البيانات). */
import { useMemo, useState } from 'react';
import { useNamaa, fmt } from '../store';
import { Panel, Pill, Btn, Table, useL } from '../components/ui';
import { query, readOnlyQuery, importCsv } from '../db/database';
import { validateReading } from '../security/validation';
import { can } from '../security/auth';
import { classLabel, episodeLabel, sourceLabel } from '../i18n';

export default function Stream() {
  const L = useL();
  const st = useNamaa();
  const { playing, speed, source, episodeFilter, lastSql, feedLog, rows, cursor, session, lang } = st;
  const episodes = useMemo(() => ['ALL', ...query('SELECT DISTINCT episode FROM sensor_stream ORDER BY episode').map((r) => String(r.episode))], []);
  const tables = useMemo(() => query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").map((r) => {
    const n = String(r.name);
    return { name: n, rows: Number(query(`SELECT COUNT(*) AS c FROM "${n.replace(/"/g, '')}"`)[0].c) };
  }), [feedLog.length === 0]);
  const meta = useMemo(() => query('SELECT key, value FROM meta'), []);
  const [sql, setSql] = useState("SELECT episode, COUNT(*) AS n, ROUND(AVG(na_mgL),1) AS na, ROUND(AVG(ec_dSm),3) AS ec, ROUND(AVG(turbidity_ntu),2) AS ntu\nFROM sensor_stream GROUP BY episode ORDER BY n DESC");
  const [res, setRes] = useState<{ columns: string[]; rows: unknown[][] } | null>(null);
  const [err, setErr] = useState('');
  const [csvMsg, setCsvMsg] = useState('');

  const runSql = () => {
    try { setErr(''); setRes(readOnlyQuery(sql)); st.audit('SQL_INSPECT', sql.slice(0, 200)); } catch (e) { setRes(null); setErr((e as Error).message); }
  };
  const onCsv = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5_000_000) { setCsvMsg(L('الملف أكبر من 5 ميغابايت', 'File larger than 5 MB')); return; }
    try {
      const out = importCsv(await f.text(), (r) => validateReading({
        na: Number(r.na_mgL), ca: Number(r.ca_mgL), mg: Number(r.mg_mgL), ec: Number(r.ec_dSm), tds: Number(r.tds_mgL), ph: Number(r.ph), turb: Number(r.turbidity_ntu),
      }).issues);
      setCsvMsg(`${L('مقبول', 'Accepted')}: ${out.accepted} · ${L('مرفوض', 'Rejected')}: ${out.rejected.length}${out.rejected[0] ? ` — ${L('مثال', 'e.g.')} ${L('سطر', 'line')} ${out.rejected[0].line}: ${out.rejected[0].issues[0]}` : ''}`);
      st.audit('CSV_UPLOAD', `${f.name.slice(0, 80)} accepted=${out.accepted} rejected=${out.rejected.length}`);
      if (out.accepted) st.loadRows('CSV', 'ALL');
    } catch (e) { setCsvMsg((e as Error).message); }
  };
  const downloadTemplate = () => {
    const cols = 'ts,episode,flocculant,dose_g_tds,flow_m3h,feed_turbidity_ntu,na_mgL,ca_mgL,mg_mgL,k_mgL,ec_dSm,tds_mgL,ph,turbidity_ntu,tmax_c,tmin_c,rh_mean_pct,u2_ms,rs_mj_m2,rain_mm,doy,sm_p1_pct,sm_p2_pct,sm_p3_pct,ndvi_p1,ndvi_p2,ndvi_p3';
    const sample = query('SELECT ' + cols + ' FROM sensor_stream LIMIT 24');
    const body = sample.map((r) => cols.split(',').map((c) => String(r[c] ?? '')).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([cols + '\n' + body], { type: 'text/csv' }));
    a.download = 'namaa_stream_template.csv'; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-3">
      <Panel title={L('خانة ضخ البيانات الحية من قاعدة البيانات namaa.db', 'Live database telemetry pumping feed — namaa.db')}
        right={<Pill>{playing ? L('يضخ', 'PUMPING') : L('متوقف', 'PAUSED')}</Pill>}>
        <div className="flex flex-wrap items-center gap-2">
          <Btn kind="primary" onClick={() => st.set({ playing: !playing })}>{playing ? L('إيقاف', 'Pause') : L('تشغيل', 'Play')}</Btn>
          {[1, 5, 20].map((s) => <Btn key={s} active={speed === s} onClick={() => st.set({ speed: s })}>{s}×</Btn>)}
          <span className="mx-1 h-5 w-px bg-line" />
          <Btn active={source === 'DB'} onClick={() => st.loadRows('DB', episodeFilter)}>{L('جدول البث المرجعي', 'sensor_stream')}</Btn>
          <Btn active={source === 'CSV'} onClick={() => st.loadRows('CSV', 'ALL')}>{L('جدول البيانات المرفوعة', 'uploaded_stream')}</Btn>
          <select className="border border-line bg-panel2 px-2 py-1.5 text-xs text-ink" value={episodeFilter} onChange={(e) => st.loadRows(source === 'HW' ? 'DB' : source, e.target.value)} aria-label="episode filter">
            {episodes.map((e) => <option key={e} value={e}>{episodeLabel(lang, e)}</option>)}
          </select>
          <span className="text-xs text-ink3">{L('الصف', 'Row')} <span className="font-mono text-ink">{rows.length ? (cursor % rows.length) + 1 : 0}</span> / {rows.length}</span>
        </div>
        <pre className="mt-2 overflow-x-auto border border-line bg-panel2 p-2 text-[11px] text-ink2" dir="ltr">{lastSql.sql}{'\n'}-- params: {JSON.stringify(lastSql.params)}</pre>
        <div className="mt-2">
          <Table dense maxH={330} cols={[
            { key: 'ts', label: L('الوقت', 'Time'), render: (r) => <span className="num" dir="ltr">{String(r.ts)}</span> }, { key: 'source', label: L('المصدر', 'Source'), render: (r) => sourceLabel(lang, String(r.source)) }, { key: 'episode', label: L('الحالة التشغيلية', 'Episode'), render: (r) => episodeLabel(lang, String(r.episode)) },
            { key: 'na', label: L('الصوديوم', 'Na'), num: true, render: (r) => fmt(r.na as number, 1) }, { key: 'ec', label: L('الموصلية', 'EC'), num: true, render: (r) => fmt(r.ec as number, 3) },
            { key: 'turb', label: L('العكارة', 'NTU'), num: true, render: (r) => fmt(r.turb as number, 2) }, { key: 'ph', label: L('الأس الهيدروجيني', 'pH'), num: true, render: (r) => fmt(r.ph as number, 2) },
            { key: 'decision', label: L('قرار النموذج', 'AI decision'), render: (r) => <Pill tone={r.decision === 2 ? 'warn' : 'neutral'}>{classLabel(lang, r.decision as number)}</Pill> },
          ]} rows={feedLog as unknown as Record<string, unknown>[]} />
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={L('مفتش SQL (قراءة فقط)', 'SQL inspector (read-only)')} right={!can(session, 'sql_inspector') && <Pill>{L('للمهندس/المدير', 'Engineer/Admin')}</Pill>}>
          <textarea dir="ltr" className="h-28 w-full border border-line bg-panel2 p-2 font-mono text-[11px] text-ink" value={sql} onChange={(e) => setSql(e.target.value)} disabled={!can(session, 'sql_inspector')} spellCheck={false} />
          <div className="mt-2 flex gap-2"><Btn kind="primary" onClick={runSql} disabled={!can(session, 'sql_inspector')}>{L('تنفيذ', 'Run')}</Btn></div>
          {err && <p className="mt-2 text-xs text-crit">{err}</p>}
          {res && <div className="mt-2"><Table dense maxH={260} cols={res.columns.map((c, i) => ({ key: String(i), label: c }))} rows={res.rows.map((r) => Object.fromEntries(r.map((v, i) => [String(i), v == null ? '—' : String(v)])))} /></div>}
        </Panel>
        <Panel title={L('رفع ملف بيانات CSV', 'CSV dataset upload')} right={<Btn onClick={downloadTemplate}>{L('قالب CSV', 'CSV template')}</Btn>}>
          <label className={`flex cursor-pointer items-center justify-center gap-2 border border-dashed border-line p-4 text-xs text-ink2 ${!can(session, 'csv_upload') ? 'pointer-events-none opacity-50' : ''}`}>
            {L('اختاري ملف CSV (يُتحقق من كل صف بالحدود الفيزيائية)', 'Choose a CSV file (every row is bounds-validated)')}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onCsv(e.target.files?.[0])} />
          </label>
          {csvMsg && <p className="mt-2 text-xs text-ink2">{csvMsg}</p>}
          <div className="mt-3"><Table dense cols={[{ key: 'name', label: L('الجدول', 'Table') }, { key: 'rows', label: L('الصفوف', 'Rows'), num: true }]} rows={tables} /></div>
          <div className="mt-2 space-y-1 text-[11px] text-ink3">{meta.filter((m) => ['db_version', 'provenance_note'].includes(String(m.key))).map((m) => <p key={String(m.key)}>{String(m.value)}</p>)}</div>
        </Panel>
      </div>
    </div>
  );
}
