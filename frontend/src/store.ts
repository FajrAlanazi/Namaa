/**
 * Namaa — live plant state, data pumping engine and digital-twin simulation (zustand store).
 * Data path per tick: source row (SQLite / CSV / ESP32) → disturbances → bounds validation → Engine 1 →
 * valves & mass balance → Engine 2 per plot → priority allocation → alarms, audit, history.
 */
import { create } from 'zustand';
import type { SqlValue } from 'sql.js';
import { query, type Row } from './db/database';
import {
  S, sar, gateLabel, engine1Features, engine2Features, ecFromCations, flocculantDelta, turbidityRemoval, waterRecovery,
  stageName, type FlocKey, type WaterReading, type ClimateDay, clamp, EQ,
} from './engine/physics';
import { predict, type NamaaModel } from './engine/inference';
import { decide, optimiseDose, dilutionFraction, allocate, PLANT, type GateClass } from './engine/controller';
import { validateReading } from './security/validation';
import { appendAudit } from './security/audit';
import type { Session } from './security/auth';

export type Lang = 'ar' | 'en';
export type Source = 'DB' | 'CSV' | 'HW';
export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export interface Alarm { id: number; ts: string; sev: Severity; code: string; ar: string; en: string; acked: boolean; active: boolean }
export interface Disturbances { surge: number; salinity: number; heat: number; flaxStress: number; ph: number }
export interface Valves { V201: boolean; V202: boolean; V203: boolean; V204: boolean; IV1: boolean; IV2: boolean; IV3: boolean }
export interface PlotState {
  id: number; cropId: number; sm: number; ndvi: number; et0: number; kc: number; etc: number; dr: number; taw: number; raw: number;
  stress: number; grossAI: number; grossPhysics: number; demand_m3: number; allocated_m3: number; stage: string; das: number;
  durationMin: number; delivered_today_m3: number;
}
export interface Snapshot {
  ts: string; episode: string; source: Source; floc: FlocKey; dose: number; doseRecommended: number; doseFeasible: boolean;
  flow: number; feedTurb: number; water: WaterReading & { k: number; sar: number }; climate: ClimateDay & { airT: number };
  probs: number[] | null; rule: GateClass; final: GateClass; ml: GateClass | null; confidence: number; disagree: boolean;
  recovery: number; recovered_m3h: number; flocKgH: number; dilution: number; valid: boolean; issues: string[];
}
export interface HistPoint { ts: string; na: number; ec: number; turb: number; ph: number; sar: number; final: GateClass; tk301: number; tk302: number; tk101: number; et0: number }
export interface Totals {
  ticks: number; recovered: number; toIrrigation: number; toMining: number; recirculated: number;
  flocKg: Record<FlocKey, number>; decisions: [number, number, number]; plotWater: Record<number, number>;
  started: string; disagreements: number; rejected: number;
}

const emptyTotals = (): Totals => ({
  ticks: 0, recovered: 0, toIrrigation: 0, toMining: 0, recirculated: 0, flocKg: { F1: 0, F2: 0, MF5250: 0 },
  decisions: [0, 0, 0], plotWater: { 1: 0, 2: 0, 3: 0 }, started: new Date().toISOString(), disagreements: 0, rejected: 0,
});

interface State {
  lang: Lang; theme: 'dark' | 'light'; session: Session | null;
  models: { e1: NamaaModel | null; e2: NamaaModel | null; error: string | null };
  rows: Row[]; source: Source; cursor: number; playing: boolean; speed: number; episodeFilter: string; lastSql: { sql: string; params: SqlValue[] };
  control: 'AUTO' | 'MANUAL'; manualValves: Valves; flocOverride: 'AUTO' | FlocKey; doseMode: 'AI' | 'FIXED'; fixedDose: number;
  dist: Disturbances; valves: Valves; tanks: { tk101: number; tk301: number; tk302: number };
  snap: Snapshot | null; plots: PlotState[]; history: HistPoint[]; alarms: Alarm[]; totals: Totals;
  feedLog: { id: number; ts: string; episode: string; na: number; ec: number; turb: number; ph: number; decision: GateClass; source: Source }[];
  hwLog: { ts: string; dir: 'in' | 'out' | 'err'; text: string }[];
  set: (p: Partial<State>) => void;
  loadRows: (src?: Source, episode?: string) => void;
  tick: () => void;
  ingestPacket: (p: Record<string, unknown>) => void;
  ack: (id: number) => void; ackAll: () => void;
  resetTotals: () => void;
  audit: (action: string, detail: string) => void;
}

