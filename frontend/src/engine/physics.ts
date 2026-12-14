/**
 * Namaa (نماء) — deterministic physics & regulatory logic.
 * 1:1 mirror of ml_pipeline/physics.py (verified by scripts/parity-test.mjs).
 * Author: Fajr Atif Alanazi.
 */
import STD from '../generated/standards.json';

export const S = STD as unknown as Standards;
export type FlocKey = 'F1' | 'F2' | 'MF5250';
export interface Flocculant {
  name_en: string; name_ar: string; dose_min: number; dose_max: number; dose_opt: number;
  recovery_min: number; recovery_max: number; na_mgL: number; biodegradable_pct: number; toxicity: string;
  rec_lo: number; rec_hi: number; rec_k: number; rec_dlow: number; rec_over: number; rec_over_start: number;
  turb_emax: number; turb_e0: number; turb_k: number; ca_mgL: number; mg_mgL: number; k_mgL: number; ph: number;
}
export interface Crop {
  key: string; name_en: string; name_ar: string; kc_ini: number; kc_mid: number; kc_end: number; h_m: number;
  stages: number[]; zr_m: number; p: number; ndvi_ref: number;
}
export interface Plot { id: number; crop_id: number; area_m2: number; priority: number; planting_doy: number }
type Lim = Record<string, { value: number; source: string }>;
export interface Standards {
  sources: Record<string, string>; irrigation: Lim; process: Lim;
  fao29_table1: Record<string, { unit: string; none: string; slight: string; severe: string }>;
  fao29_table2: Record<string, string>; fao29_infiltration: number[][];
  mewa: Record<string, Record<string, string>>;
  mining: Record<string, number>; flocculants: Record<FlocKey, Flocculant>; flaxseed: Record<string, number | string>;
  site: { name: string; lat_deg: number; lon_deg: number; elev_m: number };
  soil: { theta_fc: number; theta_wp: number; texture: string };
  drip: { efficiency: number; max_gross_mm_day: number; application_rate_mm_h: number; start_time: string; deficit_recovery_fraction: number };
  crops: Record<string, Crop>; plots: Plot[]; classes: string[];
  engine1_features: string[]; engine2_features: string[]; raw_water_na: number;
  soil_probe_calibration: { slope: number; intercept: number; r2: number; source: string };
}

export const EQ = { na: 22.99, ca: 20.04, mg: 12.15, k: 39.1 };

// ------------------------------------------------------------------ water chemistry
export const sar = (na: number, ca: number, mg: number) =>
  (na / EQ.na) / Math.sqrt(Math.max((ca / EQ.ca + mg / EQ.mg) / 2, 1e-6));
export const ecFromCations = (na: number, ca: number, mg: number, k: number) =>
  (na / EQ.na + ca / EQ.ca + mg / EQ.mg + k / EQ.k) / 10;
export const tdsFromEc = (ec: number) => 640 * ec;

export function infilSevereThreshold(s: number): number {
  for (const [lo, hi, , severe] of S.fao29_infiltration) if (s >= lo && s < hi) return severe;
  return S.fao29_infiltration[S.fao29_infiltration.length - 1][3];
}

export interface WaterReading { na: number; ca: number; mg: number; ec: number; tds: number; ph: number; turb: number }

export function margins(r: WaterReading) {
  const L = S.irrigation, P = S.process;
  const s = sar(r.na, r.ca, r.mg);
  return {
    m_turb_irr: (L.turbidity_max.value - r.turb) / L.turbidity_max.value,
    m_turb_proc: (P.turbidity_max.value - r.turb) / P.turbidity_max.value,
    m_ph_low: r.ph - L.ph_min.value,
    m_ph_high: L.ph_max.value - r.ph,
    m_ph_proc: Math.min(r.ph - P.ph_min.value, P.ph_max.value - r.ph),
    m_tds_irr: (L.tds_max.value - r.tds) / L.tds_max.value,
    m_tds_proc: (P.tds_max.value - r.tds) / P.tds_max.value,
    m_ec: (L.ec_max.value - r.ec) / L.ec_max.value,
    m_sar: (L.sar_max.value - s) / L.sar_max.value,
    m_infil: r.ec - infilSevereThreshold(s),
  };
}

