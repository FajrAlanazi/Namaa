/**
 * Namaa — sensor-spoofing defence: every reading (DB row, CSV upload, ESP32 packet) passes strict
 * physical-bounds and cross-consistency checks before it can reach the AI engines or actuate a valve.
 */
import { ecFromCations } from '../engine/physics';

export const BOUNDS: Record<string, [number, number, string]> = {
  na: [0, 20000, 'mg/L'], ca: [0, 5000, 'mg/L'], mg: [0, 5000, 'mg/L'], k: [0, 2000, 'mg/L'],
  ec: [0, 30, 'dS/m'], tds: [0, 20000, 'mg/L'], ph: [0, 14, ''], turb: [0, 4000, 'NTU'],
  flow: [0, 500, 'm³/h'], feedTurb: [0, 20000, 'NTU'], dose: [0, 3000, 'g/tds'],
  tmax: [-15, 60, '°C'], tmin: [-20, 50, '°C'], rh: [0, 100, '%'], u2: [0, 40, 'm/s'], rs: [0, 40, 'MJ/m²/d'],
  rain: [0, 300, 'mm'], sm: [0, 60, '%'], ndvi: [-1, 1, ''],
};

export interface ValidationResult { ok: boolean; issues: string[] }

export function validateReading(r: Record<string, number>): ValidationResult {
  const issues: string[] = [];
  for (const [k, v] of Object.entries(r)) {
    const b = BOUNDS[k] ?? (k.startsWith('sm') ? BOUNDS.sm : k.startsWith('ndvi') ? BOUNDS.ndvi : undefined);
    if (!b) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) issues.push(`${k}: not a finite number`);
    else if (v < b[0] || v > b[1]) issues.push(`${k}=${v} outside physical range [${b[0]}, ${b[1]}] ${b[2]}`);
  }
  if ('tmax' in r && 'tmin' in r && r.tmin > r.tmax) issues.push('tmin > tmax');
  // Cross-check: conductivity must be consistent with the ISE cation sum (FAO-29 ΣCations ≈ 10·EC).
  if (['na', 'ca', 'mg', 'ec'].every((k) => k in r) && r.ec > 0.2) {
    const ecCalc = ecFromCations(r.na, r.ca, r.mg, r.k ?? 8);
    const ratio = ecCalc / r.ec;
    if (ratio < 0.5 || ratio > 2.0) issues.push(`EC/cation inconsistency (Σcations→${ecCalc.toFixed(2)} vs EC ${r.ec.toFixed(2)} dS/m) — possible spoofed/failed probe`);
  }
  if ('tds' in r && 'ec' in r && r.ec > 0.2) {
    const ratio = r.tds / r.ec;
    if (ratio < 400 || ratio > 1000) issues.push(`TDS/EC ratio ${ratio.toFixed(0)} outside 400–1000 — probe fault or spoofing`);
  }
  return { ok: issues.length === 0, issues };
}

/** Strict JSON packet parser for hardware mode (size-limited, prototype-pollution safe). */
export function parsePacket(text: string): Record<string, unknown> {
  if (text.length > 8192) throw new Error('packet too large');
  const obj = JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) throw new Error('packet must be a JSON object');
  return obj as Record<string, unknown>;
}
