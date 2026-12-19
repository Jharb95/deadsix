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
//   1. connect(url)  -> WebSocket to a Node server (Colyseus or plain ws)
//   2. send inputs   -> { t, keys, yaw, pitch, fire, ads } ~30 times a second
//   3. receive state -> snapshots of players/zombies, interpolated on screen
//   4. matchmaking: find a lobby for the chosen mode with a free slot,
//      otherwise create one; bots fill the rest so games start instantly
//
//  Note: pages hosted as Claude artifacts can't open WebSockets to other
//  hosts, so the online version will need its own hosting (e.g. GitHub Pages
//  or Netlify for the client + a small server for the match).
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
//  Leaderboards
// -------------------------------------------------------------
//  "Global kills" = zombie kills + Team Deathmatch kills.
//  Until the game server exists there is no shared database, so the board
//  ranks every account saved on THIS device. When multiplayer launches,
//  top() will fetch from the server instead (GET /leaderboard/kills) and
//  submit() will post your totals after each match — the menu stays the same.
// =============================================================
import { listAccounts, readProfile, currentUser } from './accounts.js';
import { getProfile } from './save.js';

export const leaderboard = {
  online: false,
  // returns [{ name, prestige, xp, kills, zombieKills, pvpKills, headshots, bestWave, me }]
  async top(limit = 50) {
    const me = currentUser();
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
    return rows.slice(0, limit);
  },
  // called after every match; a no-op until the server exists
  async submit() { return false; },
};
