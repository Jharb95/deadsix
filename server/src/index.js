// =============================================================
//  DEAD SIX backend — Cloudflare Worker
// -------------------------------------------------------------
//  Accounts, saved progress and the global kills leaderboard live
//  in a D1 (SQLite) database. Live matches run in Durable Objects:
//  one Lobby per match (everyone in that match connects to the
//  same object) and one Matchmaker that hands out open lobbies.
//
//  Passwords: the game stretches the password in the browser
//  (PBKDF2-SHA256, 150k rounds, salted with the username) and only
//  sends that 256-bit key. The server salts and hashes it again
//  (SHA-256) before storing, so the database never holds anything
//  a password can be read back from. The heavy stretching happens
//  on the player's machine, which keeps us inside the free plan's
//  CPU limit per request.
// =============================================================

import { DurableObject } from 'cloudflare:workers';

const VERSION = 1;
const SESSION_DAYS = 30;
const MAX_PROFILE_BYTES = 100_000;
const LOBBY_CAP = { zombies: 4, tdm: 12 };   // zombies never more than 4, TDM is 6v6
const FAIL_LIMIT = 8, FAIL_LOCK_MS = 5 * 60_000;

// ---------- small helpers
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const validName = (u) => typeof u === 'string' && /^[A-Za-z0-9_]{3,16}$/.test(u);
const validKey = (k) => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);
const validLobby = (id) => typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id);
function sameHex(a, b) {            // constant-time compare
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim());
  const ok = allowed.includes('*') ? '*' : allowed.includes(origin) ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': ok,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

async function body(req) {
  const text = await req.text();
  if (text.length > MAX_PROFILE_BYTES + 2000) fail(413, 'Too much data');
  try { return JSON.parse(text || '{}'); } catch (e) { fail(400, 'Bad JSON'); }
}

// ---------- database (tables are created on first use, so there's no setup step)
let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, name_lower TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL, hash TEXT NOT NULL,
      created INTEGER NOT NULL,
      profile TEXT, saved_at INTEGER DEFAULT 0,
      kills INTEGER DEFAULT 0, pvp_kills INTEGER DEFAULT 0, headshots INTEGER DEFAULT 0,
      best_wave INTEGER DEFAULT 0, prestige INTEGER DEFAULT 0, xp INTEGER DEFAULT 0,
      total INTEGER DEFAULT 0)`),
    db.prepare('CREATE INDEX IF NOT EXISTS users_total ON users (total DESC, headshots DESC)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS login_fails (
      name_lower TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL)`),
  ]);
  schemaReady = true;
}

async function newSession(db, userId) {
  const token = randHex(32);
  const now = Date.now();
  await db.batch([
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)')
      .bind(await sha256(token), userId, now + SESSION_DAYS * 86400_000),
    db.prepare('DELETE FROM sessions WHERE expires < ?').bind(now),
  ]);
  return token;
}

