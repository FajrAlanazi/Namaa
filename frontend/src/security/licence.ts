/**
 * Namaa — deployment licence & model-artefact protection (IP layer).
 * Models ship as gzip + AES-256-GCM envelopes (ml_pipeline/protect.py). They are decrypted in memory only,
 * after the deployment origin is verified. Honest limitation: a fully offline static app must carry its key,
 * so this deters scraping/copying and proves provenance; it is not server-grade secrecy.
 */
import { gunzipSync } from 'fflate';
import { b64ToBytes } from './crypto';
import type { NamaaModel } from '../engine/inference';

// Split + reassembled at runtime so the licence string is not a single greppable literal in the bundle.
const PARTS = ['NAMAA', 'NBU-MRC', ['FAJR', 'ATIF', 'ALANAZI'].join('-'), String(2026)];
const LICENCE = PARTS.join('|');

export const ALLOWED_HOSTS = ['fajralanazi.github.io', 'localhost', '127.0.0.1', '[::1]'];

export function deploymentCheck(): { ok: boolean; host: string; reason: string } {
  const host = location.hostname;
  const ok = ALLOWED_HOSTS.includes(host) || host.endsWith('.localhost');
  return { ok, host, reason: ok ? 'licensed deployment origin' : 'unlicensed origin — model decryption refused' };
}

interface Envelope { v: number; alg: string; kdf: string; iter: number; aad: string; salt: string; iv: string; ct: string }

export async function loadProtectedModel(url: string): Promise<NamaaModel> {
  const dep = deploymentCheck();
  if (!dep.ok) throw new Error(`LICENCE: ${dep.reason} (${dep.host})`);
  const env = (await (await fetch(url)).json()) as Envelope;
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(LICENCE), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: b64ToBytes(env.salt), iterations: env.iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBytes(env.iv), additionalData: new TextEncoder().encode(env.aad) }, key, b64ToBytes(env.ct),
  );
  const json = new TextDecoder().decode(gunzipSync(new Uint8Array(plain)));
  return JSON.parse(json) as NamaaModel;
}
