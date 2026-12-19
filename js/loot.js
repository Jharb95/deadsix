// T-Bucks and loot boxes.
// You earn T-Bucks in Team Deathmatch only when your team wins: 1st on your team 100, 2nd 75,
// 3rd 50, everyone else on the winning team 25. The losing team gets nothing.
// Spend them in the Store on Backpacks, Chests and Reliquaries full of weapon camos and operator skins.
import { WEAPON_SKINS, OPERATOR_SKINS, LOOT_BOXES, DUPE_REFUND, TBUCKS_PLACES, TBUCKS_REST } from './config.js';
import { getProfile, saveProfile } from './save.js';

const ORDER = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
export const rarityTier = (r) => Math.max(0, ORDER.indexOf(r));

// Everything a box can drop: every camo and operator skin except the defaults and Mythic (Diamond stays a challenge reward)
export const LOOT_POOL = [
  ...WEAPON_SKINS.filter((s) => s.id !== 'factory' && s.rarity !== 'Mythic').map((s) => ({ key: 'w:' + s.id, kind: 'Weapon camo', name: s.name, rarity: s.rarity, skin: s })),
  ...OPERATOR_SKINS.filter((s) => s.id !== 'standard' && s.rarity !== 'Mythic').map((s) => ({ key: 'o:' + s.id, kind: 'Operator skin', name: s.name, rarity: s.rarity, skin: s })),
];

export function tbucks() { return getProfile().tbucks || 0; }
export function boxCount(id) { const b = getProfile().boxes || {}; return b[id] || 0; }

// place = 0 for best on the team. Returns 0 for a loss or a draw.
export function tbucksFor(result, place) {
  if (result !== 'win' || place < 0) return 0;
  return place < TBUCKS_PLACES.length ? TBUCKS_PLACES[place] : TBUCKS_REST;
}

export function addTbucks(n) {
  const p = getProfile();
  p.tbucks = (p.tbucks || 0) + n;
  saveProfile(true);
  return p.tbucks;
}

export function buyBox(id) {
  const box = LOOT_BOXES.find((b) => b.id === id), p = getProfile();
  if (!box || (p.tbucks || 0) < box.price) return false;
  p.tbucks -= box.price;
  p.boxes = p.boxes || {};
  p.boxes[id] = (p.boxes[id] || 0) + 1;
  saveProfile(true);
  return true;
}

function rollRarity(odds) {
  const total = Object.values(odds).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const [k, v] of Object.entries(odds)) { r -= v; if (r <= 0) return k; }
  return Object.keys(odds)[0];
}

function pick(rarity) {
  // if nothing exists at that rarity, step down until something does
  for (let t = rarityTier(rarity); t >= 0; t--) {
    const list = LOOT_POOL.filter((x) => x.rarity === ORDER[t]);
    if (list.length) return list[(Math.random() * list.length) | 0];
  }
  return LOOT_POOL[0];
}

// Opens one box you own. Returns the items: { key, kind, name, rarity, dup, refund }
export function openBox(id) {
  const box = LOOT_BOXES.find((b) => b.id === id), p = getProfile();
  if (!box || !p.boxes || !(p.boxes[id] > 0)) return null;
  p.boxes[id]--;
  const rolls = [];
  for (let i = 0; i < box.items; i++) rolls.push(rollRarity(box.odds));
  if (box.guarantee && !rolls.some((r) => rarityTier(r) >= rarityTier(box.guarantee))) rolls[rolls.length - 1] = box.guarantee;
  const got = new Set();
  const out = rolls.map((r) => {
    // try not to give the same thing twice in one box, and prefer things you don't own yet
    let it = pick(r);
    for (let k = 0; k < 6 && (got.has(it.key) || p.unlocked.includes(it.key)); k++) it = pick(r);
    got.add(it.key);
    const dup = p.unlocked.includes(it.key);
    const refund = dup ? DUPE_REFUND[it.rarity] || 10 : 0;
    if (dup) p.tbucks = (p.tbucks || 0) + refund;
    else p.unlocked.push(it.key);
    return { ...it, dup, refund };
  });
  p.stats.boxesOpened = (p.stats.boxesOpened || 0) + 1;
  saveProfile(true);
  return out;
}

// how many loot items you own out of the whole pool
export function collection() {
  const p = getProfile();
  const owned = LOOT_POOL.filter((x) => p.unlocked.includes(x.key)).length;
  return { owned, total: LOOT_POOL.length };
}

export { LOOT_BOXES };
