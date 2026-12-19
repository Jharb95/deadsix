// Developer mode + in-game debug menu.
// Secret keybind: hold Ctrl + Alt + Shift and press D to switch dev mode on or off
// (remembered in this browser). With dev mode on, press ` (backquote) in a match
// to open the debug menu, and the Developer section shows in Settings.
// Note: the game runs fully in the browser, so this hides the tools from normal
// players but isn't real security — that needs accounts on a server later.
import { getProfile, saveProfile, unlockAll } from './save.js';
import { TOTAL, MAX_LEVEL } from './progression.js';

export const DEBUG = { god: false, ammo: false, enemyAim: 1, allyAim: 1, freezeAI: false };

export function isDevCombo(e) {
  return e.code === 'KeyD' && e.ctrlKey && e.altKey && e.shiftKey;
}

export function toggleDev() {
  const p = getProfile();
  p.dev = !p.dev;
  saveProfile(true);
  return p.dev;
}
export function isDev() { return !!getProfile().dev; }

const $ = (id) => document.getElementById(id);
const AIM_LEVELS = [['Easy', 0.5], ['Normal', 1], ['Hard', 1.5], ['Insane', 2.2]];

export class DebugMenu {
  constructor(getGame) {
    this.getGame = getGame;
    this.el = document.createElement('div');
    this.el.id = 'debug';
    document.getElementById('app').appendChild(this.el);
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    this.open = false;
  }

  toggle(v = !this.open) {
    const g = this.getGame();
    if (!g || !isDev()) return;
    this.open = v;
    g.debugOpen = v;
    this.el.classList.toggle('on', v);
    if (v) { g.keys.clear(); g.mouse.fire = false; g.mouse.ads = false; if (document.pointerLockElement) document.exitPointerLock(); this.render(); }
    else g.requestLock();
  }

  render() {
    const g = this.getGame(); if (!g) return;
    const allies = g.bots.filter((b) => b.team === g.teamId).length;
    const enemies = g.bots.filter((b) => b.team !== g.teamId).length;
    const pill = (key, val) => AIM_LEVELS.map(([n, v]) => `<button class="${DEBUG[key] === v ? 'on' : ''}" data-aim="${key}" data-v="${v}">${n}</button>`).join('');
    const tog = (key, label) => `<button class="tog ${DEBUG[key] ? 'on' : ''}" data-tog="${key}">${label}<b>${DEBUG[key] ? 'ON' : 'OFF'}</b></button>`;
    this.el.innerHTML = `<div class="dbHead"><b>Debug menu</b><span>Press \` to close</span></div>
      <h4>Player</h4>
      <div class="dbGrid">${tog('god', 'God mode')}${tog('ammo', 'Infinite ammo')}</div>
      <h4>Killstreaks</h4>
      <div class="dbGrid"><button data-act="streak" data-v="uav">Give UAV</button><button data-act="streak" data-v="armor">Give +50 HP</button><button data-act="streak" data-v="gdeagle">Give Gold Deagle</button><button data-act="streak" data-v="all">Give all 3</button></div>
      ${g.isTdm ? '' : `<h4>Zombies · wave ${g.wave.n}</h4>
      <div class="dbGrid"><button data-act="skip">Skip wave</button><button data-act="killall">Kill all zombies</button><button data-act="spawn" data-v="walker">Spawn 5 walkers</button><button data-act="spawn" data-v="runner">Spawn 5 runners</button><button data-act="spawn" data-v="brute">Spawn 2 brutes</button><button data-act="lives">+10 squad lives</button><button data-act="points">+5,000 points</button></div>`}
      <h4>AI · ${allies} ${allies === 1 ? 'ally' : 'allies'}${g.isTdm ? ` · ${enemies} ${enemies === 1 ? 'enemy' : 'enemies'}` : ''}</h4>
      <div class="dbGrid"><button data-act="addAlly">Add ally</button><button data-act="remAlly">Remove ally</button>${g.isTdm ? '<button data-act="addEnemy">Add enemy</button><button data-act="remEnemy">Remove enemy</button>' : ''}<button data-act="remAll">Remove all AI</button>${tog('freezeAI', 'Freeze AI')}</div>
      <h4>${g.isTdm ? 'Enemy aim' : 'AI aim'}</h4><div class="dbPills">${pill(g.isTdm ? 'enemyAim' : 'allyAim')}</div>
      ${g.isTdm ? `<h4>Ally aim</h4><div class="dbPills">${pill('allyAim')}</div>` : ''}
      <h4>Profile</h4>
      <div class="dbGrid"><button data-act="xp" data-v="5000">Give 5,000 XP</button><button data-act="xp" data-v="max">Jump to level 55</button><button data-act="unlock">Unlock all skins</button><button data-act="bucks">+1,000 T-Bucks</button><button data-act="close">Close</button></div>`;
  }

  onClick(e) {
    const t = e.target.closest('button'); if (!t) return;
    const g = this.getGame(); if (!g) return;
    const d = t.dataset;
    if (d.tog) DEBUG[d.tog] = !DEBUG[d.tog];
    else if (d.aim) DEBUG[d.aim] = +d.v;
    else if (d.act === 'close') { this.toggle(false); return; }
    else if (d.act === 'streak') { for (const id of d.v === 'all' ? ['uav', 'armor', 'gdeagle'] : [d.v]) { g.p.ready[id] = true; g.p.used[id] = false; } }
    else if (d.act === 'skip') g.debugSkipWave();
    else if (d.act === 'killall') g.debugKillAll();
    else if (d.act === 'spawn') g.debugSpawn(d.v, d.v === 'brute' ? 2 : 5);
    else if (d.act === 'lives') g.tickets += 10;
    else if (d.act === 'points') { g.addPoints(5000); return; }
    else if (d.act === 'bucks') { const p = getProfile(); p.tbucks = (p.tbucks || 0) + 1000; saveProfile(); t.textContent = `T-Bucks: ${p.tbucks.toLocaleString()}`; return; }
    else if (d.act === 'addAlly') g.debugAddBot(false);
    else if (d.act === 'remAlly') g.debugRemoveBot(false);
    else if (d.act === 'addEnemy') g.debugAddBot(true);
    else if (d.act === 'remEnemy') g.debugRemoveBot(true);
    else if (d.act === 'remAll') { while (g.bots.length) g.debugRemoveBot(null); }
    else if (d.act === 'xp') { g.grantXP(d.v === 'max' ? Math.max(0, TOTAL[MAX_LEVEL] - (getProfile().xp || 0)) : +d.v, 'Debug'); return; }
    else if (d.act === 'unlock') { unlockAll(); t.textContent = 'Unlocked'; return; }
    this.render();
  }
}
