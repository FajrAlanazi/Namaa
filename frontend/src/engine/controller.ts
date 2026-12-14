/**
 * Namaa — closed-loop control logic (patent-pending system logic, Fajr Atif Alanazi).
 * Dual-channel compliance decision, bio-dosing optimiser, dilution blend, priority irrigation allocation.
 */
import { S, turbidityRemoval, waterRecovery, type FlocKey } from './physics';

export const CLASS_KEYS = ['IRRIGATION', 'MINING_REUSE', 'RECIRCULATE'] as const;
export type GateClass = 0 | 1 | 2;

/** Dual channel: ML probabilities + deterministic MEWA/FAO rule. Disagreement → the more conservative class. */
export function decide(probs: number[] | null, rule: GateClass) {
  if (!probs) return { final: rule, ml: null as GateClass | null, confidence: 1, disagree: false };
  const ml = probs.indexOf(Math.max(...probs)) as GateClass;
  const disagree = ml !== rule;
  return { final: (disagree ? Math.max(ml, rule) : ml) as GateClass, ml, confidence: probs[ml], disagree };
}

/** Minimum dose (g/tds) inside the lab range that brings clarified turbidity ≤ target with best recovery. */
export function optimiseDose(floc: FlocKey, feedTurb: number, targetNtu = 0.7 * S.irrigation.turbidity_max.value) {
  const f = S.flocculants[floc];
  const lo = f.dose_min, hi = f.dose_max;
  let best: { dose: number; turb: number; recovery: number; feasible: boolean } | null = null;
  for (let d = lo; d <= hi + 1e-9; d += (hi - lo) / 140 || 1) {
    const turb = feedTurb * (1 - turbidityRemoval(floc, d));
    if (turb <= targetNtu) { best = { dose: d, turb, recovery: waterRecovery(floc, d), feasible: true }; break; }
  }
  if (!best) best = { dose: hi, turb: feedTurb * (1 - turbidityRemoval(floc, hi)), recovery: waterRecovery(floc, hi), feasible: false };
  // prefer the recovery optimum if it is inside the range and still meets the turbidity target
  const opt = f.dose_opt;
  const tOpt = feedTurb * (1 - turbidityRemoval(floc, opt));
  if (best.feasible && opt > best.dose && tOpt <= targetNtu && waterRecovery(floc, opt) - best.recovery > 0.005)
    best = { dose: opt, turb: tOpt, recovery: waterRecovery(floc, opt), feasible: true };
  return best;
}

/** Fraction of low-salinity make-up water needed to bring EC under 90 % of the FAO-29 limit. */
export function dilutionFraction(ec: number, ecMakeup = 0.45) {
  const target = 0.9 * S.irrigation.ec_max.value;
  if (ec <= target) return 0;
  return Math.min(1, (ec - target) / (ec - ecMakeup));
}

export interface PlotDemand { id: number; priority: number; demand_m3: number; dr: number; taw: number }
/** Strict priority: Plot 1 (flax — seed source for F1/F2) is served first in full; the rest share by deficit-weighted demand. */
export function allocate(demands: PlotDemand[], available_m3: number) {
  const out: Record<number, number> = {};
  let left = Math.max(0, available_m3);
  const sorted = [...demands].sort((a, b) => a.priority - b.priority);
  const first = sorted[0];
  out[first.id] = Math.min(first.demand_m3, left);
  left -= out[first.id];
  const rest = sorted.slice(1);
  const w = rest.map((d) => d.demand_m3 * (1 + d.dr / Math.max(d.taw, 1e-6)));
  const totalDemand = rest.reduce((a, d) => a + d.demand_m3, 0);
  if (left >= totalDemand) rest.forEach((d) => (out[d.id] = d.demand_m3));
  else {
    const wsum = w.reduce((a, b) => a + b, 0) || 1;
    rest.forEach((d, i) => (out[d.id] = Math.min(d.demand_m3, (left * w[i]) / wsum)));
  }
  return out;
}

export const PLANT = {
  solidsGL: 200,             // tailings slurry solids concentration (assumption)
  solidsDensity: 2.7,        // t/m³ phosphate tailings solids
  tk101: 300, tk301: 600, tk302: 400, // tank capacities m³
  miningDemand: 30,          // m³/h drawn by the beneficiation plant from TK-302
  reserveFrac: 0.1,          // clean reservoir reserve kept back from irrigation
};
