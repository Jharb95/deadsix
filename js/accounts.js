// Player accounts: username + password, each with its own saved progress.
//
// Right now accounts live in this browser (localStorage). Passwords are never stored:
// we keep a salted PBKDF2-SHA256 hash. When online multiplayer launches, the same
// functions will talk to the game server instead (see net.js), so the menus don't change.
import { getProfile } from './save.js';

const ACC_KEY = 'deadsix.accounts.v1';
const SESS_KEY = 'deadsix.session.v1';
const LEGACY_KEY = 'deadsix.profile.v1';      // progress saved before accounts existed
const LEGACY_CLAIMED = 'deadsix.legacyClaimed';
export const profileKey = (user) => 'deadsix.profile.v1.' + user.toLowerCase();

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } },
};
const mem = {};

function accounts() { try { return JSON.parse(store.get(ACC_KEY) || '{}'); } catch (e) { return {}; } }
function saveAccounts(a) { store.set(ACC_KEY, JSON.stringify(a)); }

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const salt = Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  return toHex(bits);
}

export function validUsername(u) {
  if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) return '3 to 16 letters, numbers or _';
  return '';
}
export function validPassword(p) {
  if (p.length < 6) return 'At least 6 characters';
  if (p.length > 64) return 'At most 64 characters';
  return '';
}

export function hasLegacyProgress() {
  if (store.get(LEGACY_CLAIMED)) return false;
  try { const d = JSON.parse(store.get(LEGACY_KEY) || 'null'); return !!(d && ((d.xp || 0) > 0 || (d.stats && d.stats.kills))); } catch (e) { return false; }
}

export async function createAccount(username, password, takeLegacy) {
  const e = validUsername(username) || validPassword(password);
  if (e) return { ok: false, error: e };
  const all = accounts(), id = username.toLowerCase();
  if (all[id]) return { ok: false, error: 'That username is taken on this device' };
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  all[id] = { name: username, salt, hash: await hashPassword(password, salt), created: Date.now() };
  saveAccounts(all);
  // bring over progress from before accounts existed (first account only)
  if (takeLegacy && hasLegacyProgress()) {
    const legacy = store.get(LEGACY_KEY);
    if (legacy) store.set(profileKey(username), legacy);
    store.set(LEGACY_CLAIMED, id);
  }
  store.set(SESS_KEY, username);
  return { ok: true, user: username };
}

export async function login(username, password) {
  const a = accounts()[String(username).toLowerCase()];
  if (!a) return { ok: false, error: 'No account with that username on this device' };
  if ((await hashPassword(password, a.salt)) !== a.hash) return { ok: false, error: 'Wrong password' };
  store.set(SESS_KEY, a.name);
  return { ok: true, user: a.name };
}

export async function changePassword(username, oldPw, newPw) {
  const all = accounts(), a = all[username.toLowerCase()];
  if (!a) return { ok: false, error: 'Account not found' };
  if ((await hashPassword(oldPw, a.salt)) !== a.hash) return { ok: false, error: 'Current password is wrong' };
  const e = validPassword(newPw); if (e) return { ok: false, error: e };
  a.salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  a.hash = await hashPassword(newPw, a.salt);
  saveAccounts(all);
  return { ok: true };
}

export function currentUser() {
  const u = store.get(SESS_KEY);
  return u && accounts()[u.toLowerCase()] ? accounts()[u.toLowerCase()].name : null;
}
export function logout() { store.del(SESS_KEY); }
export function listAccounts() { return Object.values(accounts()).map((a) => a.name); }

// saved progress of any account on this device (for the leaderboard)
export function readProfile(user) { try { return JSON.parse(store.get(profileKey(user)) || 'null'); } catch (e) { return null; } }

// snapshot for Claude's page-reload keeper
export function snapshot() {
  const keys = [ACC_KEY, SESS_KEY, LEGACY_CLAIMED, ...listAccounts().map(profileKey)];
  const out = {}; for (const k of keys) { const v = store.get(k); if (v != null) out[k] = v; }
  const p = getProfile(); if (p && currentUser()) out[profileKey(currentUser())] = JSON.stringify(p);
  return out;
}
export function restore(snap) {
  if (!snap) return;
  for (const [k, v] of Object.entries(snap)) if (store.get(k) == null) store.set(k, v);
}