let alarmSeq = 1;
let recircBuffer = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const lastDayAllocated: { day: string } = { day: '' };

const num = (v: SqlValue | undefined, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : v != null && Number.isFinite(Number(v)) ? Number(v) : d);

function raise(alarms: Alarm[], code: string, sev: Severity, ar: string, en: string, ts: string): Alarm[] {
  const existing = alarms.find((a) => a.code === code && a.active);
  if (existing) return alarms;
  return [{ id: alarmSeq++, ts, sev, code, ar, en, acked: false, active: true }, ...alarms].slice(0, 200);
}
function clear(alarms: Alarm[], code: string): Alarm[] {
  return alarms.some((a) => a.code === code && a.active) ? alarms.map((a) => (a.code === code ? { ...a, active: false } : a)) : alarms;
}

export const useNamaa = create<State>((set, get) => ({
  lang: 'ar', theme: 'dark', session: null,
  models: { e1: null, e2: null, error: null },
  rows: [], source: 'DB', cursor: 0, playing: false, speed: 1, episodeFilter: 'ALL', lastSql: { sql: '', params: [] },
  control: 'AUTO', manualValves: { V201: false, V202: false, V203: true, V204: false, IV1: false, IV2: false, IV3: false },
  flocOverride: 'AUTO', doseMode: 'AI', fixedDose: 550,
  dist: { surge: 1, salinity: 0, heat: 0, flaxStress: 0, ph: 0 },
  valves: { V201: false, V202: false, V203: false, V204: false, IV1: false, IV2: false, IV3: false },
  tanks: { tk101: 120, tk301: 320, tk302: 180 },
  snap: null, plots: [], history: [], alarms: [], totals: emptyTotals(), feedLog: [], hwLog: [],

  set: (p) => {
    set(p);
    if ('playing' in p || 'speed' in p) schedule();
  },

  loadRows: (src, episode) => {
    const source = src ?? get().source;
    const ep = episode ?? get().episodeFilter;
    const table = source === 'CSV' ? 'uploaded_stream' : 'sensor_stream';
    const sql = ep === 'ALL' ? `SELECT * FROM ${table} ORDER BY id LIMIT ?` : `SELECT * FROM ${table} WHERE episode = ? ORDER BY id LIMIT ?`;
    const params: SqlValue[] = ep === 'ALL' ? [5000] : [ep, 5000];
    const rows = source === 'HW' ? [] : query(sql, params);
    set({ rows, source, episodeFilter: ep, cursor: 0, lastSql: { sql, params } });
  },

  tick: () => {
    const st = get();
    if (st.source === 'HW' || !st.rows.length) return;
    const row = st.rows[st.cursor % st.rows.length];
    set({ cursor: (st.cursor + 1) % st.rows.length });
    process(rowToInput(row, st.source));
  },

  ingestPacket: (p) => {
    const w = (p.water ?? {}) as Record<string, number>;
    const c = (p.climate ?? {}) as Record<string, number>;
    const soil = (p.soil ?? {}) as Record<string, number>;
    const nd = (p.ndvi ?? {}) as Record<string, number>;
    const prev = get().snap;
    const input: Input = {
      id: Date.now(), ts: typeof p.ts === 'string' ? p.ts.slice(0, 32) : new Date().toISOString().slice(0, 16).replace('T', ' '),
      episode: 'LIVE_HARDWARE', floc: (['F1', 'F2', 'MF5250'].includes(String(p.flocculant)) ? p.flocculant : prev?.floc ?? 'F1') as FlocKey,
      dose: num(p.dose as number, prev?.dose ?? 550), flow: num(p.flow as number, prev?.flow ?? 50), feedTurb: num(p.feed_turb as number, prev?.feedTurb ?? 420),
      na: num(w.na, NaN), ca: num(w.ca, NaN), mg: num(w.mg, NaN), k: num(w.k, 8), ec: num(w.ec, NaN), tds: num(w.tds, NaN), ph: num(w.ph, NaN), turb: num(w.turb, NaN),
      tmax: num(c.tmax, prev?.climate.tmax ?? 25), tmin: num(c.tmin, prev?.climate.tmin ?? 12), rh: num(c.rh, prev?.climate.rh ?? 35),
      u2: num(c.u2, prev?.climate.u2 ?? 2.5), rs: num(c.rs, prev?.climate.rs ?? 18), rain: num(c.rain, 0), airT: num(c.t, prev?.climate.airT ?? 22),
      doy: num(c.doy, dayOfYear(new Date())),
      sm: [num(soil.p1, 16), num(soil.p2, 16), num(soil.p3, 16)], ndvi: [num(nd.p1, 0.6), num(nd.p2, 0.6), num(nd.p3, 0.5)],
      source: 'HW',
    };
    process(input);
  },

  ack: (id) => { set({ alarms: get().alarms.map((a) => (a.id === id ? { ...a, acked: true } : a)) }); get().audit('ALARM_ACK', `alarm #${id}`); },
  ackAll: () => { set({ alarms: get().alarms.map((a) => ({ ...a, acked: true })) }); get().audit('ALARM_ACK_ALL', 'all alarms acknowledged'); },
  resetTotals: () => set({ totals: emptyTotals() }),
  audit: (action, detail) => {
    const s = get().session;
    void appendAudit(s?.username ?? 'system', s?.role ?? 'SYSTEM', action, detail);
  },
}));

