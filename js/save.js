// Profile, stats and challenge progress (saved in this browser)
import { SAVE_KEY, DEFAULT_UNLOCKS, CHALLENGES, WEAPON_SKINS, OPERATOR_SKINS, PRIMARIES, SECONDARIES, MELEE, MODES } from './config.js';

function defaults() {
  return {
    version: 1,
    name: 'Player',
    team: 'IDF',
    map: 'outpost',
    mode: 'zombies',
    xp: 0,
    prestige: 0,
    loadout: { primary: 'tavor', secondary: 'jericho', melee: 'knife' },
    weaponSkins: {},            // gunId -> skinId
    operatorSkin: 'standard',
    unlocked: [...DEFAULT_UNLOCKS],
    completed: [],              // challenge ids
    tbucks: 0,                  // Store currency, earned by winning TDM matches
    boxes: { backpack: 0, chest: 0, reliquary: 0 },
    stats: { kills: 0, headshots: 0, deaths: 0, games: 0, bestWave: 0, uavs: 0, gdeagles: 0, pvpKills: 0, pvpWins: 0 },
    settings: { sens: 1, fov: 80, volume: 0.7, quality: 'high', showFps: false, voice: true },
  };
}

let profile = null;
let saveTimer = 0;
// Each account saves under its own key (see accounts.js). null = not logged in yet: nothing is saved.
let saveKey = null;
export { SAVE_KEY };

export function loadProfile(fallback, key = null) {
  saveKey = key;
  let data = null;
  try { data = key ? JSON.parse(localStorage.getItem(key) || 'null') : null; } catch (e) { data = null; }
  if (!data && fallback) data = fallback;
  const d = defaults();
  profile = Object.assign(d, data || {});
  profile.loadout = Object.assign(d.loadout, (data && data.loadout) || {});
  profile.stats = Object.assign(defaults().stats, (data && data.stats) || {});
  profile.settings = Object.assign(defaults().settings, (data && data.settings) || {});
  profile.boxes = Object.assign(defaults().boxes, (data && data.boxes) || {});
  if (!(profile.tbucks >= 0)) profile.tbucks = 0;
  for (const u of DEFAULT_UNLOCKS) if (!profile.unlocked.includes(u)) profile.unlocked.push(u);
  if (!PRIMARIES.includes(profile.loadout.primary)) profile.loadout.primary = 'tavor';
  if (!SECONDARIES.includes(profile.loadout.secondary)) profile.loadout.secondary = 'jericho';
  if (!MELEE.includes(profile.loadout.melee)) profile.loadout.melee = 'knife';
  if (!MODES[profile.mode]) profile.mode = 'zombies';
  return profile;
}

export function getProfile() { return profile; }

// accounts.js plugs in the cloud upload here when the game server is online
let cloudSave = null;
export function setCloudSave(fn) { cloudSave = fn; }

export function saveProfile(now) {
  if (!profile) return;
  clearTimeout(saveTimer);
  if (!saveKey) return;
  const key = saveKey;
  const write = () => {
    profile.savedAt = Date.now();
    try { localStorage.setItem(key, JSON.stringify(profile)); } catch (e) { /* storage blocked: progress lasts this session */ }
    if (cloudSave) cloudSave(profile, now);
  };
  if (now) write(); else saveTimer = setTimeout(write, 400);
}

export function isUnlocked(key) { return profile.unlocked.includes(key); }

export function getWeaponSkin(gunId) {
  const s = profile.weaponSkins[gunId] || 'factory';
  return isUnlocked('w:' + s) ? s : 'factory';
}

export function addStat(key, n = 1) {
  profile.stats[key] = (profile.stats[key] || 0) + n;
  return checkChallenges();
}

export function setStatMax(key, v) {
  if ((profile.stats[key] || 0) < v) { profile.stats[key] = v; return checkChallenges(); }
  return [];
}

export function challengeProgress(c) {
  return Math.min(c.target, profile.stats[c.stat] || 0);
}

// Returns newly completed challenges
export function checkChallenges() {
  const done = [];
  for (const c of CHALLENGES) {
    if (profile.completed.includes(c.id)) continue;
    if ((profile.stats[c.stat] || 0) >= c.target) {
      profile.completed.push(c.id);
      if (!profile.unlocked.includes(c.reward)) profile.unlocked.push(c.reward);
      done.push(c);
    }
  }
  if (done.length) saveProfile();
  return done;
}

export function rewardInfo(key) {
  const [kind, id] = key.split(':');
  if (kind === 'w') { const s = WEAPON_SKINS.find((x) => x.id === id); return { kind: 'Weapon skin', name: s ? s.name : id, rarity: s && s.rarity }; }
  const s = OPERATOR_SKINS.find((x) => x.id === id);
  return { kind: 'Operator skin', name: s ? s.name : id, rarity: s && s.rarity };
}

export function unlockAll() {
  for (const s of WEAPON_SKINS) if (!profile.unlocked.includes('w:' + s.id)) profile.unlocked.push('w:' + s.id);
  for (const s of OPERATOR_SKINS) if (!profile.unlocked.includes('o:' + s.id)) profile.unlocked.push('o:' + s.id);
  saveProfile(true);
}

export function resetProgress() {
  const keepSettings = profile.settings, name = profile.name;
  profile = Object.assign(defaults(), { settings: keepSettings, name });
  saveProfile(true);
  return profile;
}
