/** Namaa (نماء) — control-room shell. IBM Carbon Gray 100 + ISA-101. Designed & developed by Fajr Atif Alanazi. */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNamaa } from './store';
import { openDatabase } from './db/database';
import { restoreAudit, appendAudit } from './security/audit';
import { loadProtectedModel } from './security/licence';
import { login, demoSession } from './security/auth';
import { Btn, useL } from './components/ui';
import { sourceLabel, roleLabel } from './i18n';
import Overview from './views/Overview';
import Compliance from './views/Compliance';
import Irrigation from './views/Irrigation';
import Stream from './views/Stream';
import Audit from './views/Audit';
import Simulator from './views/Simulator';
import IoTHub from './views/IoTHub';
import Reports from './views/Reports';
import Security from './views/Security';
import About from './views/About';

declare const __NAMAA_BASE__: string;

const VIEWS: { key: string; code: string; ar: string; en: string; el: () => ReactNode }[] = [
  { key: 'overview', code: '01', ar: 'غرفة التحكم ومخطط الأنابيب', en: 'Control room · P&ID', el: () => <Overview /> },
  { key: 'compliance', code: '02', ar: 'بوابة المطابقة التنظيمية', en: 'Compliance gate', el: () => <Compliance /> },
  { key: 'irrigation', code: '03', ar: 'الري الدقيق والأولويات', en: 'Precision irrigation', el: () => <Irrigation /> },
  { key: 'stream', code: '04', ar: 'ضخ البيانات الحية', en: 'Live database feed', el: () => <Stream /> },
  { key: 'audit', code: '05', ar: 'تدقيق التدريب ٨٠/٢٠', en: 'AI 80/20 audit', el: () => <Audit /> },
  { key: 'simulator', code: '06', ar: 'محاكاة الأتمتة', en: 'Automation simulator', el: () => <Simulator /> },
  { key: 'iot', code: '07', ar: 'الهاردوير والحساسات', en: 'Hardware & IoT hub', el: () => <IoTHub /> },
  { key: 'reports', code: '08', ar: 'تقارير الورديات', en: 'Shift reports', el: () => <Reports /> },
  { key: 'security', code: '09', ar: 'الأمن السيبراني والحماية', en: 'Security & IP', el: () => <Security /> },
  { key: 'about', code: '10', ar: 'عن نماء والمصادر', en: 'About & sources', el: () => <About /> },
];

function LangToggle() {
  const { lang, set } = useNamaa();
  const seg = (code: 'ar' | 'en', label: string) => (
    <button onClick={() => set({ lang: code })} aria-pressed={lang === code}
      className={`min-h-[32px] px-3 text-xs font-medium ${lang === code ? 'bg-[#393939] text-ink' : 'text-ink3 hover:text-ink'}`}>{label}</button>
  );
  return <div className="flex items-stretch border border-line" role="group" aria-label="language">{seg('ar', 'عربي')}<span className="w-px bg-line" />{seg('en', 'EN')}</div>;
}