async function userFromToken(db, token) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  return db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
                     WHERE s.token_hash = ? AND s.expires > ?`).bind(await sha256(token), Date.now()).first();
}
async function requireUser(req, env) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') || '');
  const u = m && await userFromToken(env.DB, m[1]);
  if (!u) fail(401, 'Please log in again');
  return { user: u, token: m[1] };
}

// pull leaderboard numbers out of a saved profile
function statsOf(profile) {
  const s = (profile && profile.stats) || {};
  const n = (v) => Math.max(0, Math.min(10_000_000, Math.floor(Number(v) || 0)));
  const kills = n(s.kills), pvp = n(s.pvpKills);
  return { kills, pvp_kills: pvp, headshots: n(s.headshots), best_wave: n(s.bestWave),
    prestige: n(profile && profile.prestige), xp: n(profile && profile.xp), total: kills + pvp };
}

function checkProfile(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) fail(400, 'Bad profile');
  const text = JSON.stringify(profile);
  if (text.length > MAX_PROFILE_BYTES) fail(413, 'Profile too big');
  return text;
}

const publicProfile = (u) => ({ name: u.name, profile: u.profile ? JSON.parse(u.profile) : null, savedAt: u.saved_at || 0 });

// ---------- API routes
async function register(req, env) {
  const { username, key, profile } = await body(req);
  if (!validName(username)) fail(400, 'Username: 3 to 16 letters, numbers or _');
  if (!validKey(key)) fail(400, 'Bad password data');
  const lower = username.toLowerCase();
  if (await env.DB.prepare('SELECT 1 FROM users WHERE name_lower = ?').bind(lower).first()) fail(409, 'That username is taken');
  let text = null, st = statsOf(null), savedAt = 0;
  if (profile) { text = checkProfile(profile); st = statsOf(profile); savedAt = Date.now(); }
  const salt = randHex(16);
  const hash = await sha256(salt + ':' + key);
  let row;
  try {
    row = await env.DB.prepare(`INSERT INTO users (name, name_lower, salt, hash, created, profile, saved_at,
        kills, pvp_kills, headshots, best_wave, prestige, xp, total)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *`)
      .bind(username, lower, salt, hash, Date.now(), text, savedAt,
        st.kills, st.pvp_kills, st.headshots, st.best_wave, st.prestige, st.xp, st.total).first();
  } catch (e) {
    if (String(e).includes('UNIQUE')) fail(409, 'That username is taken');
    throw e;
  }
  return { token: await newSession(env.DB, row.id), ...publicProfile(row) };
}

async function login(req, env) {
  const { username, key } = await body(req);
  if (!validName(username) || !validKey(key)) fail(400, 'Wrong username or password');
  const lower = username.toLowerCase(), now = Date.now();
  const f = await env.DB.prepare('SELECT * FROM login_fails WHERE name_lower = ?').bind(lower).first();
  if (f && f.count >= FAIL_LIMIT && f.until > now) fail(429, 'Too many wrong passwords. Try again in a few minutes.');
  const u = await env.DB.prepare('SELECT * FROM users WHERE name_lower = ?').bind(lower).first();
  if (!u) fail(404, 'No account with that username');
  if (!sameHex(await sha256(u.salt + ':' + key), u.hash)) {
    const count = f && f.until > now ? f.count + 1 : 1;
    await env.DB.prepare(`INSERT INTO login_fails (name_lower, count, until) VALUES (?, ?, ?)
        ON CONFLICT(name_lower) DO UPDATE SET count = excluded.count, until = excluded.until`)
      .bind(lower, count, now + FAIL_LOCK_MS).run();
    fail(401, 'Wrong password');
  }
  if (f) await env.DB.prepare('DELETE FROM login_fails WHERE name_lower = ?').bind(lower).run();
  return { token: await newSession(env.DB, u.id), ...publicProfile(u) };
}

async function saveProfile(req, env) {
  const { user } = await requireUser(req, env);
  const { profile } = await body(req);
  const text = checkProfile(profile);
  const st = statsOf(profile);
  // Light tamper check until matches are run by the server: kills can't jump by
  // more than any real session could earn.
  if (st.total - (user.total || 0) > 20_000) fail(400, 'Those stats look wrong');
  const now = Date.now();
  await env.DB.prepare(`UPDATE users SET profile = ?, saved_at = ?, kills = ?, pvp_kills = ?, headshots = ?,
      best_wave = ?, prestige = ?, xp = ?, total = ? WHERE id = ?`)
    .bind(text, now, st.kills, st.pvp_kills, st.headshots, st.best_wave, st.prestige, st.xp, st.total, user.id).run();
  return { ok: true, savedAt: now };
}

async function changePassword(req, env) {
  const { user, token } = await requireUser(req, env);
  const { oldKey, newKey } = await body(req);
  if (!validKey(oldKey) || !validKey(newKey)) fail(400, 'Bad password data');
  if (!sameHex(await sha256(user.salt + ':' + oldKey), user.hash)) fail(401, 'Current password is wrong');
  const salt = randHex(16);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET salt = ?, hash = ? WHERE id = ?').bind(salt, await sha256(salt + ':' + newKey), user.id),
    // log out every other device
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, await sha256(token)),
  ]);
  return { ok: true };
}

async function logout(req, env) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') || '');
  if (m) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(m[1])).run();
  return { ok: true };
}

async function leaderboard(req, env, url) {
  const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 50));
  const { results } = await env.DB.prepare(`SELECT name, kills, pvp_kills, headshots, best_wave, prestige, xp, total
      FROM users WHERE total > 0 ORDER BY total DESC, headshots DESC, name_lower LIMIT ?`).bind(limit).all();
  const rows = results.map((r, i) => ({ rank: i + 1, name: r.name, kills: r.total, zombieKills: r.kills, pvpKills: r.pvp_kills,
    headshots: r.headshots, bestWave: r.best_wave, prestige: r.prestige, xp: r.xp }));
  let me = null;
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') || '');
  const u = m && await userFromToken(env.DB, m[1]);
  if (u) {
    const better = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE total > ? OR (total = ? AND headshots > ?)')
      .bind(u.total, u.total, u.headshots).first();
    me = { rank: better.n + 1, name: u.name, kills: u.total, zombieKills: u.kills, pvpKills: u.pvp_kills,
      headshots: u.headshots, bestWave: u.best_wave, prestige: u.prestige, xp: u.xp };
  }
  const players = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  return { rows, me, players: players.n };
}

async function findMatch(req, env, url) {
  await requireUser(req, env);
  const mode = url.searchParams.get('mode');
  if (!LOBBY_CAP[mode]) fail(400, 'Unknown mode');
  const mm = env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global'));
  return mm.find(mode, LOBBY_CAP[mode]);
}

async function joinLobby(req, env, url, id) {
  if (req.headers.get('Upgrade') !== 'websocket') fail(426, 'Expected a WebSocket');
  if (!validLobby(id)) fail(400, 'Bad lobby');
  const mode = url.searchParams.get('mode');
  if (!LOBBY_CAP[mode]) fail(400, 'Unknown mode');
  // browsers can't set headers on WebSockets, so the token comes in the URL
  const u = await userFromToken(env.DB, url.searchParams.get('token'));
  if (!u) fail(401, 'Please log in again');
  const headers = new Headers(req.headers);
  headers.set('X-User-Id', String(u.id));
  headers.set('X-User-Name', u.name);
  headers.set('X-Mode', mode);
  headers.set('X-Lobby', id);
  const stub = env.LOBBY.get(env.LOBBY.idFromName(id));
  return stub.fetch(new Request(req.url, { headers }));
}

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    try {
      await ensureSchema(env.DB);
      const lobby = /^\/api\/lobby\/([^/]+)$/.exec(path);
      if (lobby) return await joinLobby(req, env, url, lobby[1]);   // WebSocket: no JSON/CORS wrapper
      let out;
      const route = req.method + ' ' + path;
      switch (route) {
        case 'GET /api/health': out = { ok: true, version: VERSION, time: Date.now() }; break;
        case 'POST /api/register': out = await register(req, env); break;
        case 'POST /api/login': out = await login(req, env); break;
        case 'POST /api/logout': out = await logout(req, env); break;
        case 'GET /api/me': { const { user } = await requireUser(req, env); out = publicProfile(user); break; }
        case 'PUT /api/profile': out = await saveProfile(req, env); break;
        case 'POST /api/password': out = await changePassword(req, env); break;
        case 'GET /api/leaderboard': out = await leaderboard(req, env, url); break;
        case 'GET /api/match': out = await findMatch(req, env, url); break;
        case 'GET ':
        case 'GET /api': out = { ok: true, name: 'DEAD SIX API', version: VERSION }; break;
        default: fail(404, 'Not found');
      }
      return Response.json(out, { headers: cors });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e && e.stack || e);
      return Response.json({ error: status === 500 ? 'Server error' : e.message }, { status, headers: cors });
    }
  },
};

// =============================================================
//  Matchmaker: one instance ("global") that tracks open lobbies.
//  find(mode) returns a lobby with a free slot, or makes a new one.
// =============================================================
export class Matchmaker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lobbies (
      id TEXT PRIMARY KEY, mode TEXT NOT NULL, count INTEGER NOT NULL, cap INTEGER NOT NULL,
      open INTEGER NOT NULL, updated INTEGER NOT NULL)`);
  }
  find(mode, cap) {
    const now = Date.now();
    this.sql.exec('DELETE FROM lobbies WHERE updated < ?', now - 120_000);           // forget dead lobbies
    const row = this.sql.exec(`SELECT id, count FROM lobbies WHERE mode = ? AND open = 1 AND count < cap
        ORDER BY count DESC, updated DESC LIMIT 1`, mode).toArray()[0];
    if (row) {
      // hold the slot until the lobby reports its real head count
      this.sql.exec('UPDATE lobbies SET count = count + 1, updated = ? WHERE id = ?', now, row.id);
      return { lobby: row.id, mode, cap, players: row.count };
    }
    const id = crypto.randomUUID();
    this.sql.exec('INSERT INTO lobbies (id, mode, count, cap, open, updated) VALUES (?, ?, 1, ?, 1, ?)', id, mode, cap, now);
    return { lobby: id, mode, cap, players: 0 };
  }
  report(id, mode, count, cap, open) {
    if (count <= 0) { this.sql.exec('DELETE FROM lobbies WHERE id = ?', id); return; }
    this.sql.exec(`INSERT INTO lobbies (id, mode, count, cap, open, updated) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET count = excluded.count, open = excluded.open, updated = excluded.updated`,
      id, mode, count, cap, open ? 1 : 0, Date.now());
  }
  stats() {
    return this.sql.exec('SELECT mode, COUNT(*) AS lobbies, SUM(count) AS players FROM lobbies GROUP BY mode').toArray();
  }
}

