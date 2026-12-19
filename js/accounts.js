// Player accounts: username + password, each with its own saved progress.
//
// Online (a game server is set in config.js API_URL and answers): accounts live on
// the server, progress saves to the cloud, and you can log in from any computer.
// A copy of your progress is also kept in this browser so the game loads instantly.
//
// Offline (no server, or it can't be reached): accounts live in this browser, the
// way they did before. When you log in online with the same username and password,
// that progress is uploaded to your new online account automatically.
import { getProfile, setCloudSave } from './save.js';
import { api, serverUp, passwordKey, ApiError } from './api.js';

const ACC_KEY = 'deadsix.accounts.v1';         // offline accounts on this device
const SESS_KEY = 'deadsix.session.v1';         // offline: who is signed in
const ONLINE_KEY = 'deadsix.online.v1';        // online: { name, token }
const RECENT_KEY = 'deadsix.recent.v1';        // online: names used on this device
const LEGACY_KEY = 'deadsix.profile.v1';       // progress saved before accounts existed
const LEGACY_CLAIMED = 'deadsix.legacyClaimed';
export const profileKey = (user) => 'deadsix.profile.v1.' + user.toLowerCase();

const mem = {};
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } },
};
const readJSON = (k, d) => { try { return JSON.parse(store.get(k) || 'null') ?? d; } catch (e) { return d; } };

let online = false;
let onExpired = null;          // main.js: send the player back to the login screen
export const isOnline = () => online;
export function setOnExpired(fn) { onExpired = fn; }

// ---------- offline (this device) accounts
function accounts() { return readJSON(ACC_KEY, {}); }
function saveAccounts(a) { store.set(ACC_KEY, JSON.stringify(a)); }
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const salt = Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  return toHex(bits);
}
async function localPasswordOk(username, password) {
  const a = accounts()[username.toLowerCase()];
  return !!(a && (await hashPassword(password, a.salt)) === a.hash);
}

// ---------- online session
const session = () => readJSON(ONLINE_KEY, null);
const token = () => (session() || {}).token || null;
function setSession(name, tok) {
  store.set(ONLINE_KEY, JSON.stringify({ name, token: tok }));
  const recent = readJSON(RECENT_KEY, []).filter((n) => n.toLowerCase() !== name.toLowerCase());
  recent.unshift(name); store.set(RECENT_KEY, JSON.stringify(recent.slice(0, 6)));
}
const readCache = (name) => readJSON(profileKey(name), null);

// Server copy vs the copy in this browser: the newer one wins (you may have played
// while the server was unreachable). Returns the profile to use.
function reconcile(name, serverProfile, serverSavedAt) {
  const local = readCache(name);
  if (local && (local.savedAt || 0) > (serverSavedAt || 0)) { pushNow(local); return local; }
  if (serverProfile) { store.set(profileKey(name), JSON.stringify(serverProfile)); return serverProfile; }
  return local;
}

// ---------- cloud saving (save.js calls this after every save)
let pushTimer = 0, pending = null;
async function push(profile, keepalive = false) {
  const t = token(); if (!online || !t || !profile) return;
  try { await api('PUT', '/api/profile', { profile }, t, { keepalive }); }
  catch (e) {
    if (e instanceof ApiError && e.status === 401) { logout(true); onExpired && onExpired(); }
    // network trouble: the copy in this browser is newer, it uploads next time
  }
}
function pushNow(profile) { clearTimeout(pushTimer); pending = null; return push(profile); }
setCloudSave((profile, now) => {
  if (!online || !token()) return;
  pending = profile;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { const p = pending; pending = null; push(p); }, now ? 0 : 4000);
});
// closing the tab: send whatever hasn't been uploaded yet
addEventListener('pagehide', () => { if (pending) { clearTimeout(pushTimer); push(pending, true); pending = null; } });

// ---------- startup: is the server there? is our saved login still good?
export async function initAccounts() {
  online = await serverUp();
  if (!online) return { online };
  const s = session();
  if (!s) return { online };
  try {
    const me = await api('GET', '/api/me', null, s.token);
    reconcile(me.name, me.profile, me.savedAt);
    setSession(me.name, s.token);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) store.del(ONLINE_KEY);
    else if (e instanceof ApiError && e.status === 0) online = false;   // went away mid-check
  }
  return { online };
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
  const d = readJSON(LEGACY_KEY, null);
  return !!(d && ((d.xp || 0) > 0 || (d.stats && d.stats.kills)));
}

