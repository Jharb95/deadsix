// =============================================================
//  DEAD SIX — game data (guns, skins, streaks, challenges, teams)
//  Edit this file to tune balance or add new content.
// =============================================================

export const GAME_NAME = 'DEAD SIX';
export const SAVE_KEY = 'deadsix.profile.v1';

// Game server (Cloudflare Worker in /server). Paste the URL Cloudflare gives you
// after deploying, e.g. 'https://deadsix-api.yourname.workers.dev'. Leave it empty
// and the game keeps accounts in this browser only.
export const API_URL = '';

// Game modes. Lobby sizes are what multiplayer will use later:
//  zombies -> 4 players per lobby (one squad); a 5th player opens a new lobby
//  tdm     -> 12 players per lobby (6v6); AI bots fill empty slots until people join
export const MODES = {
  zombies: { id: 'zombies', name: 'Zombie Survival', short: 'Zombies', squad: 4, lobby: 4, desc: 'Your 4-operator squad holds the line against endless waves.' },
  range: { id: 'range', name: 'Training Range', short: 'Range', lobby: 1, desc: 'Three wooden targets at 10, 25 and 50 m to learn each gun\'s recoil. No AI, no XP.' },
  tdm: { id: 'tdm', name: 'Team Deathmatch', short: '6v6 TDM', teamSize: 6, lobby: 12, scoreLimit: 50, timeLimit: 600, desc: 'IDF vs PLO, 6v6. First team to 50 kills wins. AI fills empty slots.' },
};

export const TEAMS = {
  IDF: { id: 'IDF', name: 'IDF', color: 0x2f7bff, css: '#2f7bff', light: '#8ab4ff' },
  PLO: { id: 'PLO', name: 'PLO', color: 0xe23b3b, css: '#e23b3b', light: '#ff9a9a' },
};

// Player tuning (everyone spawns with 100 HP)
export const PLAYER = {
  baseHp: 100,
  eye: 1.62,
  crouchEye: 1.1,
  radius: 0.35,
  height: 1.8,
  walk: 5.6,
  sprint: 8.2,
  crouch: 2.8,
  jump: 6.6,
  gravity: 20,
  regenDelay: 4,
  regenRate: 35,
};