/** Deterministic rule channel: 0 IRRIGATION, 1 MINING_REUSE, 2 RECIRCULATE. */
export function gateLabel(r: WaterReading): 0 | 1 | 2 {
  const s = sar(r.na, r.ca, r.mg);
  const L = S.irrigation;
  const irr = r.ph >= L.ph_min.value && r.ph <= L.ph_max.value && r.turb <= L.turbidity_max.value &&
    r.tds <= L.tds_max.value && r.ec <= L.ec_max.value && s <= L.sar_max.value && !(r.ec < infilSevereThreshold(s));
  if (irr) return 0;
  const P = S.process;
  if (r.ph >= P.ph_min.value && r.ph <= P.ph_max.value && r.turb <= P.turbidity_max.value && r.tds <= P.tds_max.value) return 1;
  return 2;
}

export type ParamStatus = 'OK' | 'ADVISORY' | 'FAIL';
export interface ParamCheck { key: string; value: number; unit: string; limit: string; status: ParamStatus; source: string }

/** Per-parameter compliance detail for the UI (MEWA ∩ FAO-29, with FAO slight-to-moderate advisories). */
export function complianceDetail(r: WaterReading): ParamCheck[] {
  const L = S.irrigation;
  const s = sar(r.na, r.ca, r.mg);
  const naMeq = r.na / EQ.na;
  const st = (fail: boolean, adv: boolean): ParamStatus => (fail ? 'FAIL' : adv ? 'ADVISORY' : 'OK');
  const infSev = infilSevereThreshold(s);
  const infNone = (S.fao29_infiltration.find(([lo, hi]) => s >= lo && s < hi) ?? S.fao29_infiltration[4])[2];
  return [
    { key: 'pH', value: r.ph, unit: '', limit: `${L.ph_min.value} – ${L.ph_max.value}`, status: st(r.ph < L.ph_min.value || r.ph > L.ph_max.value, false), source: 'MEWA 2025 ∩ FAO-29' },
    { key: 'Turbidity', value: r.turb, unit: 'NTU', limit: `≤ ${L.turbidity_max.value}`, status: st(r.turb > L.turbidity_max.value, r.turb > 0.7 * L.turbidity_max.value), source: 'MEWA 2025 (tertiary)' },
    { key: 'TDS', value: r.tds, unit: 'mg/L', limit: `≤ ${L.tds_max.value}`, status: st(r.tds > L.tds_max.value, r.tds >= 450), source: 'FAO-29 (MEWA 2500)' },
    { key: 'EC', value: r.ec, unit: 'dS/m', limit: `≤ ${L.ec_max.value}`, status: st(r.ec > L.ec_max.value, r.ec >= 0.7), source: 'FAO-29' },
    { key: 'SAR', value: s, unit: '', limit: `≤ ${L.sar_max.value}`, status: st(s > L.sar_max.value, s >= 3), source: 'FAO-29 (surface)' },
    { key: 'Infiltration', value: r.ec, unit: 'dS/m', limit: `EC ≥ ${infSev} @SAR ${s.toFixed(1)}`, status: st(r.ec < infSev, r.ec < infNone), source: 'FAO-29 SAR×ECw' },
    { key: 'Na', value: r.na, unit: 'mg/L', limit: '< 3 meq/L (sprinkler)', status: st(false, naMeq > 3), source: 'FAO-29 (advisory)' },
    { key: 'Ca', value: r.ca, unit: 'mg/L', limit: '0 – 20 meq/L usual', status: st(false, r.ca / EQ.ca > 20), source: 'FAO-29 Table 2' },
    { key: 'Mg', value: r.mg, unit: 'mg/L', limit: '0 – 5 meq/L usual', status: st(false, r.mg / EQ.mg > 5), source: 'FAO-29 Table 2' },
  ];
}