export async function createAccount(username, password, takeLegacy) {
  const e = validUsername(username) || validPassword(password);
  if (e) return { ok: false, error: e };
  if (online) {
    // progress to start the online account with: an offline account of the same name
    // on this device, or the progress saved before accounts existed
    let start = null;
    if (await localPasswordOk(username, password)) start = readCache(username);
    else if (takeLegacy && hasLegacyProgress()) start = readJSON(LEGACY_KEY, null);
    try {
      const r = await api('POST', '/api/register', { username, key: await passwordKey(username, password), profile: start });
      setSession(r.name, r.token);
      if (r.profile) store.set(profileKey(r.name), JSON.stringify(r.profile)); else store.del(profileKey(r.name));
      if (takeLegacy && start && !store.get(LEGACY_CLAIMED)) store.set(LEGACY_CLAIMED, r.name.toLowerCase());
      return { ok: true, user: r.name, note: start ? 'Your saved progress was uploaded to your account.' : '' };
    } catch (err) { return { ok: false, error: err.message }; }
  }
  const all = accounts(), id = username.toLowerCase();
  if (all[id]) return { ok: false, error: 'That username is taken on this device' };
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  all[id] = { name: username, salt, hash: await hashPassword(password, salt), created: Date.now() };
  saveAccounts(all);
  if (takeLegacy && hasLegacyProgress()) {
    const legacy = store.get(LEGACY_KEY);
    if (legacy) store.set(profileKey(username), legacy);
    store.set(LEGACY_CLAIMED, id);
  }
  store.set(SESS_KEY, username);
  return { ok: true, user: username };
}

export async function login(username, password) {
  username = String(username).trim();
  if (online) {
    if (validUsername(username)) return { ok: false, error: 'No account with that username' };
    const key = await passwordKey(username, password);
    try {
      const r = await api('POST', '/api/login', { username, key });
      setSession(r.name, r.token);
      reconcile(r.name, r.profile, r.savedAt);
      return { ok: true, user: r.name };
    } catch (err) {
      // not on the server yet, but made on this device before the server existed:
      // move it online with its progress
      if (err.status === 404 && await localPasswordOk(username, password)) {
        const name = accounts()[username.toLowerCase()].name;
        try {
          const r = await api('POST', '/api/register', { username: name, key, profile: readCache(name) });
          setSession(r.name, r.token);
          return { ok: true, user: r.name, note: 'Your account from this device is now online. Its progress came with it.' };
        } catch (e2) { return { ok: false, error: e2.message }; }
      }
      return { ok: false, error: err.message };
    }
  }
  const a = accounts()[username.toLowerCase()];
  if (!a) return { ok: false, error: 'No account with that username on this device' };
  if ((await hashPassword(password, a.salt)) !== a.hash) return { ok: false, error: 'Wrong password' };
  store.set(SESS_KEY, a.name);
  return { ok: true, user: a.name };
}

export async function changePassword(username, oldPw, newPw) {
  const e = validPassword(newPw); if (e) return { ok: false, error: e };
  if (online && token()) {
    try {
      await api('POST', '/api/password', { oldKey: await passwordKey(username, oldPw), newKey: await passwordKey(username, newPw) }, token());
      return { ok: true };
    } catch (err) { return { ok: false, error: err.message }; }
  }
  const all = accounts(), a = all[username.toLowerCase()];
  if (!a) return { ok: false, error: 'Account not found' };
  if ((await hashPassword(oldPw, a.salt)) !== a.hash) return { ok: false, error: 'Current password is wrong' };
  a.salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  a.hash = await hashPassword(newPw, a.salt);
  saveAccounts(all);
  return { ok: true };
}

export function currentUser() {
  if (online) { const s = session(); return s ? s.name : null; }
  const u = store.get(SESS_KEY);
  return u && accounts()[u.toLowerCase()] ? accounts()[u.toLowerCase()].name : null;
}
export function authToken() { return online ? token() : null; }

export function logout(expired = false) {
  if (online) {
    const t = token();
    if (t && !expired) {
      if (pending) { push(pending); pending = null; }
      api('POST', '/api/logout', null, t).catch(() => {});
    }
    store.del(ONLINE_KEY);
  }
  store.del(SESS_KEY);
}

// names to offer as quick picks on the login screen
export function listAccounts() {
  if (online) return readJSON(RECENT_KEY, []);
  return Object.values(accounts()).map((a) => a.name);
}
export function listLocalAccounts() { return Object.values(accounts()).map((a) => a.name); }

// saved progress of any account on this device (offline leaderboard)
export function readProfile(user) { return readCache(user); }

// snapshot for Claude's page-reload keeper
export function snapshot() {
  const keys = [ACC_KEY, SESS_KEY, ONLINE_KEY, RECENT_KEY, LEGACY_CLAIMED, ...listLocalAccounts().map(profileKey)];
  const s = session(); if (s) keys.push(profileKey(s.name));
  const out = {}; for (const k of keys) { const v = store.get(k); if (v != null) out[k] = v; }
  const p = getProfile(); const me = currentUser(); if (p && me) out[profileKey(me)] = JSON.stringify(p);
  return out;
}
export function restore(snap) {
  if (!snap) return;
  for (const [k, v] of Object.entries(snap)) if (store.get(k) == null) store.set(k, v);
}