// cls is used for challenges (kills_AR, kills_SMG ...)
// spread values are radians; recoil is camera kick in radians per shot
// gun = model from the Flat Guns packs (guns.js); model = block-gun fallback shape (weapons.js)
export const WEAPONS = {
  tavor: { id: 'tavor', name: 'M4A1', cls: 'AR', slot: 'primary', dmg: 28, head: 2, rpm: 780, auto: true, mag: 30, reserve: 150, reload: 2.1, spread: 0.035, adsSpread: 0.005, recoil: 0.011, adsFov: 52, speedMul: 0.96, sound: 'rifle', model: 'bullpup', gun: 'Rifle_Assault_West', sightY: 0.085, desc: 'Fast firing carbine with low recoil.' },
  ak47: { id: 'ak47', name: 'AK-47', cls: 'AR', slot: 'primary', dmg: 34, head: 2, rpm: 600, auto: true, mag: 30, reserve: 150, reload: 2.3, spread: 0.038, adsSpread: 0.007, recoil: 0.017, adsFov: 52, speedMul: 0.95, sound: 'rifle2', model: 'ak', gun: 'Rifle_Assault_East', sightY: 0.062, desc: 'Hard hitting rifle with heavy kick.' },
  scar: { id: 'scar', name: 'SCAR-H', cls: 'AR', slot: 'primary', dmg: 45, head: 2, rpm: 520, auto: true, mag: 20, reserve: 120, reload: 2.4, spread: 0.035, adsSpread: 0.005, recoil: 0.021, adsFov: 50, speedMul: 0.93, sound: 'rifle2', model: 'ak', gun: 'Rifle_Battle_West', desc: 'Battle rifle. Big damage, small magazine.' },
  uzi: { id: 'uzi', name: 'Uzi', cls: 'SMG', slot: 'primary', dmg: 21, head: 1.8, rpm: 950, auto: true, mag: 32, reserve: 192, reload: 1.7, spread: 0.045, adsSpread: 0.012, recoil: 0.008, adsFov: 62, speedMul: 1.06, sound: 'smg', model: 'uzi', gun: 'SMG_Compact_East', sightY: 0.06, desc: 'Bullet hose. Best when they get close.' },
  mp5: { id: 'mp5', name: 'MP5', cls: 'SMG', slot: 'primary', dmg: 24, head: 1.8, rpm: 800, auto: true, mag: 30, reserve: 180, reload: 2.0, spread: 0.04, adsSpread: 0.009, recoil: 0.007, adsFov: 60, speedMul: 1.04, sound: 'smg', model: 'uzi', gun: 'SMG_Full_West', desc: 'Steady SMG that still works at mid range.' },
  negev: { id: 'negev', name: 'RPK LMG', cls: 'LMG', slot: 'primary', dmg: 29, head: 2, rpm: 720, auto: true, mag: 75, reserve: 225, reload: 3.8, spread: 0.05, adsSpread: 0.01, recoil: 0.011, adsFov: 54, speedMul: 0.87, sound: 'lmg', model: 'lmg', gun: 'Rifle_Battle_East', sightY: 0.078, desc: '75 round drum. Slow to move, never stops shooting.' },
  m24: { id: 'm24', name: 'Barrett .50', cls: 'Sniper', slot: 'primary', dmg: 160, head: 3, rpm: 60, auto: false, mag: 5, reserve: 30, reload: 3.1, spread: 0.09, adsSpread: 0.0, recoil: 0.06, adsFov: 20, scope: true, speedMul: 0.86, sound: 'sniper', model: 'sniper', gun: 'Sniper_Material_West', sightY: 0.095, pierce: 3, desc: '.50 cal. Punches through three targets.' },
  svd: { id: 'svd', name: 'SVD Dragunov', cls: 'Sniper', slot: 'primary', dmg: 82, head: 2.6, rpm: 220, auto: false, mag: 10, reserve: 50, reload: 2.6, spread: 0.08, adsSpread: 0.0015, recoil: 0.03, adsFov: 30, scope: true, speedMul: 0.92, sound: 'sniper', model: 'sniper', gun: 'Sniper_Rifle_East', pierce: 2, desc: 'Semi-auto marksman rifle. Fast follow-up shots.' },
  m1014: { id: 'm1014', name: 'Saiga-12', cls: 'Shotgun', slot: 'primary', dmg: 17, pellets: 9, head: 1.5, rpm: 200, auto: false, mag: 8, reserve: 48, reload: 2.6, spread: 0.085, adsSpread: 0.06, recoil: 0.04, adsFov: 66, speedMul: 0.96, sound: 'shotgun', model: 'shotgun', gun: 'Shotgun_Auto_East', sightY: 0.06, desc: 'Semi-auto shotgun with a box magazine.' },
  aa12: { id: 'aa12', name: 'AA-12', cls: 'Shotgun', slot: 'primary', dmg: 13, pellets: 8, head: 1.5, rpm: 300, auto: true, mag: 20, reserve: 60, reload: 3.2, spread: 0.1, adsSpread: 0.075, recoil: 0.035, adsFov: 66, speedMul: 0.92, sound: 'shotgun', model: 'shotgun', gun: 'Shotgun_Auto_West', desc: 'Full-auto shotgun with a 20 round drum.' },
  m870: { id: 'm870', name: 'M870', cls: 'Shotgun', slot: 'primary', dmg: 20, pellets: 10, head: 1.5, rpm: 75, auto: false, mag: 6, reserve: 36, reload: 3.0, spread: 0.075, adsSpread: 0.055, recoil: 0.045, adsFov: 66, speedMul: 0.98, sound: 'shotgun', model: 'shotgun', gun: 'Shotgun_Pump_East', pump: true, desc: 'Pump action. One shot drops a walker.' },
  jericho: { id: 'jericho', name: 'Jericho 941', cls: 'Pistol', slot: 'secondary', dmg: 32, head: 2, rpm: 420, auto: false, mag: 12, reserve: 72, reload: 1.4, spread: 0.03, adsSpread: 0.007, recoil: 0.02, adsFov: 66, speedMul: 1.08, sound: 'pistol', model: 'pistol', gun: 'Pistol_Full_West', sightY: 0.05, desc: 'Reliable semi-auto sidearm.' },
  glock: { id: 'glock', name: 'Glock 18', cls: 'Pistol', slot: 'secondary', dmg: 19, head: 1.8, rpm: 1000, auto: true, mag: 20, reserve: 100, reload: 1.5, spread: 0.05, adsSpread: 0.016, recoil: 0.009, adsFov: 66, speedMul: 1.08, sound: 'pistol', model: 'pistol', gun: 'Pistol_Compact_West', sightY: 0.05, desc: 'Full auto machine pistol.' },
  // Killstreak weapon — not selectable in the loadout
  gdeagle: { id: 'gdeagle', name: 'Golden Desert Eagle', cls: 'Streak', slot: 'streak', dmg: 99999, oneShot: true, head: 1, rpm: 220, auto: false, mag: 4, reserve: 0, reload: 0, spread: 0.02, adsSpread: 0.001, recoil: 0.07, adsFov: 60, speedMul: 1.05, sound: 'deagle', model: 'deagle', gun: 'Pistol_Full_East', gunScale: 1.2, sightY: 0.058, pierce: 3, desc: 'One shot, one kill. Four bullets.' },
  // Throwables (G = frag, Q = flashbang)
  frag: { id: 'frag', name: 'Frag Grenade', cls: 'Lethal', slot: 'lethal', dmg: 170 },
  flash: { id: 'flash', name: 'Flashbang', cls: 'Tactical', slot: 'tactical', dmg: 0 },
  // ---- Scavenged: Quaternius "Zombie Apocalypse Kit" guns (CC0) — their own loadout category
  // apoc = model in assets/apoc, apocScale = shrink (the kit is built for chunky cartoon hands)
  scrifle: { id: 'scrifle', name: 'Scrap Rifle', cls: 'AR', cat: 'Scavenged', slot: 'primary', dmg: 38, head: 2, rpm: 560, auto: true, mag: 30, reserve: 150, reload: 2.5, spread: 0.04, adsSpread: 0.008, recoil: 0.018, adsFov: 52, speedMul: 0.94, sound: 'rifle2', model: 'ak', apoc: 'Rifle', apocScale: 0.5, adsZ: -0.6, dotRaise: 0.012, desc: 'Taped-together battle rifle with a spiked stock. Hits hard, kicks harder.' },
  scsmg: { id: 'scsmg', name: 'Scrap SMG', cls: 'SMG', cat: 'Scavenged', slot: 'primary', dmg: 22, head: 1.8, rpm: 880, auto: true, mag: 36, reserve: 216, reload: 1.9, spread: 0.046, adsSpread: 0.012, recoil: 0.008, adsFov: 62, speedMul: 1.05, sound: 'smg', model: 'uzi', apoc: 'SMG', apocScale: 0.5, desc: 'Garage-built bullet hose with a long 36 round mag.' },
  scshotgun: { id: 'scshotgun', name: 'Sawn-Off', cls: 'Shotgun', cat: 'Scavenged', slot: 'primary', dmg: 21, pellets: 10, head: 1.5, rpm: 140, auto: false, mag: 4, reserve: 36, reload: 2.4, spread: 0.11, adsSpread: 0.085, recoil: 0.05, adsFov: 68, speedMul: 1.02, sound: 'shotgun', model: 'shotgun', apoc: 'Shotgun', apocScale: 0.56, desc: 'Sawn-off with a bike-grip stock. Devastating up close, useless far away.' },
  scpistol: { id: 'scpistol', name: 'Bayonet Pistol', cls: 'Pistol', cat: 'Scavenged', slot: 'secondary', dmg: 30, head: 2, rpm: 380, auto: false, mag: 10, reserve: 60, reload: 1.5, spread: 0.032, adsSpread: 0.008, recoil: 0.022, adsFov: 66, speedMul: 1.07, sound: 'pistol', model: 'pistol', apoc: 'Pistol', apocScale: 0.42, desc: 'Sidearm with a combat knife strapped under the barrel.' },

  // ---- Melee (V or F). Also from the Zombie Apocalypse Kit.
  // swing = seconds per attack, hitAt = when in the swing it connects, range = metres, cleave = how many it can hit
  knife: { id: 'knife', name: 'Combat Knife', cls: 'Knife', slot: 'melee', dmg: 200, swing: 0.45, hitAt: 0.38, range: 2.0, cleave: 1, style: 'stab', apoc: 'Knife', apocScale: 0.6, desc: 'Fastest swing. One stab drops early zombies and any soldier.' },
  axe: { id: 'axe', name: 'Fire Axe', cls: 'Knife', slot: 'melee', dmg: 320, swing: 0.7, hitAt: 0.45, range: 2.3, cleave: 2, style: 'chop', heavy: true, apoc: 'Axe', apocScale: 0.55, desc: 'Overhead chop that splits two zombies at once.' },
  spear: { id: 'spear', name: 'Spear', cls: 'Knife', slot: 'melee', dmg: 230, swing: 0.6, hitAt: 0.42, range: 3.3, cleave: 2, style: 'thrust', apoc: 'Spear', apocScale: 0.55, desc: 'Longest reach. Skewers two in a line.' },
  batbarbed: { id: 'batbarbed', name: 'Barbed Bat', cls: 'Knife', slot: 'melee', dmg: 260, swing: 0.62, hitAt: 0.45, range: 2.4, cleave: 3, style: 'swing', heavy: true, apoc: 'WoodenBat_Barbed', apocScale: 0.6, desc: 'Barbed-wire bat. Wide swing hits up to three.' },
  batsaw: { id: 'batsaw', name: 'Saw Bat', cls: 'Knife', slot: 'melee', dmg: 285, swing: 0.66, hitAt: 0.45, range: 2.4, cleave: 3, style: 'swing', heavy: true, apoc: 'WoodenBat_Saw', apocScale: 0.6, desc: 'A bat with a circular saw blade bolted on.' },
  guitar: { id: 'guitar', name: 'Electric Guitar', cls: 'Knife', slot: 'melee', dmg: 400, swing: 0.85, hitAt: 0.5, range: 2.6, cleave: 4, style: 'chop', heavy: true, apoc: 'Guitar', apocScale: 0.5, desc: 'Slowest swing, biggest hit. Flattens a whole crowd.' },
};