function dayOfYear(d: Date) {
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
}

function schedule() {
  if (timer) clearInterval(timer);
  const { playing, speed } = useNamaa.getState();
  if (playing) timer = setInterval(() => useNamaa.getState().tick(), Math.max(40, 1000 / speed));
}

interface Input {
  id: number; ts: string; episode: string; floc: FlocKey; dose: number; flow: number; feedTurb: number;
  na: number; ca: number; mg: number; k: number; ec: number; tds: number; ph: number; turb: number;
  tmax: number; tmin: number; rh: number; u2: number; rs: number; rain: number; airT: number; doy: number;
  sm: number[]; ndvi: number[]; source: Source;
}

function rowToInput(r: Row, source: Source): Input {
  return {
    id: num(r.id), ts: String(r.ts ?? ''), episode: String(r.episode ?? 'UPLOAD'), floc: (String(r.flocculant ?? 'F1') as FlocKey) in S.flocculants ? (String(r.flocculant ?? 'F1') as FlocKey) : 'F1',
    dose: num(r.dose_g_tds, 550), flow: num(r.flow_m3h, 50), feedTurb: num(r.feed_turbidity_ntu, 420),
    na: num(r.na_mgL), ca: num(r.ca_mgL), mg: num(r.mg_mgL), k: num(r.k_mgL, 8), ec: num(r.ec_dSm), tds: num(r.tds_mgL), ph: num(r.ph), turb: num(r.turbidity_ntu),
    tmax: num(r.tmax_c, 25), tmin: num(r.tmin_c, 12), rh: num(r.rh_mean_pct, 35), u2: num(r.u2_ms, 2.5), rs: num(r.rs_mj_m2, 18), rain: num(r.rain_mm, 0),
    airT: num(r.air_temp_c, 20), doy: num(r.doy, 300),
    sm: [num(r.sm_p1_pct, 16), num(r.sm_p2_pct, 16), num(r.sm_p3_pct, 16)], ndvi: [num(r.ndvi_p1, 0.6), num(r.ndvi_p2, 0.6), num(r.ndvi_p3, 0.5)],
    source,
  };
}

