// =============================================================
//  Multiplayer plan (not active yet)
// -------------------------------------------------------------
//  The game is written so a server can take over later:
//   * Every player, bot and zombie has a string id (p1, b2, z7 ...)
//     and lives in a plain object inside Game (game.js).
//   * Lobbies (see MODES in config.js):
//       - Zombies: 4 players per lobby (one squad). Player 5 starts a new
//         lobby instead of joining — never 8 people in one zombies game.
//       - Team Deathmatch: 12 per lobby, 6v6 IDF (blue) vs PLO (red).
//     In both modes AI bots hold every empty slot and step aside when a
//     real player joins.
//   * Hits are resolved by hitscan rays (Game.hitscan) which a server
//     can replay with the same map colliders (maps.js) for anti-cheat.
//
//  When we add online play this module will:
//   1. connect      -> WebSocket to the match's Lobby (joinLobby below)
//   2. send inputs   -> { t, keys, yaw, pitch, fire, ads } ~30 times a second
//   3. receive state -> snapshots of players/zombies, interpolated on screen
//   4. matchmaking: find a lobby for the chosen mode with a free slot,
//      otherwise create one; bots fill the rest so games start instantly
//
//  Server: Cloudflare Worker + Durable Objects (see /server). One Lobby
//  object per match; joinLobby() below connects to it.
// =============================================================

export class OfflineNet {
  constructor() { this.online = false; }
  connect() { return Promise.resolve(false); }
  sendInput() {}
  onSnapshot() {}
  close() {}
}

export const net = new OfflineNet();

// =============================================================
//  Leaderboards — "global kills" = zombie kills + Team Deathmatch kills.
//  Online: the game server ranks every player. Offline: ranks the
//  accounts saved on this device.
// =============================================================
import { listAccounts, readProfile, currentUser, isOnline, authToken } from './accounts.js';
import { getProfile } from './save.js';
import { api, wsUrl } from './api.js';

export const leaderboard = {
  get online() { return isOnline(); },
  players: 0,
  // returns [{ rank, name, prestige, xp, kills, zombieKills, pvpKills, headshots, bestWave, me }]
  async top(limit = 50) {
    const me = currentUser();
    if (isOnline()) {
      try {
        const d = await api('GET', '/api/leaderboard?limit=' + limit, null, authToken());
        this.players = d.players;
        const rows = d.rows.map((r) => ({ ...r, me: r.name === me }));
        if (d.me && !rows.some((r) => r.me)) rows.push({ ...d.me, me: true, apart: true });
        return rows;
      } catch (e) { /* fall through to this device */ }
    }
    const rows = listAccounts().map((name) => {
      const p = name === me ? getProfile() : readProfile(name);
      const s = (p && p.stats) || {};
      return {
        name, prestige: (p && p.prestige) || 0, xp: (p && p.xp) || 0,
        zombieKills: s.kills || 0, pvpKills: s.pvpKills || 0, headshots: s.headshots || 0, bestWave: s.bestWave || 0,
        kills: (s.kills || 0) + (s.pvpKills || 0), me: name === me,
      };
    });
    rows.sort((a, b) => b.kills - a.kills || b.headshots - a.headshots || a.name.localeCompare(b.name));
    return rows.slice(0, limit).map((r, i) => ({ ...r, rank: i + 1 }));
  },
  // after every match: the profile save already uploads your totals
  async submit() { return isOnline(); },
};

// =============================================================
//  Online lobbies (server side is done: server/src/index.js).
//  Usage:  const lobby = await joinLobby('zombies', { onRoster, onState, onEvent, onChat })
//          lobby.send({ t:'state', ... }); lobby.leave();
//  Next step: send our player's position/shots from game.js and draw
//  the other players from their 'state' messages.
// =============================================================
export async function joinLobby(mode, handlers = {}) {
  const tok = authToken();
  if (!isOnline() || !tok) throw new Error('Online play needs the game server');
  for (let tries = 0; tries < 3; tries++) {
    const m = await api('GET', '/api/match?mode=' + mode, null, tok);
    const ws = new WebSocket(wsUrl(`/api/lobby/${m.lobby}?mode=${mode}&token=${tok}`));
    const result = await new Promise((resolve) => {
      ws.onmessage = (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch (err) { return; }
        if (msg.t === 'welcome') resolve({ ok: true, welcome: msg });
        else if (msg.t === 'error') resolve({ ok: false, error: msg.error });
      };
      ws.onerror = () => resolve({ ok: false, error: 'connection failed' });
      setTimeout(() => resolve({ ok: false, error: 'timeout' }), 8000);
    });
    if (!result.ok) { try { ws.close(); } catch (e) { /* */ } if (result.error === 'full') continue; throw new Error(result.error); }
    const lobby = {
      id: m.lobby, mode, you: result.welcome.you, roster: result.welcome.roster, host: result.welcome.host,
      send(msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); },
      leave() { try { ws.close(1000); } catch (e) { /* */ } },
      get isHost() { return this.host === this.you; },
    };
    ws.onmessage = (e) => {
      let msg; try { msg = JSON.parse(e.data); } catch (err) { return; }
      if (msg.t === 'roster') { lobby.roster = msg.roster; lobby.host = msg.host; handlers.onRoster && handlers.onRoster(lobby); }
      else if (msg.t === 'state') handlers.onState && handlers.onState(msg);
      else if (msg.t === 'event') handlers.onEvent && handlers.onEvent(msg);
      else if (msg.t === 'chat') handlers.onChat && handlers.onChat(msg);
    };
    ws.onclose = (e) => handlers.onClose && handlers.onClose(e.code, e.reason);
    handlers.onRoster && handlers.onRoster(lobby);
    return lobby;
  }
  throw new Error('Every lobby was full, try again');
}