function Title() {
  const L = useL();
  return (
    <div className="leading-tight">
      <div className="text-[14px] font-semibold text-ink">{L('نماء — نظام التحكم الصناعي والري الذكي', 'NAMAA // INDUSTRIAL SCADA & AI CONTROL')}</div>
      <div className="font-mono text-[10px] tracking-wider text-ink3" dir="ltr">SYS // NAMAA-01</div>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const L = useL();
  const { set } = useNamaa();
  const [u, setU] = useState(''), [p, setP] = useState(''), [err, setErr] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const s = await login(u, p);
      set({ session: s }); await appendAudit(s.username, s.role, 'LOGIN', 'password login'); onDone();
    } catch (x) { setErr((x as Error).message === 'RATE_LIMIT' ? L('محاولات كثيرة — انتظري دقيقة', 'Too many attempts — wait one minute') : L('بيانات الدخول غير صحيحة', 'Invalid credentials')); }
  };
  const demo = async () => { const s = demoSession(); set({ session: s }); await appendAudit('demo', s.role, 'LOGIN', 'one-click demo access'); onDone(); };
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-md border border-line bg-panel">
        <div className="flex items-center justify-between border-b border-line px-4 py-3"><Title /><LangToggle /></div>
        <div className="p-4">
          <button onClick={demo} className="mb-4 min-h-[44px] w-full border border-accent bg-accent px-3 text-sm font-medium text-white hover:bg-[#0f62fe]">{L('دخول تجريبي فوري — مهندس عمليات', 'Instant demo access — Process Engineer')}</button>
          <form onSubmit={submit} className="space-y-2">
            <label className="block text-[11px] text-ink3">{L('اسم المستخدم', 'Username')}
              <input className="mt-1 w-full border-0 border-b border-strong bg-panel2 px-3 py-2 text-sm text-ink" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} maxLength={32} /></label>
            <label className="block text-[11px] text-ink3">{L('كلمة المرور', 'Password')}
              <input className="mt-1 w-full border-0 border-b border-strong bg-panel2 px-3 py-2 text-sm text-ink" type="password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} maxLength={64} /></label>
            {err && <p className="text-xs text-crit">◆ {err}</p>}
            <Btn type="submit">{L('دخول', 'Sign in')}</Btn>
          </form>
        </div>
        <div className="border-t border-line px-4 py-2 text-[11px] text-ink3">{L('تصميم وتطوير: فجر عاطف العنزي — جامعة الحدود الشمالية', 'Designed & developed by Fajr Atif Alanazi — Northern Border University')}</div>
      </div>
    </div>
  );
}