// Grenades: how many you spawn with, fuse time, blast radius
export const GRENADES = {
  frag: { count: 2, fuse: 2.2, radius: 6.5, maxDmg: 170, key: 'G' },
  flash: { count: 2, fuse: 1.4, radius: 14, blind: 3.2, key: 'Q' },
};

export const PRIMARIES = ['tavor', 'ak47', 'scar', 'uzi', 'mp5', 'negev', 'm24', 'svd', 'm1014', 'aa12', 'm870', 'scrifle', 'scsmg', 'scshotgun'];
export const SECONDARIES = ['jericho', 'glock', 'scpistol'];
// ---- Zombies economy (Call of Duty style points)
export const ZOMBIE_ECON = { start: 500, hit: 10, kill: 60, head: 100, melee: 130, boxCost: 950, ammoMul: 0.5 };
// Chalk wall-buys per map: [weapon, price]. Ammo for a gun you already have costs half.
export const WALL_BUYS = {
  default: [['m870', 500], ['mp5', 1000], ['scsmg', 1100], ['ak47', 1200], ['tavor', 1200], ['svd', 1500]],
  village: [['m870', 500], ['uzi', 1000], ['scshotgun', 750], ['ak47', 1200], ['scrifle', 1300], ['negev', 1750]],
  warehouse: [['m870', 500], ['mp5', 1000], ['scsmg', 1100], ['tavor', 1200], ['scrifle', 1300], ['aa12', 1750]],
  crossroads: [['m870', 500], ['uzi', 1000], ['scshotgun', 750], ['scsmg', 1100], ['ak47', 1200], ['scar', 1400], ['svd', 1500]],
};
export const SCAVENGED = ['scrifle', 'scsmg', 'scshotgun', 'scpistol'];
export const MELEE = ['knife', 'axe', 'spear', 'batbarbed', 'batsaw', 'guitar'];

