/**
 * Namaa — tamper-evident audit trail. Each entry stores SHA-256(prevHash | seq | ts | actor | role | action | detail);
 * altering or deleting any past entry breaks every later hash, which verifyChain() reports.
 */
import { query, run } from '../db/database';
import { sha256Hex } from './crypto';

export interface AuditEntry { seq: number; ts: string; actor: string; role: string; action: string; detail: string; prev_hash: string; hash: string }
const GENESIS = '0'.repeat(64);
const LS_KEY = 'namaa.audit.v1';
let queue: Promise<unknown> = Promise.resolve();

const material = (e: Omit<AuditEntry, 'hash'>) => [e.prev_hash, e.seq, e.ts, e.actor, e.role, e.action, e.detail].join('|');

export function restoreAudit() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const list = JSON.parse(raw) as AuditEntry[];
    run('DELETE FROM audit_log');
    for (const e of list.slice(-2000)) run('INSERT INTO audit_log VALUES (?,?,?,?,?,?,?,?)', [e.seq, e.ts, e.actor, e.role, e.action, e.detail, e.prev_hash, e.hash]);
  } catch { /* storage unavailable — in-memory only */ }
}

function persist() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(listAudit(2000).reverse())); } catch { /* ignore */ }
}

export function appendAudit(actor: string, role: string, action: string, detail: string): Promise<void> {
  queue = queue.then(async () => {
    const last = query('SELECT seq, hash FROM audit_log ORDER BY seq DESC LIMIT 1')[0];
    const base = { seq: last ? Number(last.seq) + 1 : 1, ts: new Date().toISOString(), actor, role, action, detail: detail.slice(0, 500), prev_hash: last ? String(last.hash) : GENESIS };
    const hash = await sha256Hex(material(base));
    run('INSERT INTO audit_log VALUES (?,?,?,?,?,?,?,?)', [base.seq, base.ts, base.actor, base.role, base.action, base.detail, base.prev_hash, hash]);
    persist();
  });
  return queue as Promise<void>;
}

export function listAudit(limit = 300): AuditEntry[] {
  return query('SELECT * FROM audit_log ORDER BY seq DESC LIMIT ?', [limit]) as unknown as AuditEntry[];
}

export async function verifyChain(): Promise<{ ok: boolean; checked: number; brokenAt?: number }> {
  const rows = query('SELECT * FROM audit_log ORDER BY seq ASC') as unknown as AuditEntry[];
  let prev = rows.length ? rows[0].prev_hash : GENESIS;
  for (const e of rows) {
    if (e.prev_hash !== prev) return { ok: false, checked: rows.length, brokenAt: e.seq };
    const h = await sha256Hex(material(e));
    if (h !== e.hash) return { ok: false, checked: rows.length, brokenAt: e.seq };
    prev = e.hash;
  }
  return { ok: true, checked: rows.length };
}

/** Demonstration of tamper detection (admin only): silently edits one stored entry. */
export function tamperForDemo() {
  const r = query('SELECT seq FROM audit_log ORDER BY seq ASC LIMIT 1 OFFSET 1')[0];
  if (r) run("UPDATE audit_log SET detail = detail || ' [EDITED]' WHERE seq = ?", [r.seq]);
}