// =============================================================
//  Lobby: one per match. Every player in the match holds a WebSocket
//  to this object. For now it relays player updates between everyone
//  in the lobby and keeps the roster; the first player in is the host
//  (runs the AI bots / zombies until the server takes that over).
//
//  Messages (JSON):
//    client -> server  { t:'state', ... }   your position/aim, ~20x a second
//                      { t:'event', ... }   shots, hits, kills, pickups
//                      { t:'chat', text }
//                      { t:'ping', c }
//    server -> client  { t:'welcome', you, lobby, mode, cap, roster, host }
//                      { t:'roster', roster, host }
//                      { t:'state'|'event', from, ... }
//                      { t:'chat', from, name, text }
//                      { t:'pong', c, s }
//                      { t:'error', error }
// =============================================================
export class Lobby extends DurableObject {
  players() {
    return this.ctx.getWebSockets().map((ws) => ({ ws, a: ws.deserializeAttachment() || {} })).filter((p) => p.a.uid);
  }
  roster() {
    const list = this.players().map((p) => p.a).sort((a, b) => a.joined - b.joined);
    return { roster: list.map((a) => ({ id: a.uid, name: a.name, slot: a.slot })), host: list[0] ? list[0].uid : null };
  }
  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* closed */ } }
  broadcast(msg, except) {
    const text = JSON.stringify(msg);
    for (const p of this.players()) if (p.ws !== except) this.send(p.ws, text);
  }
  async report(gone) {
    const meta = (await this.ctx.storage.get('meta')) || {};
    if (!meta.id) return;
    const n = this.players().filter((p) => p.ws !== gone).length;
    try {
      const mm = this.env.MATCHMAKER.get(this.env.MATCHMAKER.idFromName('global'));
      await mm.report(meta.id, meta.mode, n, meta.cap, n < meta.cap);
    } catch (e) { console.error('report failed', e); }
  }

  async fetch(req) {
    const uid = req.headers.get('X-User-Id'), name = req.headers.get('X-User-Name');
    const mode = req.headers.get('X-Mode'), id = req.headers.get('X-Lobby');
    let meta = await this.ctx.storage.get('meta');
    if (!meta) { meta = { id, mode, cap: LOBBY_CAP[mode] || 4, created: Date.now() }; await this.ctx.storage.put('meta', meta); }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    if (meta.mode !== mode) {
      this.ctx.acceptWebSocket(server);
      this.send(server, { t: 'error', error: 'That lobby is a different mode' }); server.close(4000, 'wrong mode');
      return new Response(null, { status: 101, webSocket: client });
    }
    // same account joining twice (new tab): drop the old connection
    for (const p of this.players()) if (p.a.uid === uid) { try { p.ws.close(4001, 'Joined from somewhere else'); } catch (e) { /* gone */ } }
    const others = this.players().filter((p) => p.a.uid !== uid);
    this.ctx.acceptWebSocket(server);
    if (others.length >= meta.cap) {
      this.send(server, { t: 'error', error: 'full' }); server.close(4002, 'Lobby full');
      return new Response(null, { status: 101, webSocket: client });
    }
    const used = new Set(others.map((p) => p.a.slot));
    let slot = 0; while (used.has(slot)) slot++;
    server.serializeAttachment({ uid, name, slot, joined: Date.now() });
    const r = this.roster();
    this.send(server, { t: 'welcome', you: uid, lobby: meta.id, mode: meta.mode, cap: meta.cap, ...r });
    this.broadcast({ t: 'roster', ...r }, server);
    this.ctx.waitUntil(this.report());
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, data) {
    const a = ws.deserializeAttachment();
    if (!a || !a.uid) return;
    if (typeof data !== 'string' || data.length > 8192) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'ping') { this.send(ws, { t: 'pong', c: m.c, s: Date.now() }); return; }
    if (m.t === 'state' || m.t === 'event') { m.from = a.uid; this.broadcast(m, ws); return; }
    if (m.t === 'chat') {
      const text = String(m.text || '').slice(0, 120).trim();
      if (text) this.broadcast({ t: 'chat', from: a.uid, name: a.name, text });
    }
  }
  async webSocketClose(ws) { this.left(ws); }
  async webSocketError(ws) { this.left(ws); }
  left(ws) {
    try { ws.close(1000, 'bye'); } catch (e) { /* already closed */ }
    const remaining = this.players().filter((p) => p.ws !== ws);
    const list = remaining.map((p) => p.a).sort((x, y) => x.joined - y.joined);
    this.broadcast({ t: 'roster', roster: list.map((x) => ({ id: x.uid, name: x.name, slot: x.slot })), host: list[0] ? list[0].uid : null }, ws);
    this.ctx.waitUntil(this.report(ws));
  }
}