export function engine1Features(r: WaterReading): number[] {
  const s = sar(r.na, r.ca, r.mg);
  const m = margins(r);
  const f: Record<string, number> = {
    na_mgL: r.na, ca_mgL: r.ca, mg_mgL: r.mg, ec_dSm: r.ec, tds_mgL: r.tds, ph: r.ph, turbidity_ntu: r.turb,
    sar: s, na_meq: r.na / EQ.na, camg_meq: r.ca / EQ.ca + r.mg / EQ.mg, tds_ec_ratio: r.tds / Math.max(r.ec, 1e-3), ...m,
  };
  return S.engine1_features.map((k) => f[k]);
}

// ------------------------------------------------------------------ flocculation (lab-calibrated assumption)
export function turbidityRemoval(floc: FlocKey, dose: number) {
  const f = S.flocculants[floc];
  return f.turb_emax - (f.turb_emax - f.turb_e0) * Math.exp(-Math.max(dose, 0) / f.turb_k);
}
export function waterRecovery(floc: FlocKey, dose: number) {
  const f = S.flocculants[floc];
  if (dose < f.rec_dlow) return Math.max(0.4, f.rec_lo * (0.55 + 0.45 * dose / f.rec_dlow));
  let r = f.rec_lo + (f.rec_hi - f.rec_lo) * (1 - Math.exp(-(dose - f.rec_dlow) / f.rec_k));
  r -= f.rec_over * Math.max(0, dose - f.rec_over_start);
  return r;
}
export function flocculantDelta(floc: FlocKey) {
  const f = S.flocculants[floc], b = S.flocculants.F1;
  return { na: f.na_mgL - S.raw_water_na, ca: f.ca_mgL - b.ca_mgL, mg: f.mg_mgL - b.mg_mgL, k: f.k_mgL - b.k_mgL, ph: f.ph - b.ph };
}

// ------------------------------------------------------------------ FAO-56
export const satVp = (t: number) => 0.6108 * Math.exp((17.27 * t) / (t + 237.3));
export function raMj(doy: number, latDeg = S.site.lat_deg) {
  const phi = (latDeg * Math.PI) / 180;
  const dr = 1 + 0.033 * Math.cos((2 * Math.PI * doy) / 365);
  const dec = 0.409 * Math.sin((2 * Math.PI * doy) / 365 - 1.39);
  const ws = Math.acos(Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(dec))));
  return ((24 * 60) / Math.PI) * 0.082 * dr * (ws * Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.sin(ws));
}
export const u2FromU10 = (u10: number) => (u10 * 4.87) / Math.log(67.8 * 10 - 5.42);

export function et0PM(tmax: number, tmin: number, rh: number, u2: number, rs: number, doy: number, lat = S.site.lat_deg, z = S.site.elev_m) {
  const t = (tmax + tmin) / 2;
  const p = 101.3 * Math.pow((293 - 0.0065 * z) / 293, 5.26);
  const gamma = 0.665e-3 * p;
  const es = (satVp(tmax) + satVp(tmin)) / 2;
  const ea = (rh / 100) * es;
  const delta = (4098 * satVp(t)) / Math.pow(t + 237.3, 2);
  const ra = raMj(doy, lat);
  const rso = (0.75 + 2e-5 * z) * ra;
  const rsC = Math.min(rs, rso);
  const rns = 0.77 * rsC;
  const sigma = 4.903e-9;
  const rnl = sigma * ((Math.pow(tmax + 273.16, 4) + Math.pow(tmin + 273.16, 4)) / 2) * (0.34 - 0.14 * Math.sqrt(Math.max(ea, 0))) * ((1.35 * rsC) / rso - 0.35);
  const rn = rns - rnl;
  const num = 0.408 * delta * rn + gamma * (900 / (t + 273)) * u2 * (es - ea);
  const den = delta + gamma * (1 + 0.34 * u2);
  return { et0: Math.max(0, num / den), ea, rn, ra, es };
}

