/** Namaa — RBAC (Operator / Process Engineer / Admin) with salted SHA-256 credentials stored in namaa.db. */
import { query } from '../db/database';
import { sha256Hex, safeEqual } from './crypto';

export type Role = 'OPERATOR' | 'ENGINEER' | 'ADMIN';
export interface Session { username: string; role: Role; displayName: string; demo: boolean; since: string }

export const PERMISSIONS: Record<Role, string[]> = {
  OPERATOR: ['view', 'ack_alarm', 'report', 'stream_control'],
  ENGINEER: ['view', 'ack_alarm', 'report', 'stream_control', 'simulate', 'manual_override', 'sql_inspector', 'csv_upload', 'hardware', 'calibrate'],
  ADMIN: ['view', 'ack_alarm', 'report', 'stream_control', 'simulate', 'manual_override', 'sql_inspector', 'csv_upload', 'hardware', 'calibrate', 'security_admin', 'reset_audit'],
};
export const can = (s: Session | null, p: string) => !!s && PERMISSIONS[s.role].includes(p);

const attempts: { t: number }[] = [];

export async function login(username: string, password: string): Promise<Session> {
  const now = Date.now();
  while (attempts.length && now - attempts[0].t > 60_000) attempts.shift();
  if (attempts.length >= 5) throw new Error('RATE_LIMIT');
  attempts.push({ t: now });
  const u = username.trim().toLowerCase().slice(0, 32);
  const rows = query('SELECT username, role, salt, pw_sha256, display_name FROM users WHERE username = ?', [u]);
  const row = rows[0];
  // Hash even when user is unknown to keep timing uniform.
  const digest = await sha256Hex(`${row ? String(row.salt) : 'x'}:${password}`);
  if (!row || !safeEqual(digest, String(row.pw_sha256))) throw new Error('BAD_CREDENTIALS');
  attempts.length = 0;
  return { username: u, role: row.role as Role, displayName: String(row.display_name), demo: false, since: new Date().toISOString() };
}

export function demoSession(): Session {
  return { username: 'demo', role: 'ENGINEER', displayName: 'Demo — Process Engineer', demo: true, since: new Date().toISOString() };
}
