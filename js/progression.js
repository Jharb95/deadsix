// Levels 1–55 and prestige, modelled on classic Call of Duty.
// Each level costs a little more XP than the one before (CoD style linear ramp),
// scaled down from Black Ops 4's table (4,000 XP for level 2, +600 per level)
// so a full climb fits shorter browser matches:
//   level 2 = 1,000 XP, then +150 XP per level  ->  268,650 XP total to reach 55.
// 10 prestiges like CoD4. At level 55 you can prestige: back to level 1 with a new badge.
// After Prestige 10 you stay at 55 as Prestige Master.
import { getProfile, saveProfile } from './save.js';

export const MAX_LEVEL = 55;
export const MAX_PRESTIGE = 10;

// XP rewards (objective modes like Domination or CTF will add their own here)
export const XP = {
  pvpKill: 100, pvpHead: 50, knife: 50,
  zombieKill: { walker: 50, runner: 60, brute: 125 }, zombieHead: 25,
  waveClear: 100,          // x wave number
  win: 1000, loss: 400, draw: 600,
  challenge: 500,
  streakUse: 25,
};

export function xpToNext(level) { return 1000 + 150 * (level - 1); }

// TOTAL[l] = XP needed (from 0) to reach level l
export const TOTAL = [0, 0];
for (let l = 2; l <= MAX_LEVEL; l++) TOTAL[l] = TOTAL[l - 1] + xpToNext(l - 1);

export function levelInfo(xp) {
  let level = 1;
  while (level < MAX_LEVEL && xp >= TOTAL[level + 1]) level++;
  const into = xp - TOTAL[level];
  const need = level < MAX_LEVEL ? xpToNext(level) : 0;
  return { level, into, need, frac: need ? into / need : 1 };
}

const RANKS = ['Private', 'Private First Class', 'Lance Corporal', 'Corporal', 'Sergeant', 'Staff Sergeant', 'Gunnery Sergeant',
  'Master Sergeant', 'Master Gunnery Sergeant', 'Second Lieutenant', 'First Lieutenant', 'Captain', 'Major',
  'Lieutenant Colonel', 'Colonel', 'Brigadier General', 'Major General', 'Lieutenant General'];

export function rankName(level) {
  if (level >= MAX_LEVEL) return 'Commander';
  const i = Math.floor((level - 1) / 3);
  return `${RANKS[Math.min(i, RANKS.length - 1)]} ${['I', 'II', 'III'][(level - 1) % 3]}`;
}

export const PRESTIGE_COLORS = ['#9aa3ad', '#4fbf6a', '#3d8bff', '#a463ff', '#ff6b3d', '#e23b3b', '#ffd34d', '#4de8ff', '#ff4fd8', '#ffffff', '#ffb020'];

// Small badge HTML: "Lv 23" or a coloured prestige star with the number
export function badgeHtml(p = getProfile()) {
  const { level } = levelInfo(p.xp || 0);
  const pr = p.prestige || 0;
  const star = pr ? `<i class="pbadge" style="--pc:${PRESTIGE_COLORS[pr]}">${pr === MAX_PRESTIGE && level >= MAX_LEVEL ? 'M' : pr}</i>` : '';
  return `${star}<b class="lvl">${level}</b>`;
}

// Add XP to the profile. Returns the new levels reached (for level-up notices).
export function addXP(amount) {
  const p = getProfile();
  const before = levelInfo(p.xp || 0).level;
  p.xp = Math.min(TOTAL[MAX_LEVEL], (p.xp || 0) + Math.round(amount));
  p.stats.totalXp = (p.stats.totalXp || 0) + Math.round(amount);
  const after = levelInfo(p.xp).level;
  saveProfile();
  const ups = [];
  for (let l = before + 1; l <= after; l++) ups.push(l);
  return ups;
}

export function canPrestige(p = getProfile()) {
  return levelInfo(p.xp || 0).level >= MAX_LEVEL && (p.prestige || 0) < MAX_PRESTIGE;
}

export function doPrestige() {
  const p = getProfile();
  if (!canPrestige(p)) return false;
  p.prestige = (p.prestige || 0) + 1;
  p.xp = 0;
  saveProfile(true);
  return true;
}