export function kcForDay(cropId: number, das: number, u2 = 2, rhmin = 45) {
  const c = S.crops[String(cropId)];
  const [ini, dev, mid, late] = c.stages;
  const adj = (0.04 * (u2 - 2) - 0.004 * (rhmin - 45)) * Math.pow(c.h_m / 3, 0.3);
  const kcMid = c.kc_mid + adj;
  const kcEnd = c.kc_end < 0.45 ? c.kc_end : c.kc_end + adj;
  const total = ini + dev + mid + late;
  const d = cropId === 2 ? das % total : Math.min(das, total);
  if (d <= ini) return c.kc_ini;
  if (d <= ini + dev) return c.kc_ini + ((kcMid - c.kc_ini) * (d - ini)) / Math.max(dev, 1);
  if (d <= ini + dev + mid) return kcMid;
  return kcMid + ((kcEnd - kcMid) * (d - ini - dev - mid)) / Math.max(late, 1);
}
export const rhminFrom = (tmax: number, ea: number) => Math.max(5, Math.min(100, (100 * ea) / satVp(tmax)));
export function ndviFromKc(kc: number, cropId: number) {
  const ref = S.crops[String(cropId)].ndvi_ref;
  return Math.max(0.12, Math.min(ref, 0.12 + ((ref - 0.12) * (kc - 0.2)) / 0.95));
}
export function stageName(cropId: number, das: number): 'ini' | 'dev' | 'mid' | 'late' {
  const [ini, dev, mid] = S.crops[String(cropId)].stages;
  const total = S.crops[String(cropId)].stages.reduce((a, b) => a + b, 0);
  const d = cropId === 2 ? das % total : Math.min(das, total);
  return d <= ini ? 'ini' : d <= ini + dev ? 'dev' : d <= ini + dev + mid ? 'mid' : 'late';
}

export function irrigationRequirement(cropId: number, et0: number, kc: number, thetaPct: number, ndvi: number, rain: number) {
  const c = S.crops[String(cropId)];
  const { theta_fc: fc, theta_wp: wp } = S.soil;
  const taw = 1000 * (fc - wp) * c.zr_m;
  const raw = c.p * taw;
  const dr = Math.max(0, Math.min(taw, 1000 * (fc - thetaPct / 100) * c.zr_m));
  const etc = kc * et0;
  const ndviExp = ndviFromKc(kc, cropId); // healthy NDVI expected for this growth stage
  const stress = Math.max(0, Math.min(1, (ndviExp - ndvi) / ndviExp));
  const madTarget = 0.5 * raw * (1 - stress);
  const peff = 0.75 * rain;
  const net = Math.max(0, etc - peff + S.drip.deficit_recovery_fraction * Math.max(0, dr - madTarget));
  const gross = Math.min(S.drip.max_gross_mm_day, net / S.drip.efficiency);
  return { etc, taw, raw, dr, stress, net, gross, peff, madTarget, ndviExp };
}

export interface ClimateDay { tmax: number; tmin: number; rh: number; u2: number; rs: number; rain: number; doy: number }
export function engine2Features(cd: ClimateDay, cropId: number, thetaPct: number, ndvi: number, das: number) {
  const { et0, ea } = et0PM(cd.tmax, cd.tmin, cd.rh, cd.u2, cd.rs, cd.doy);
  const kc = kcForDay(cropId, das, cd.u2, rhminFrom(cd.tmax, ea));
  const req = irrigationRequirement(cropId, et0, kc, thetaPct, ndvi, cd.rain);
  const f: Record<string, number> = {
    tmax: cd.tmax, tmin: cd.tmin, rh_mean: cd.rh, u2: cd.u2, rs: cd.rs, doy: cd.doy, rain_mm: cd.rain, crop_id: cropId, kc,
    soil_moisture_pct: thetaPct, ndvi, et0, etc: req.etc, stress_idx: et0 * (1 - ndvi), depletion_mm: req.dr, raw_mm: req.raw,
  };
  return { x: S.engine2_features.map((k) => f[k]), et0, kc, req };
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
