/** Namaa — cybersecurity & IP protection console (STRIDE, RBAC, hash-chained audit, licence). */
import { useState } from 'react';
import { useNamaa } from '../store';
import { Panel, Btn, Pill, Table, useL } from '../components/ui';
import { PERMISSIONS, can } from '../security/auth';
import { listAudit, verifyChain, tamperForDemo } from '../security/audit';
import { deploymentCheck } from '../security/licence';
import { roleLabel } from '../i18n';

export default function Security() {
  const L = useL();
  const { session, models, lang } = useNamaa();
  const [res, setRes] = useState<{ ok: boolean; checked: number; brokenAt?: number } | null>(null);
  const [, force] = useState(0);
  const dep = deploymentCheck();
  const audit = listAudit(120);
  const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? L('(تُحقن في نسخة الإنتاج فقط)', '(injected in the production build only)');
  const STRIDE = [
    { t: 'Spoofing', ar: 'انتحال حساس/مستخدم', m: L('حدود فيزيائية + تحقق EC↔ΣCations و TDS/EC لكل قراءة؛ RBAC بكلمات مرور SHA-256 مملّحة؛ تحديد 5 محاولات/دقيقة', 'Physical bounds + EC↔ΣCations & TDS/EC cross-checks on every reading; RBAC with salted SHA-256; 5 attempts/min rate limit') },
    { t: 'Tampering', ar: 'العبث بالبيانات', m: L('سجل تدقيق متسلسل بالتجزئة SHA-256؛ نماذج AES-256-GCM مع AAD تكشف أي تعديل', 'SHA-256 hash-chained audit log; AES-256-GCM models with AAD detect any modification') },
    { t: 'Repudiation', ar: 'الإنكار', m: L('كل تجاوز يدوي وتغيير مسار وتقرير يُسجَّل بالمستخدم والدور والوقت', 'Every override, route change and report is logged with user, role and time') },
    { t: 'Information disclosure', ar: 'كشف المعلومات', m: L('لا خادم ولا API خارجي؛ CSP صارم؛ لا خرائط مصدر؛ referrer=no-referrer', 'No server or external API; strict CSP; no source maps; referrer=no-referrer') },
    { t: 'Denial of service', ar: 'تعطيل الخدمة', m: L('يعمل دون اتصال بالكامل (Service Worker)؛ حدود حجم للحزم (8 KB) وملفات CSV (5 MB)', 'Fully offline (service worker); size limits on packets (8 KB) and CSV (5 MB)') },
    { t: 'Elevation of privilege', ar: 'رفع الصلاحيات', m: L('صلاحيات لكل دور؛ مفتش SQL للقراءة فقط بجملة SELECT واحدة؛ استعلامات مُعامَلة', 'Per-role permissions; read-only single-SELECT SQL inspector; parameterised queries') },
  ];
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title={L('الجلسة والصلاحيات', 'Session & permissions')}>
          <div className="space-y-1 text-[12px] text-ink2">
            <p>{L('المستخدم', 'User')}: <span className="font-mono text-ink">{session?.username}</span> · {session?.displayName}</p>
            <p>{L('الدور', 'Role')}: <Pill>{session ? roleLabel(lang, session.role) : '—'}</Pill> {session?.demo && <Pill tone="warn">{L('دخول تجريبي', 'Demo access')}</Pill>}</p>
            <div className="flex flex-wrap gap-1 pt-1">{session && PERMISSIONS[session.role].map((p) => <Pill key={p}>{p}</Pill>)}</div>
          </div>
        </Panel>
        <Panel title={L('ترخيص النشر وحماية النماذج', 'Deployment licence & model protection')}>
          <div className="space-y-1 text-[12px] text-ink2">
            <p>{dep.ok ? <Pill>{L('نطاق مرخّص', 'Licensed origin')}</Pill> : <Pill tone="crit">{L('نطاق غير مرخّص', 'Unlicensed origin')}</Pill>} <span className="font-mono">{dep.host}</span></p>
            <p>E1: {models.e1 ? `${models.e1.algo} — ${L('فُك التشفير في الذاكرة', 'decrypted in memory')}` : models.error ?? '—'}</p>
            <p>E2: {models.e2 ? `${models.e2.algo} — ${L('فُك التشفير في الذاكرة', 'decrypted in memory')}` : '—'}</p>
            <p className="text-[11px] text-ink3">gzip → AES-256-GCM · PBKDF2-SHA256 150k · AAD = file name</p>
            <p className="text-[11px] text-ink3">{L('حد صريح: تطبيق ثابت يعمل دون اتصال يحمل مفتاحه؛ الحماية تمنع النسخ السهل ولا تعادل سرية الخادم.', 'Honest limit: an offline static app carries its key; this deters copying but is not server-grade secrecy.')}</p>
          </div>
        </Panel>
        <Panel title={L('سلامة سجل التدقيق', 'Audit-chain integrity')}>
          <div className="flex flex-wrap gap-2">
            <Btn kind="primary" onClick={async () => setRes(await verifyChain())}>{L('تحقق من السلسلة', 'Verify chain')}</Btn>
            {can(session, 'reset_audit') && <Btn kind="danger" onClick={() => { tamperForDemo(); force((x) => x + 1); setRes(null); }}>{L('محاكاة عبث (عرض)', 'Simulate tampering (demo)')}</Btn>}
          </div>
          {res && <p className="mt-2 flex items-center gap-1.5 text-xs">{res.ok ? <span className="text-ink">■</span> : <span className="text-crit">◆</span>}
            {res.ok ? L(`سليم — ${res.checked} إدخال`, `Intact — ${res.checked} entries`) : L(`انكسرت السلسلة عند الإدخال #${res.brokenAt}`, `Chain broken at entry #${res.brokenAt}`)}</p>}
        </Panel>
      </div>
      <Panel title={L('نموذج التهديدات STRIDE', 'STRIDE threat model')}>
        <Table cols={[{ key: 't', label: L('التهديد', 'Threat') }, { key: 'ar', label: L('بالعربية', 'Arabic') }, { key: 'm', label: L('الإجراء المطبّق', 'Implemented control') }]} rows={STRIDE} />
      </Panel>
      <Panel title="Content-Security-Policy"><pre dir="ltr" className="whitespace-pre-wrap break-all border border-line bg-panel2 p-2 text-[11px] text-ink2">{csp}</pre></Panel>
      <Panel title={L('سجل التدقيق المتسلسل بالتجزئة', 'Hash-chained audit log')}>
        <Table dense maxH={360} cols={[
          { key: 'seq', label: '#', num: true }, { key: 'ts', label: 'ts' }, { key: 'actor', label: L('المستخدم', 'Actor') }, { key: 'role', label: L('الدور', 'Role') },
          { key: 'action', label: L('الإجراء', 'Action') }, { key: 'detail', label: L('التفاصيل', 'Detail'), render: (r) => <span className="inline-block max-w-[340px] truncate align-bottom" title={String(r.detail)}>{String(r.detail)}</span> },
          { key: 'hash', label: 'SHA-256', render: (r) => <span className="font-mono text-[10px]">{String(r.prev_hash).slice(0, 8)}→{String(r.hash).slice(0, 12)}</span> },
        ]} rows={audit as unknown as Record<string, unknown>[]} />
      </Panel>
    </div>
  );
}