export const RARITY = {
  Common: '#9aa3ad', Uncommon: '#4fbf6a', Rare: '#3d8bff', Epic: '#a463ff', Legendary: '#ffb020', Mythic: '#4de8ff',
};

// Procedural camo skins (drawn on a canvas at runtime — see textures.js)
export const WEAPON_SKINS = [
  { id: 'factory', name: 'Factory', type: 'solid', colors: ['#454a52'], rarity: 'Common' },
  { id: 'woodland', name: 'Woodland', type: 'camo', colors: ['#4a5530', '#6e5b3a', '#28311d', '#8f8c5e'], rarity: 'Uncommon' },
  { id: 'desert', name: 'Desert Storm', type: 'camo', colors: ['#c9a96f', '#a5844f', '#e3cd9c', '#7b6340'], rarity: 'Uncommon' },
  { id: 'urban', name: 'Urban Digital', type: 'digital', colors: ['#5c6067', '#8b9097', '#393c41', '#b5b9be'], rarity: 'Rare' },
  { id: 'arctic', name: 'Arctic', type: 'digital', colors: ['#eef3f6', '#bccad3', '#8a9ba8', '#ffffff'], rarity: 'Rare' },
  { id: 'tiger', name: 'Tiger', type: 'tiger', colors: ['#e2801f', '#161616'], rarity: 'Rare' },
  { id: 'bloodmoon', name: 'Blood Moon', type: 'camo', colors: ['#5b0c0c', '#901515', '#2b0606', '#c62222'], rarity: 'Epic' },
  { id: 'toxic', name: 'Toxic', type: 'toxic', colors: ['#16240f', '#7dff3a'], rarity: 'Epic' },
  { id: 'gold', name: 'Gold', type: 'gold', rarity: 'Legendary' },
  { id: 'cobalt', name: 'Cobalt', type: 'camo', colors: ['#14284a', '#2f5fae', '#0b1630', '#5f8fe0'], rarity: 'Rare' },
  { id: 'ember', name: 'Ember', type: 'tiger', colors: ['#2a0e06', '#ff6a1a'], rarity: 'Epic' },
  { id: 'diamond', name: 'Diamond', type: 'diamond', rarity: 'Mythic' },
  // loot-box exclusives (open Backpacks, Chests and Reliquaries in the Store)
  { id: 'jungle', name: 'Jungle', type: 'camo', colors: ['#2f4a24', '#476b2e', '#1b2b14', '#6b8f3f'], rarity: 'Common', loot: true },
  { id: 'slate', name: 'Slate', type: 'camo', colors: ['#3b4148', '#555d66', '#2a2e33', '#6f7882'], rarity: 'Common', loot: true },
  { id: 'navy', name: 'Navy Digital', type: 'digital', colors: ['#1d2a3d', '#33465e', '#0f1724', '#506a8a'], rarity: 'Uncommon', loot: true },
  { id: 'sand', name: 'Dune Digital', type: 'digital', colors: ['#d8c39a', '#b89f72', '#efe0bd', '#8d7652'], rarity: 'Uncommon', loot: true },
  { id: 'sakura', name: 'Sakura', type: 'camo', colors: ['#f6c1d1', '#e58aa8', '#fbe3ea', '#b85476'], rarity: 'Rare', loot: true },
  { id: 'zebra', name: 'Zebra', type: 'tiger', colors: ['#f2f2f2', '#141414'], rarity: 'Rare', loot: true },
  { id: 'neon', name: 'Neon Tiger', type: 'tiger', colors: ['#0c0418', '#ff2bd6'], rarity: 'Epic', loot: true },
  { id: 'venom', name: 'Venom', type: 'toxic', colors: ['#10061a', '#b04bff'], glow: '#9b30ff', rarity: 'Epic', loot: true },
  { id: 'inferno', name: 'Inferno', type: 'toxic', colors: ['#1a0500', '#ff5a00'], glow: '#ff4a00', rarity: 'Legendary', loot: true },
  { id: 'galaxy', name: 'Galaxy', type: 'camo', colors: ['#0b0620', '#2a1458', '#06030f', '#6a3fd1'], rarity: 'Legendary', loot: true },
];

