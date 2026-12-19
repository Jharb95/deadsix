// Talks to the DEAD SIX game server (server/src/index.js).
import { API_URL } from './config.js';

// A local override makes testing easy: localStorage 'deadsix.api' = 'http://127.0.0.1:8787'
export function apiBase() {
  let o = null; try { o = localStorage.getItem('deadsix.api'); } catch (e) { /* no storage */ }
  return String(o || API_URL || '').replace(/\/+$/, '');
}

export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

export async function api(method, path, body, token, { timeout = 10000, keepalive = false } = {}) {
  const base = apiBase();
  if (!base) throw new ApiError(0, 'No game server set up');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  let r;
  try {
    r = await fetch(base + path, {
      method, keepalive, signal: ctl.signal,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new ApiError(0, 'Can\'t reach the game server');
  } finally { clearTimeout(timer); }
  let data = null; try { data = await r.json(); } catch (e) { data = null; }
  if (!r.ok) throw new ApiError(r.status, (data && data.error) || 'Server error (' + r.status + ')');
  return data;
}

export async function serverUp() {
  if (!apiBase()) return false;
  try { const d = await api('GET', '/api/health', null, null, { timeout: 5000 }); return !!(d && d.ok); } catch (e) { return false; }
}

// The password never leaves this machine: we send a key stretched from it
// (PBKDF2-SHA256, 150k rounds, salted with the username). The server hashes it again.
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function passwordKey(username, password) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('deadsix|' + username.toLowerCase()), iterations: 150000, hash: 'SHA-256' }, key, 256);
  return toHex(bits);
}

export function wsUrl(path) {
  return apiBase().replace(/^http/, 'ws') + path;
}
