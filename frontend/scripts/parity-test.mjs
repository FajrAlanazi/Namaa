// Namaa — parity test: TypeScript physics + browser inference + encrypted model envelopes vs the Python pipeline.
// Run: npm run test:parity   (compiles src/engine to CommonJS in .parity/, decrypts models with node:crypto)
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.join(root, '.parity');
fs.rmSync(out, { recursive: true, force: true });
execSync(`npx tsc src/engine/physics.ts src/engine/inference.ts --outDir ${out} --module commonjs --target es2020 --resolveJsonModule --esModuleInterop --skipLibCheck`, { cwd: root, stdio: 'inherit' });
fs.writeFileSync(path.join(out, 'package.json'), '{"type":"commonjs"}');
fs.mkdirSync(path.join(out, 'generated'), { recursive: true });
fs.copyFileSync(path.join(root, 'src/generated/standards.json'), path.join(out, 'generated/standards.json'));
const require = createRequire(import.meta.url);
const findJs = (name) => { const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); return walk(out).find((f) => f.endsWith(name)); };
const P = require(findJs('engine/physics.js'));
const I = require(findJs('engine/inference.js'));
const fx = JSON.parse(fs.readFileSync(path.join(here, 'parity_fixtures.json'), 'utf8'));

const LICENCE = ['NAMAA', 'NBU-MRC', ['FAJR', 'ATIF', 'ALANAZI'].join('-'), String(2026)].join('|');
function decrypt(name) {
  const env = JSON.parse(fs.readFileSync(path.join(root, 'public/models', `${name}.enc.json`), 'utf8'));
  const key = crypto.pbkdf2Sync(LICENCE, Buffer.from(env.salt, 'base64'), env.iter, 32, 'sha256');
  const ct = Buffer.from(env.ct, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(env.iv, 'base64'));
  d.setAAD(Buffer.from(env.aad)); d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  return JSON.parse(zlib.gunzipSync(plain).toString('utf8'));
}

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; if (fails < 15) console.error('FAIL', msg); } };
const close = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// 1) regulatory gate + features
for (const w of fx.water) {
  const r = { na: w.na, ca: w.ca, mg: w.mg, ec: w.ec, tds: w.tds, ph: w.ph, turb: w.turb };
  check(P.gateLabel(r) === w.label, `gate ${JSON.stringify(r)}`);
  P.engine1Features(r).forEach((v, i) => check(close(v, w.features[i], 1e-9), `feature ${i} ${v} vs ${w.features[i]}`));
}
// 2) FAO-56 ET0, Kc, irrigation requirement
for (const c of fx.climate) {
  const [tmax, tmin, rh, u2, rs, doy, crop, das, theta, ndvi, rain] = c.in;
  const { et0, ea } = P.et0PM(tmax, tmin, rh, u2, rs, doy);
  const kc = P.kcForDay(crop, das, u2, P.rhminFrom(tmax, ea));
  const req = P.irrigationRequirement(crop, et0, kc, theta, ndvi, rain);
  check(close(et0, c.et0, 1e-9), `et0 ${et0} vs ${c.et0}`);
  check(close(kc, c.kc, 1e-9), `kc ${kc} vs ${c.kc}`);
  check(close(req.gross, c.gross, 1e-9), `gross ${req.gross} vs ${c.gross}`);
}
// 3) flocculant dose-response
for (const f of fx.floc) {
  check(close(P.turbidityRemoval(f.floc, f.dose), f.rem, 1e-12), `removal ${f.floc}@${f.dose}`);
  check(close(P.waterRecovery(f.floc, f.dose), f.rec, 1e-12), `recovery ${f.floc}@${f.dose}`);
}
// 4) encrypted models → JS inference
const m1 = decrypt('engine1'), m2 = decrypt('engine2');
let agree = 0, maxProb = 0;
for (const w of fx.water) {
  const p = I.predict(m1, w.features);
  const a = p.indexOf(Math.max(...p)), b = w.probs.indexOf(Math.max(...w.probs));
  if (a === b) agree++;
  p.forEach((v, i) => (maxProb = Math.max(maxProb, Math.abs(v - w.probs[i]))));
}
check(agree === fx.water.length, `engine1 argmax agreement ${agree}/${fx.water.length}`);
check(maxProb < 1e-9, `engine1 max |Δprob| ${maxProb}`);
let maxD = 0;
fx.engine2.X.forEach((x, i) => (maxD = Math.max(maxD, Math.abs(I.predict(m2, x)[0] - fx.engine2.y[i]))));
check(maxD < 1e-9, `engine2 max |Δ| ${maxD}`);

console.log(`gate+features: ${fx.water.length} · FAO-56: ${fx.climate.length} · dose-response: ${fx.floc.length}`);
console.log(`Engine1 (${m1.algo}) argmax agreement ${agree}/${fx.water.length}, max |Δprob| ${maxProb.toExponential(2)}`);
console.log(`Engine2 (${m2.algo}) max |Δ| ${maxD.toExponential(2)} mm`);
fs.rmSync(out, { recursive: true, force: true });
if (fails) { console.error(`PARITY FAILED (${fails})`); process.exit(1); }
console.log('PARITY OK');