// Operator skins tint the Soldier model. 'standard' uses your team colour.
export const OPERATOR_SKINS = [
  { id: 'standard', name: 'Team Standard', tint: null, rarity: 'Common' },
  { id: 'desertops', name: 'Desert Ops', tint: '#e0c08a', rarity: 'Uncommon' },
  { id: 'ghillie', name: 'Ghillie', tint: '#7d9a45', rarity: 'Rare' },
  { id: 'arcticops', name: 'Arctic Ops', tint: '#f2f6fa', rarity: 'Rare' },
  { id: 'nightops', name: 'Night Ops', tint: '#4a4e58', rarity: 'Epic' },
  { id: 'hunter', name: 'Zombie Hunter', tint: '#b02a2a', emissive: '#2a0000', rarity: 'Epic' },
  { id: 'urbanops', name: 'Urban Ops', tint: '#8fa3a8', rarity: 'Rare' },
  { id: 'commander', name: 'Gold Commander', tint: '#ffcf5a', metal: 0.75, rarity: 'Legendary' },
  // loot-box exclusives
  { id: 'olive', name: 'Olive Drab', tint: '#6b6a3e', rarity: 'Common', loot: true },
  { id: 'scrapper', name: 'Scrapper', tint: '#7a5a3c', rarity: 'Uncommon', loot: true },
  { id: 'crimson', name: 'Crimson Guard', tint: '#8e1b24', rarity: 'Rare', loot: true },
  { id: 'glacier', name: 'Glacier', tint: '#9fd8ff', emissive: '#0a2a3a', rarity: 'Epic', loot: true },
  { id: 'shadow', name: 'Shadow', tint: '#202228', metal: 0.35, rarity: 'Epic', loot: true },
  { id: 'royal', name: 'Royal Purple', tint: '#6b3fb5', emissive: '#14052a', rarity: 'Legendary', loot: true },
  { id: 'chrome', name: 'Chrome', tint: '#d8dde3', metal: 0.9, rarity: 'Legendary', loot: true },
];