function process(inp: Input) {
  const st = useNamaa.getState();
  const d = st.dist;
  const ts = inp.ts;
  let alarms = st.alarms;

  // ---------- 1. operator / scenario disturbances
  const floc: FlocKey = st.flocOverride === 'AUTO' ? inp.floc : st.flocOverride;
  const flow = inp.flow * d.surge;
  const feedTurb = inp.feedTurb * d.surge * d.surge;
  const rec = optimiseDose(floc, feedTurb);
  const dose = st.doseMode === 'AI' ? rec.dose : st.fixedDose;
  // re-base the measured chemistry onto the selected flocculant (lab Na increment) and add disturbances
  const dRow = flocculantDelta(inp.floc), dNew = flocculantDelta(floc);
  const na = Math.max(0, inp.na - dRow.na + dNew.na + d.salinity);
  const ca = Math.max(0.5, inp.ca - dRow.ca + dNew.ca);
  const mg = Math.max(0, inp.mg - dRow.mg + dNew.mg);
  const k = Math.max(0, inp.k);
  const ecShift = ecFromCations(na, ca, mg, k) - ecFromCations(inp.na, inp.ca, inp.mg, inp.k);
  const ec = Math.max(0.01, inp.ec + ecShift);
  const tds = Math.max(1, inp.tds + 640 * ecShift);
  const ph = inp.ph - dRow.ph + dNew.ph + d.ph;
  const expectedRowTurb = inp.feedTurb * (1 - turbidityRemoval(inp.floc, inp.dose));
  const noise = inp.source === 'HW' ? 1 : clamp(inp.turb / Math.max(expectedRowTurb, 1e-3), 0.5, 2);
  const turb = inp.source === 'HW' && st.flocOverride === 'AUTO' && st.doseMode === 'FIXED'
    ? Math.max(0.05, inp.turb * d.surge * d.surge)
    : Math.max(0.05, feedTurb * (1 - turbidityRemoval(floc, dose)) * noise);
  const water = { na, ca, mg, k, ec, tds, ph, turb, sar: sar(na, ca, mg) };
  const climate = { tmax: inp.tmax + d.heat, tmin: inp.tmin + 0.6 * d.heat, rh: clamp(inp.rh * (1 - 0.02 * d.heat), 3, 100), u2: inp.u2, rs: inp.rs, rain: inp.rain, doy: inp.doy, airT: inp.airT + d.heat };
  const sm = [inp.sm[0] - d.flaxStress, inp.sm[1], inp.sm[2]];
  const ndvi = [inp.ndvi[0] - 0.02 * d.flaxStress, inp.ndvi[1], inp.ndvi[2]];

  // ---------- 2. spoofing / physical-bounds defence
  const v = validateReading({ na, ca, mg, k, ec, tds, ph, turb, flow, feedTurb, dose, tmax: climate.tmax, tmin: climate.tmin, rh: climate.rh, u2: climate.u2, rs: climate.rs, rain: climate.rain, sm1: sm[0], sm2: sm[1], sm3: sm[2], ndvi1: ndvi[0], ndvi2: ndvi[1], ndvi3: ndvi[2] });
  const totals = { ...st.totals, flocKg: { ...st.totals.flocKg }, decisions: [...st.totals.decisions] as [number, number, number], plotWater: { ...st.totals.plotWater } };
  totals.ticks++;

  // ---------- 3. Engine 1 (dual channel)
  const wr: WaterReading = { na, ca, mg, ec, tds, ph, turb };
  const rule = gateLabel(wr);
  let probs: number[] | null = null;
  if (v.ok && st.models.e1) probs = predict(st.models.e1, engine1Features(wr));
  const dec = v.ok ? decide(probs, rule) : { final: 2 as GateClass, ml: null, confidence: 0, disagree: false };
  if (!v.ok) {
    totals.rejected++;
    alarms = raise(alarms, 'SENSOR_INVALID', 'CRITICAL', `قراءة حساس مرفوضة (حماية من التزييف): ${v.issues[0]}`, `Sensor reading rejected (spoofing defence): ${v.issues[0]}`, ts);
  } else alarms = clear(alarms, 'SENSOR_INVALID');
  if (dec.disagree) {
    totals.disagreements++;
    alarms = raise(alarms, 'AI_RULE_DISAGREE', 'HIGH', 'اختلاف بين نموذج الذكاء الاصطناعي وقواعد الوزارة والفاو — طُبِّق القرار الأكثر تحفّظاً', 'AI model and MEWA/FAO rule disagree — conservative decision applied', ts);
  } else alarms = clear(alarms, 'AI_RULE_DISAGREE');

  // ---------- 4. valves
  const dil = dilutionFraction(ec);
  const auto: Valves = { ...st.valves, V201: dec.final === 0, V202: dec.final === 1, V203: dec.final === 2, V204: dil > 0 && dec.final !== 2 };
  const valves = st.control === 'AUTO' ? auto : { ...st.valves, ...pick(st.manualValves, ['V201', 'V202', 'V203', 'V204']) };

  // ---------- 5. mass balance (1 tick = 1 plant hour)
  const solidsTH = (flow * PLANT.solidsGL) / 1000;
  const waterIn = flow * (1 - PLANT.solidsGL / 1000 / PLANT.solidsDensity);
  const recovery = waterRecovery(floc, dose);
  const recovered = waterIn * recovery;
  const flocKgH = (dose * solidsTH) / 1000;
  totals.flocKg[floc] += flocKgH;
  totals.recovered += recovered;
  totals.decisions[dec.final]++;
  const tanks = { ...st.tanks };
  const openRoutes = [valves.V201, valves.V202, valves.V203].filter(Boolean).length;
  const share = recovered / Math.max(1, openRoutes);
  if (valves.V201) { tanks.tk301 += share; totals.toIrrigation += share; }
  if (valves.V202) { tanks.tk302 += share; totals.toMining += share; }
  if (valves.V203 || openRoutes === 0) totals.recirculated += share;
  // TK-101 = slurry hold-up (residence ∝ feed flow) + recirculated water waiting to be re-dosed (drains 20 m³/h)
  recircBuffer = valves.V203 ? Math.min(PLANT.tk101, recircBuffer + share) : Math.max(0, recircBuffer - 20);
  tanks.tk101 = Math.min(PLANT.tk101, 0.45 * PLANT.tk101 * (flow / 50) + recircBuffer);
  // Clean reservoir full → surplus irrigation-grade water overflows to process water (closed-loop mining reuse)
  const overflow = Math.max(0, tanks.tk301 - PLANT.tk301);
  if (overflow > 0) { tanks.tk301 = PLANT.tk301; tanks.tk302 += overflow; totals.toMining += overflow; totals.toIrrigation -= overflow; }
  tanks.tk302 = Math.max(0, Math.min(PLANT.tk302, tanks.tk302 - PLANT.miningDemand));

  // ---------- 6. Engine 2 + priority allocation
  const cd: ClimateDay = climate;
  const hour = Number(ts.slice(11, 13)) || 0;
  const plots: PlotState[] = S.plots.map((p, i) => {
    const das = (((cd.doy - p.planting_doy) % 365) + 365) % 365;
    const smI = clamp(sm[i], 0, 60), ndI = clamp(ndvi[i], 0, 1);
    const fe = engine2Features(cd, p.crop_id, smI, ndI, das);
    const ai = st.models.e2 ? clamp(predict(st.models.e2, fe.x)[0], 0, S.drip.max_gross_mm_day) : fe.req.gross;
    const prev = st.plots.find((q) => q.id === p.id);
    return {
      id: p.id, cropId: p.crop_id, sm: smI, ndvi: ndI, et0: fe.et0, kc: fe.kc, etc: fe.req.etc, dr: fe.req.dr, taw: fe.req.taw, raw: fe.req.raw,
      stress: fe.req.stress, grossAI: ai, grossPhysics: fe.req.gross, demand_m3: (ai * p.area_m2) / 1000, allocated_m3: prev?.allocated_m3 ?? 0,
      stage: stageName(p.crop_id, das), das, durationMin: (ai / S.drip.application_rate_mm_h) * 60, delivered_today_m3: prev?.delivered_today_m3 ?? 0,
    };
  });
  const day = ts.slice(0, 10);
  const startHour = Number(S.drip.start_time.slice(0, 2));
  if (hour === startHour && lastDayAllocated.day !== day) {
    lastDayAllocated.day = day;
    const avail = tanks.tk301 * (1 - PLANT.reserveFrac);
    const alloc = allocate(plots.map((p) => ({ id: p.id, priority: S.plots[p.id - 1].priority, demand_m3: p.demand_m3, dr: p.dr, taw: p.taw })), avail);
    let used = 0;
    plots.forEach((p) => { p.allocated_m3 = alloc[p.id]; p.delivered_today_m3 = alloc[p.id]; used += alloc[p.id]; totals.plotWater[p.id] += alloc[p.id]; });
    tanks.tk301 = Math.max(0, tanks.tk301 - used);
    const short = plots.filter((p) => p.allocated_m3 < p.demand_m3 - 0.01);
    if (short.length) alarms = raise(alarms, 'WATER_SHORTFALL', 'MEDIUM', `عجز مياه ري: ${short.map((p) => 'القطعة ' + p.id).join('، ')} — القطعة 1 (الكتان) خُدمت أولاً`, `Irrigation shortfall: ${short.map((p) => 'Plot ' + p.id).join(', ')} — Plot 1 (flax) served first`, ts);
    else alarms = clear(alarms, 'WATER_SHORTFALL');
    useNamaa.getState().audit('IRRIGATION_ALLOCATION', plots.map((p) => `P${p.id}=${p.allocated_m3.toFixed(2)}m3/${p.demand_m3.toFixed(2)}`).join(' '));
  }
  const irrOpen = (i: number) => hour >= startHour && hour < startHour + Math.ceil(plots[i].durationMin / 60) && plots[i].allocated_m3 > 0;
  if (st.control === 'AUTO') { valves.IV1 = irrOpen(0); valves.IV2 = irrOpen(1); valves.IV3 = irrOpen(2); }
  else Object.assign(valves, pick(st.manualValves, ['IV1', 'IV2', 'IV3']));

  // ---------- 7. process alarms
  const L = S.irrigation;
  alarms = turb > L.turbidity_max.value ? raise(alarms, 'TURB_HIGH', 'HIGH', `العكارة ${turb.toFixed(1)} وحدة تتجاوز الحد التنظيمي 5 وحدات — رُفعت جرعة المخثّر الحيوي`, `Turbidity ${turb.toFixed(1)} NTU above 5 NTU — bio-dose raised`, ts) : clear(alarms, 'TURB_HIGH');
  alarms = ec > L.ec_max.value ? raise(alarms, 'SALINITY_HIGH', 'HIGH', `الموصلية الكهربائية ${ec.toFixed(2)} دسي سيمنز/م تتجاوز الحد — خلط ${(dil * 100).toFixed(0)}% ماء تعويض أو التوجيه لإعادة الاستخدام التعديني`, `Salinity EC ${ec.toFixed(2)} dS/m — blend ${(dil * 100).toFixed(0)}% make-up or route to mining`, ts) : clear(alarms, 'SALINITY_HIGH');
  alarms = ph < S.process.ph_min.value || ph > S.process.ph_max.value ? raise(alarms, 'PH_EXCURSION', 'CRITICAL', `انحراف الأس الهيدروجيني إلى ${ph.toFixed(2)} — إعادة تدوير إلزامية`, `pH excursion ${ph.toFixed(2)} — mandatory recirculation`, ts) : clear(alarms, 'PH_EXCURSION');
  alarms = floc === 'MF5250' ? raise(alarms, 'CHEMICAL_FLOC', 'LOW', 'المخثّر الكيميائي (بولي أكريلاميد) قيد التشغيل — صوديوم مرتفع وغير قابل للتحلل الحيوي', 'Chemical MF5250 in service — high Na, non-biodegradable', ts) : clear(alarms, 'CHEMICAL_FLOC');
  alarms = !rec.feasible ? raise(alarms, 'DOSE_LIMIT', 'MEDIUM', `الجرعة القصوى ${S.flocculants[floc].dose_max} غ/طن جاف لا تكفي لعكارة التغذية — يوصى بالتحويل إلى المخثّر ف1 أو خفض التدفق`, `Max dose ${S.flocculants[floc].dose_max} g/tds insufficient for feed turbidity — switch to F1 or reduce flow`, ts) : clear(alarms, 'DOSE_LIMIT');
  alarms = plots[0].et0 > 10 ? raise(alarms, 'HEATWAVE', 'MEDIUM', `موجة حر: التبخر-نتح المرجعي ${plots[0].et0.toFixed(1)} مم/يوم`, `Heatwave: ET₀ = ${plots[0].et0.toFixed(1)} mm/day`, ts) : clear(alarms, 'HEATWAVE');
  alarms = plots[0].stress > 0.25 ? raise(alarms, 'FLAX_STRESS', 'HIGH', `إجهاد مائي طيفي في قطعة الكتان (مؤشر الغطاء النباتي ${plots[0].ndvi.toFixed(2)})`, `Spectral water stress on flax plot (NDVI ${plots[0].ndvi.toFixed(2)})`, ts) : clear(alarms, 'FLAX_STRESS');
  alarms = tanks.tk301 < 40 && totals.ticks > 24 ? raise(alarms, 'TK301_LOW', 'MEDIUM', 'منسوب الخزان النظيف منخفض', 'Clean reservoir TK-301 level low', ts) : clear(alarms, 'TK301_LOW');

  const snap: Snapshot = {
    ts, episode: inp.episode, source: inp.source, floc, dose, doseRecommended: rec.dose, doseFeasible: rec.feasible, flow, feedTurb, water, climate,
    probs, rule, final: dec.final, ml: dec.ml, confidence: dec.confidence, disagree: dec.disagree, recovery, recovered_m3h: recovered, flocKgH,
    dilution: dil, valid: v.ok, issues: v.issues,
  };
  const hp: HistPoint = { ts, na, ec, turb, ph, sar: water.sar, final: dec.final, tk301: tanks.tk301, tk302: tanks.tk302, tk101: tanks.tk101, et0: plots[0].et0 };
  useNamaa.setState({
    snap, plots, valves, tanks, alarms, totals,
    history: [...st.history, hp].slice(-240),
    feedLog: [{ id: inp.id, ts, episode: inp.episode, na, ec, turb, ph, decision: dec.final, source: inp.source }, ...st.feedLog].slice(0, 60),
  });
  if (st.snap && st.snap.final !== dec.final) st.audit('ROUTE_CHANGE', `${['IRRIGATION', 'MINING_REUSE', 'RECIRCULATE'][st.snap.final]} -> ${['IRRIGATION', 'MINING_REUSE', 'RECIRCULATE'][dec.final]} @${ts} Na=${na.toFixed(1)} EC=${ec.toFixed(2)} T=${turb.toFixed(2)}`);
}

function pick<T extends object, K extends keyof T>(o: T, keys: K[]): Pick<T, K> {
  const r = {} as Pick<T, K>;
  keys.forEach((k) => (r[k] = o[k]));
  return r;
}

export const fmt = (v: number | undefined | null, d = 2) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d));
export const naMeq = (na: number) => na / EQ.na;
