/** Namaa — engineering Arabic / technical English vocabulary for every state shown in the HMI. */
import type { Lang } from './store';

const T = (lang: Lang, ar: string, en: string) => (lang === 'ar' ? ar : en);

export const classLabel = (lang: Lang, c: number) =>
  [T(lang, 'ري زراعي', 'IRRIGATION'), T(lang, 'إعادة استخدام تعديني', 'MINING REUSE'), T(lang, 'إعادة تدوير', 'RECIRCULATE')][c] ?? '—';

const EPISODES: Record<string, [string, string]> = {
  NORMAL: ['تشغيل طبيعي', 'Normal operation'],
  MF5250_COMPARISON: ['مقارنة المخثّر الكيميائي', 'Chemical flocculant comparison'],
  F2_TRIAL: ['تجربة المخثّر المنقّى', 'Purified flocculant trial'],
  HEATWAVE: ['موجة حر', 'Heatwave'],
  FLAX_WATER_STRESS: ['إجهاد مائي لقطعة الكتان', 'Flax plot water stress'],
  SALINITY_SPIKE: ['ارتفاع الملوحة', 'Salinity spike'],
  TAILINGS_SURGE: ['اندفاع المخلفات', 'Tailings surge'],
  PH_EXCURSION: ['انحراف الأس الهيدروجيني', 'pH excursion'],
  LIVE_HARDWARE: ['بيانات البوابة الحية', 'Live gateway data'],
  UPLOAD: ['بيانات مرفوعة', 'Uploaded data'],
  ALL: ['كل الحالات', 'All episodes'],
};
export const episodeLabel = (lang: Lang, e: string) => (EPISODES[e] ? T(lang, ...EPISODES[e]) : e);

export const sevLabel = (lang: Lang, s: string) =>
  ({ CRITICAL: T(lang, 'حرج', 'CRITICAL'), HIGH: T(lang, 'عالٍ', 'HIGH'), MEDIUM: T(lang, 'متوسط', 'MEDIUM'), LOW: T(lang, 'منخفض', 'LOW') }[s] ?? s);

export const statusLabel = (lang: Lang, s: string) =>
  ({ OK: T(lang, 'مطابق', 'OK'), ADVISORY: T(lang, 'تحذير', 'ADVISORY'), FAIL: T(lang, 'مخالف', 'FAIL') }[s] ?? s);

export const valveState = (lang: Lang, open: boolean, recirc = false) =>
  open ? (recirc ? T(lang, 'تدوير', 'RECIRC') : T(lang, 'مفتوح', 'OPEN')) : T(lang, 'مغلق', 'CLOSED');

export const sourceLabel = (lang: Lang, s: string) =>
  ({ DB: T(lang, 'قاعدة البيانات', 'DATABASE'), CSV: T(lang, 'ملف مرفوع', 'CSV UPLOAD'), HW: T(lang, 'البوابة الحية', 'LIVE GATEWAY') }[s] ?? s);

export const stageLabel = (lang: Lang, s: string) =>
  ({ ini: T(lang, 'أولية', 'initial'), dev: T(lang, 'تطوّر', 'development'), mid: T(lang, 'منتصف الموسم', 'mid-season'), late: T(lang, 'متأخرة', 'late') }[s] ?? s);

export const roleLabel = (lang: Lang, r: string) =>
  ({ OPERATOR: T(lang, 'مشغّل', 'Operator'), ENGINEER: T(lang, 'مهندس عمليات', 'Process Engineer'), ADMIN: T(lang, 'مدير النظام', 'Administrator') }[r] ?? r);

export const flocLabel = (lang: Lang, f: string) =>
  ({ F1: T(lang, 'المخثّر الحيوي ف1', 'Bioflocculant F1'), F2: T(lang, 'المخثّر الحيوي ف2', 'Bioflocculant F2'), MF5250: T(lang, 'بولي أكريلاميد MF5250', 'Polyacrylamide MF5250') }[f] ?? f);

/** Units: engineering Arabic symbols in AR mode, SI in EN mode. */
export const U = (lang: Lang) => ({
  m3: T(lang, 'م³', 'm³'), m3h: T(lang, 'م³/س', 'm³/h'), m3d: T(lang, 'م³/يوم', 'm³/d'), L: T(lang, 'لتر', 'L'), mgL: T(lang, 'ملغم/لتر', 'mg/L'),
  mm: T(lang, 'مم', 'mm'), mmd: T(lang, 'مم/يوم', 'mm/d'), gt: T(lang, 'غ/طن جاف', 'g/tds'), kgh: T(lang, 'كغ/س', 'kg/h'), kg: T(lang, 'كغ', 'kg'),
  ntu: T(lang, 'وحدة عكارة', 'NTU'), dsm: T(lang, 'دسي سيمنز/م', 'dS/m'), c: T(lang, '°م', '°C'), pct: '%', min: T(lang, 'دقيقة', 'min'), ms: T(lang, 'م/ث', 'm/s'), mj: T(lang, 'ميغاجول/م²', 'MJ/m²'),
});