// ---- Store: loot boxes bought with T-Bucks (earned by placing top 3 / on the winning team in TDM)
// odds = chance per item of each rarity. Duplicates turn back into T-Bucks.
export const LOOT_BOXES = [
  { id: 'backpack', name: 'Backpack', tag: 'Common loot box', price: 100, items: 1, color: '#2f7fe0', odds: { Common: 45, Uncommon: 33, Rare: 16, Epic: 5, Legendary: 1 } },
  { id: 'chest', name: 'Chest', tag: 'Premium loot box', price: 250, items: 2, color: '#a14fd6', odds: { Uncommon: 30, Rare: 40, Epic: 22, Legendary: 8 } },
  { id: 'reliquary', name: 'Reliquary', tag: 'Premium loot box', price: 500, items: 3, color: '#ff7a1a', odds: { Rare: 40, Epic: 40, Legendary: 20 }, guarantee: 'Epic' },
];
export const DUPE_REFUND = { Common: 10, Uncommon: 15, Rare: 30, Epic: 60, Legendary: 120, Mythic: 200 };
// TDM payout by your place on the WINNING team (by score). Losing team gets nothing.
export const TBUCKS_PLACES = [100, 75, 50];
export const TBUCKS_REST = 25;

export const DEFAULT_UNLOCKS = ['w:factory', 'o:standard'];

// Killstreaks — earned once per life by kills without dying
export const KILLSTREAKS = [
  { id: 'uav', name: 'UAV', kills: 3, key: '3', desc: 'Shows every enemy on your minimap for 30 seconds.', icon: 'uav' },
  { id: 'armor', name: '+50 Health', kills: 5, key: '4', desc: 'Boosts you to 150 HP until you die.', icon: 'health' },
  { id: 'gdeagle', name: 'Golden Deagle', kills: 7, key: '5', desc: 'One-shot kill pistol. Only 4 bullets.', icon: 'deagle' },
];
export const UAV_TIME = 30;

