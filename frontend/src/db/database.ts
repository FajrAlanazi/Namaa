/**
 * Namaa — in-browser SQLite (sql.js / WebAssembly). Loads public/data/namaa.db locally; every query that
 * takes user input is parameterised (no string concatenation) — SQL-injection safe by construction.
 */
import initSqlJs, { type Database, type SqlValue } from 'sql.js';

declare const __NAMAA_BASE__: string;
let db: Database | null = null;

export async function openDatabase(): Promise<Database> {
  if (db) return db;
  const SQL = await initSqlJs({ locateFile: (f: string) => `${__NAMAA_BASE__}${f}` });
  const buf = await (await fetch(`${__NAMAA_BASE__}data/namaa.db`)).arrayBuffer();
  db = new SQL.Database(new Uint8Array(buf));
  db.run(`CREATE TABLE IF NOT EXISTS uploaded_stream AS SELECT * FROM sensor_stream WHERE 0`);
  db.run(`CREATE TABLE IF NOT EXISTS audit_log (seq INTEGER PRIMARY KEY, ts TEXT, actor TEXT, role TEXT, action TEXT, detail TEXT, prev_hash TEXT, hash TEXT)`);
  return db;
}

export function getDb(): Database {
  if (!db) throw new Error('database not open');
  return db;
}

export type Row = Record<string, SqlValue>;

export function query(sql: string, params: SqlValue[] = []): Row[] {
  const st = getDb().prepare(sql);
  try {
    st.bind(params);
    const out: Row[] = [];
    while (st.step()) out.push(st.getAsObject() as Row);
    return out;
  } finally {
    st.free();
  }
}

export function run(sql: string, params: SqlValue[] = []) {
  const st = getDb().prepare(sql);
  try { st.run(params); } finally { st.free(); }
}

/** Read-only inspector for engineers: single SELECT/WITH statement, no PRAGMA/ATTACH/DDL/DML. */
export function readOnlyQuery(sql: string, limit = 200): { columns: string[]; rows: SqlValue[][] } {
  const s = sql.trim().replace(/;\s*$/, '');
  if (!/^(select|with)\b/i.test(s)) throw new Error('Only SELECT / WITH statements are allowed.');
  if (/;/.test(s)) throw new Error('Multiple statements are not allowed.');
  if (/\b(attach|detach|pragma|insert|update|delete|drop|alter|create|replace|vacuum|reindex)\b/i.test(s)) throw new Error('Statement contains a forbidden keyword.');
  const res = getDb().exec(`SELECT * FROM (${s}) LIMIT ${Math.max(1, Math.min(1000, limit | 0))}`);
  if (!res.length) return { columns: [], rows: [] };
  return { columns: res[0].columns, rows: res[0].values };
}

export const STREAM_COLUMNS = [
  'ts', 'episode', 'flocculant', 'dose_g_tds', 'flow_m3h', 'feed_turbidity_ntu', 'na_mgL', 'ca_mgL', 'mg_mgL', 'k_mgL',
  'ec_dSm', 'tds_mgL', 'ph', 'turbidity_ntu', 'air_temp_c', 'tmax_c', 'tmin_c', 'rh_mean_pct', 'u2_ms', 'rs_mj_m2',
  'rain_mm', 'doy', 'sm_p1_pct', 'sm_p2_pct', 'sm_p3_pct', 'ndvi_p1', 'ndvi_p2', 'ndvi_p3', 'provenance',
] as const;

/** CSV upload → uploaded_stream via prepared INSERT. Returns rows accepted / rejected. */
export function importCsv(text: string, validate: (r: Row) => string[]): { accepted: number; rejected: { line: number; issues: string[] }[] } {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (lines.length < 2) throw new Error('CSV has no data rows');
  const header = lines[0].split(',').map((h) => h.trim());
  const required = ['ts', 'na_mgL', 'ca_mgL', 'mg_mgL', 'ec_dSm', 'tds_mgL', 'ph', 'turbidity_ntu'];
  const missing = required.filter((r) => !header.includes(r));
  if (missing.length) throw new Error(`Missing required columns: ${missing.join(', ')}`);
  const d = getDb();
  d.run('DELETE FROM uploaded_stream');
  const cols = STREAM_COLUMNS.filter((c) => header.includes(c));
  const st = d.prepare(`INSERT INTO uploaded_stream (id, ${cols.join(',')}) VALUES (?, ${cols.map(() => '?').join(',')})`);
  const rejected: { line: number; issues: string[] }[] = [];
  let accepted = 0;
  try {
    lines.slice(1, 20001).forEach((line, i) => {
      const cells = line.split(',');
      const row: Row = {};
      header.forEach((h, j) => {
        const v = (cells[j] ?? '').trim();
        row[h] = v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : v.slice(0, 120);
      });
      const issues = validate(row);
      if (issues.length) { rejected.push({ line: i + 2, issues }); return; }
      st.run([accepted + 1, ...cols.map((c) => (row[c] ?? null) as SqlValue)]);
      accepted++;
    });
  } finally {
    st.free();
  }
  return { accepted, rejected: rejected.slice(0, 50) };
}