export default function App() {
  const L = useL();
  const st = useNamaa();
  const { lang, session, playing, speed, source, alarms, snap } = st;
  const [ready, setReady] = useState(false);
  const [bootErr, setBootErr] = useState('');
  const [view, setView] = useState(() => (location.hash.replace('#/', '') || 'overview'));

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = lang === 'ar' ? 'نماء — نظام التحكم الصناعي والري الذكي' : 'NAMAA // Industrial SCADA & AI Control';
  }, [lang]);

  useEffect(() => {
    (async () => {
      try {
        await openDatabase();
        restoreAudit();
        useNamaa.getState().loadRows('DB', 'ALL');
        setReady(true);
        const [e1, e2] = await Promise.allSettled([loadProtectedModel(`${__NAMAA_BASE__}models/engine1.enc.json`), loadProtectedModel(`${__NAMAA_BASE__}models/engine2.enc.json`)]);
        useNamaa.setState({ models: {
          e1: e1.status === 'fulfilled' ? e1.value : null, e2: e2.status === 'fulfilled' ? e2.value : null,
          error: e1.status === 'rejected' ? String((e1.reason as Error).message) : e2.status === 'rejected' ? String((e2.reason as Error).message) : null,
        } });
        useNamaa.getState().tick();
      } catch (e) { setBootErr((e as Error).message); }
    })();
    const onHash = () => setView(location.hash.replace('#/', '') || 'overview');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (bootErr) return <div className="p-6 text-crit">◆ Namaa boot error: {bootErr}</div>;
  if (!ready) return <div className="flex min-h-screen items-center justify-center bg-bg"><div className="text-center"><div className="font-mono text-xs tracking-wider text-ink3" dir="ltr">SYS // NAMAA-01</div><div className="mt-1 text-xs text-ink2">{L('تحميل قاعدة البيانات…', 'Loading database…')}</div></div></div>;
  if (!session) return <Login onDone={() => undefined} />;

  const go = (k: string) => { location.hash = `#/${k}`; setView(k); window.scrollTo({ top: 0 }); };
  const current = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
  const unacked = alarms.filter((a) => !a.acked).length;
  const hasCrit = alarms.some((a) => !a.acked && a.sev === 'CRITICAL');

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-[#161616] print:hidden" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <div className="me-auto"><Title /></div>
          <div className="flex items-stretch border border-line">
            <button disabled={source === 'HW'} onClick={() => st.set({ playing: !playing })} className={`min-h-[32px] px-3 text-xs font-medium disabled:opacity-40 ${playing ? 'bg-[#393939] text-ink' : 'bg-accent text-white'}`}>
              {playing ? L('إيقاف الضخ', 'PAUSE') : L('تشغيل الضخ', 'RUN')}</button>
            {[1, 5, 20].map((s) => <button key={s} onClick={() => st.set({ speed: s })} className={`num min-h-[32px] border-s border-line px-2.5 text-xs ${speed === s ? 'bg-[#393939] text-ink' : 'text-ink3 hover:text-ink'}`}>{s}×</button>)}
          </div>
          <span className="border border-line px-2 py-1.5 text-[11px] text-ink2">{sourceLabel(lang, source)}</span>
          <span className="num hidden border border-line px-2 py-1.5 text-[11px] text-ink2 md:inline" dir="ltr">{snap?.ts ?? '—'}</span>
          <button onClick={() => go('overview')} className={`min-h-[32px] border px-2.5 text-[11px] font-medium ${unacked ? (hasCrit ? 'border-crit text-crit' : 'border-warn text-warn') : 'border-line text-ink3'}`}>
            {L('الإنذارات', 'ALARMS')} <span className="num">{unacked}</span></button>
          <LangToggle />
          <button className="min-h-[32px] border border-line px-2.5 text-[11px] text-ink2 hover:text-ink" onClick={() => { st.audit('LOGOUT', ''); st.set({ session: null, playing: false }); }}>{L('خروج', 'SIGN OUT')}</button>
        </div>
      </header>
      <div className="flex">
        <nav className="sticky top-[57px] hidden h-[calc(100vh-57px)] w-60 shrink-0 overflow-y-auto border-e border-line bg-[#161616] lg:block print:hidden">
          {VIEWS.map((v) => (
            <button key={v.key} onClick={() => go(v.key)} className={`flex w-full items-center gap-3 border-s-[3px] px-3 py-2.5 text-start text-[13px] ${view === v.key ? 'border-accent bg-[#262626] text-ink' : 'border-transparent text-ink2 hover:bg-[#262626] hover:text-ink'}`}>
              <span className="num w-5 text-[11px] text-ink3">{v.code}</span>{L(v.ar, v.en)}
            </button>
          ))}
          <div className="mt-4 border-t border-line px-3 pt-3 text-[11px] leading-relaxed text-ink3">
            <div className="text-ink2">{session.displayName}</div><div>{roleLabel(lang, session.role)}</div>
            <div className="mt-3">{L('تصميم وتطوير', 'Designed & developed by')}</div><div className="text-ink2">{L('فجر عاطف العنزي', 'Fajr Atif Alanazi')}</div>
            <div>{L('جامعة الحدود الشمالية — مركز أبحاث التعدين', 'NBU — Mining Research Center')}</div>
          </div>
        </nav>
        <main className="min-w-0 flex-1 p-3 pb-24 lg:pb-6">
          <div className="mb-3 flex items-baseline gap-2 border-b border-line pb-2"><span className="num text-xs text-ink3">{current.code}</span><h1 className="text-lg font-medium text-ink">{L(current.ar, current.en)}</h1></div>
          {current.el()}
        </main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t border-line bg-[#161616] lg:hidden print:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {VIEWS.map((v) => (
          <button key={v.key} onClick={() => go(v.key)} className={`flex min-w-[132px] flex-col items-center gap-0.5 border-t-[3px] px-2 py-2 text-[10px] ${view === v.key ? 'border-accent text-ink' : 'border-transparent text-ink3'}`}>
            <span className="num">{v.code}</span><span className="whitespace-nowrap">{L(v.ar, v.en)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