// Challenges — the stat names are tracked in save.js
// stat keys: kills (zombie kills), pvpKills, kills_<class> (both modes), headshots (both modes), bestWave, uavs, gdeagles, pvpWins
export const CHALLENGES = [
  { id: 'c_kills50', name: 'Undertaker', desc: 'Kill 50 zombies', stat: 'kills', target: 50, reward: 'w:woodland' },
  { id: 'c_pistol40', name: 'Sidearm Specialist', desc: 'Get 40 pistol kills', stat: 'kills_Pistol', target: 40, reward: 'o:desertops' },
  { id: 'c_head25', name: 'Headhunter', desc: 'Get 25 headshot kills', stat: 'headshots', target: 25, reward: 'w:urban' },
  { id: 'c_ar100', name: 'Rifleman', desc: 'Get 100 assault rifle kills', stat: 'kills_AR', target: 100, reward: 'w:desert' },
  { id: 'c_smg75', name: 'Spray and Pray', desc: 'Get 75 SMG kills', stat: 'kills_SMG', target: 75, reward: 'w:tiger' },
  { id: 'c_sniper30', name: 'Overwatch', desc: 'Get 30 sniper kills', stat: 'kills_Sniper', target: 30, reward: 'w:arctic' },
  { id: 'c_shotgun50', name: 'Close Quarters', desc: 'Get 50 shotgun kills', stat: 'kills_Shotgun', target: 50, reward: 'w:bloodmoon' },
  { id: 'c_uav5', name: 'Eyes in the Sky', desc: 'Call in 5 UAVs', stat: 'uavs', target: 5, reward: 'o:ghillie' },
  { id: 'c_lmg100', name: 'Suppressor', desc: 'Get 100 LMG kills', stat: 'kills_LMG', target: 100, reward: 'o:arcticops' },
  { id: 'c_knife20', name: 'Cold Steel', desc: 'Get 20 melee kills', stat: 'kills_Knife', target: 20, reward: 'o:hunter' },
  { id: 'c_wave10', name: 'Holdout', desc: 'Reach wave 10 in Zombies', stat: 'bestWave', target: 10, reward: 'w:toxic' },
  { id: 'c_wave15', name: 'Last Stand', desc: 'Reach wave 15 in Zombies', stat: 'bestWave', target: 15, reward: 'o:nightops' },
  { id: 'c_pvp50', name: 'Frontline', desc: 'Get 50 kills in Team Deathmatch', stat: 'pvpKills', target: 50, reward: 'w:cobalt' },
  { id: 'c_win3', name: 'Victory Lap', desc: 'Win 3 Team Deathmatch games', stat: 'pvpWins', target: 3, reward: 'o:urbanops' },
  { id: 'c_pvp250', name: 'Warlord', desc: 'Get 250 kills in Team Deathmatch', stat: 'pvpKills', target: 250, reward: 'w:ember' },
  { id: 'c_gdk10', name: 'Midas Touch', desc: 'Get 10 kills with the Golden Deagle', stat: 'kills_Streak', target: 10, reward: 'w:gold' },
  { id: 'c_gde5', name: 'Unstoppable', desc: 'Earn the Golden Deagle 5 times', stat: 'gdeagles', target: 5, reward: 'o:commander' },
  { id: 'c_kills1000', name: 'Apocalypse Veteran', desc: 'Kill 1,000 zombies', stat: 'kills', target: 1000, reward: 'w:diamond' },
];

// Zombie types
export const ZOMBIES = {
  walker: { hp: 120, speed: 1.9, dmg: 20, scale: 1, color: 0x667a4c, joints: 0x3b2a20, anim: 'walk', reward: 100 },
  runner: { hp: 85, speed: 4.5, dmg: 15, scale: 0.95, color: 0x8f9f72, joints: 0x4a2c24, anim: 'run', reward: 120 },
  brute: { hp: 450, speed: 1.5, dmg: 35, scale: 1.32, color: 0x46553a, joints: 0x2a1c16, anim: 'walk', reward: 250 },
};

export const SQUAD_NAMES = ['Viper', 'Ghost', 'Hawk', 'Ranger', 'Atlas', 'Nomad', 'Raven', 'Saber', 'Bishop', 'Cobra', 'Falcon', 'Reaper', 'Wolf', 'Titan', 'Onyx', 'Specter', 'Jackal', 'Mako', 'Rook', 'Blaze', 'Havoc', 'Kodiak'];
export const START_TICKETS = 15;   // shared squad lives in Zombies
export const BOT_GUNS = ['ak47', 'tavor', 'scar', 'uzi', 'mp5', 'negev', 'm1014', 'm870', 'svd', 'm24', 'scrifle', 'scsmg'];
