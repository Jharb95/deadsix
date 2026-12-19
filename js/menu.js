// Main menu: play setup, loadout, armory (skins), challenges, settings, credits + 3D operator preview
import * as THREE from 'three';
import { TEAMS, WEAPONS, PRIMARIES, SECONDARIES, SCAVENGED, MELEE, WEAPON_SKINS, OPERATOR_SKINS, CHALLENGES, RARITY, KILLSTREAKS, MODES } from './config.js';
import { MAPS, MAP_LIST } from './maps.js';
import { createOperator, applyOperatorSkin, playAction, poseOperatorArms, gunHoldOffset } from './characters.js';
import { buildGunModel } from './weapons.js';
import { skinSwatch, TEX } from './textures.js';
import { getProfile, saveProfile, isUnlocked, getWeaponSkin, challengeProgress, rewardInfo, unlockAll, resetProgress } from './save.js';
import { setVolume, setVoice, initAudio, sfxClick, sfxCoins, sfxDeny, sfxLootShake, sfxLootReveal } from './audio.js';
import { leaderboard } from './net.js';
import { changePassword, currentUser, isOnline } from './accounts.js';
import { LOOT_BOXES, LOOT_POOL, buyBox, openBox, boxCount, tbucks, collection, rarityTier } from './loot.js';
import { isDev } from './debug.js';
import { levelInfo, rankName, badgeHtml, canPrestige, doPrestige, PRESTIGE_COLORS, MAX_LEVEL, MAX_PRESTIGE, XP, TOTAL } from './progression.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- 3D preview
// simple drawings for the three boxes
const BOX_ICONS = {
  backpack: `<svg viewBox="0 0 100 100"><path d="M30 34 Q30 18 50 18 Q70 18 70 34" fill="none" stroke="#2b1a10" stroke-width="6"/><rect x="22" y="32" width="56" height="56" rx="12" fill="#8a5a32" stroke="#2b1a10" stroke-width="4"/><path d="M22 52 Q50 62 78 52 L78 44 Q78 32 66 32 L34 32 Q22 32 22 44Z" fill="#a8703f" stroke="#2b1a10" stroke-width="4"/><rect x="34" y="64" width="32" height="16" rx="4" fill="#6e4524" stroke="#2b1a10" stroke-width="3"/><rect x="46" y="50" width="8" height="10" rx="2" fill="#e0b54a" stroke="#2b1a10" stroke-width="2"/></svg>`,
  chest: `<svg viewBox="0 0 100 100"><path d="M14 46 Q14 22 50 22 Q86 22 86 46Z" fill="#7a4a8a" stroke="#1e0f24" stroke-width="4"/><rect x="14" y="46" width="72" height="38" rx="4" fill="#5b2f6b" stroke="#1e0f24" stroke-width="4"/><path d="M14 46H86" stroke="#d9b24a" stroke-width="6"/><path d="M30 24V84M70 24V84" stroke="#d9b24a" stroke-width="5"/><rect x="42" y="40" width="16" height="18" rx="3" fill="#f0cf5a" stroke="#1e0f24" stroke-width="3"/><circle cx="50" cy="50" r="3" fill="#1e0f24"/></svg>`,
  reliquary: `<svg viewBox="0 0 100 100"><path d="M50 6 L58 20 L50 30 L42 20Z" fill="#ffd34d" stroke="#3a1a00" stroke-width="3"/><path d="M16 44 L26 28 H74 L84 44Z" fill="#c9701c" stroke="#3a1a00" stroke-width="4"/><rect x="16" y="44" width="68" height="42" rx="3" fill="#8f3f0c" stroke="#3a1a00" stroke-width="4"/><path d="M16 56H84M16 74H84" stroke="#ffcf5a" stroke-width="3"/><circle cx="50" cy="65" r="9" fill="#ff5a2a" stroke="#ffd34d" stroke-width="4"/><circle cx="27" cy="65" r="4" fill="#ffd34d"/><circle cx="73" cy="65" r="4" fill="#ffd34d"/></svg>`,
};

export class MenuPreview {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.camTarget = new THREE.Vector3(0, 1.05, 0);
    this.camPos = new THREE.Vector3(0, 1.35, 4.6);
    this.camera.position.copy(this.camPos);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { a: { value: new THREE.Color('#0b0f14') }, b: { value: new THREE.Color('#2a3440') } },
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 vP; void main(){ gl_FragColor=vec4(mix(b,a,clamp(vP.y*1.4+0.2,0.0,1.0)),1.0); }',
    }));
    this.sky = sky; this.scene.add(sky);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), new THREE.MeshStandardMaterial({ color: 0x1a2027, roughness: 0.6, metalness: 0.3 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.scene.add(floor);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(2.15, 2.25, 64), new THREE.MeshBasicMaterial({ color: 0x2f7bff }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.005; this.scene.add(this.ring);
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x202020, 0.8));
    const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(2, 4, 3); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); this.scene.add(key);
    this.rim = new THREE.PointLight(0x2f7bff, 30, 10); this.rim.position.set(-1.6, 2.2, -1.6); this.scene.add(this.rim);
    this.pivot = new THREE.Group(); this.scene.add(this.pivot);
    this.scene.environment = TEX.env || null; this.scene.environmentIntensity = 0.5;
    this.spin = 0.35; this.drag = null; this.yaw = -0.5;
    this.mode = 'home';
  }

  build(team, skin, gunId, gunSkin) {
    if (this.op) this.pivot.remove(this.op.root);
    this.op = createOperator(team, skin);
    this.pivot.add(this.op.root);
    this.setGun(gunId, gunSkin);
    this.setTeam(team);
  }

  setTeam(team) {
    const t = TEAMS[team];
    this.ring.material.color.set(t.color); this.rim.color.set(t.color);
    if (this.op) applyOperatorSkin(this.op, team, this.op.skin);
  }

  setSkin(team, skin) { if (this.op) applyOperatorSkin(this.op, team, skin); }

  // id = gun the operator holds; showId = item in the big spinning showcase (defaults to the same gun)
  setGun(id, skin, showId) {
    if (this.gun) this.op.root.remove(this.gun);
    this.gun = buildGunModel(id, skin);
    this.gun.position.copy(gunHoldOffset(WEAPONS[id].cls));
    this.op.root.add(this.gun);
    this.gunId = id;
    // big spinning showcase copy for the loadout / armory screens
    if (this.showcase) this.scene.remove(this.showcase);
    this.showcase = new THREE.Group();
    const sid = showId || id;
    const big = buildGunModel(sid, sid === id ? skin : getWeaponSkin(sid));
    // centre it on its own length so long melee weapons spin in place
    const bb = new THREE.Box3().setFromObject(big), len = bb.max.z - bb.min.z, sc = Math.min(1.9, 1.55 / Math.max(0.1, len));
    big.position.z = -(bb.min.z + bb.max.z) / 2;
    const spin = new THREE.Group(); spin.add(big); spin.scale.setScalar(sc); spin.rotation.y = Math.PI / 2;
    this.showcase.add(spin);
    this.showcase.position.set(0, 1.45, 1.4);
    this.showcase.visible = this.mode === 'gun';
    this.scene.add(this.showcase);
  }

  setMode(m) { this.mode = m; if (this.showcase) this.showcase.visible = m === 'gun'; }

  update(dt) {
    if (!this.op) return;
    if (!this.drag) this.yaw += dt * this.spin;
    this.op.root.rotation.y = this.yaw + Math.PI;
    playAction(this.op, 'idle', 0);
    this.op.mixer.update(dt);
    this.op.root.updateMatrixWorld(true);
    const r = this.gun.localToWorld(new THREE.Vector3(0.01, -0.09, 0.09));
    const l = this.gun.localToWorld((this.gun.userData.leftWrist || this.gun.userData.left).clone());
    poseOperatorArms(this.op, r, l);
    const zoom = this.mode === 'gun';
    if (this.showcase) { this.showcase.rotation.y += dt * 0.6; this.showcase.position.y = 1.45 + Math.sin(performance.now() / 900) * 0.03; }
    this.op.root.position.x += ((zoom ? -1.1 : 0) - this.op.root.position.x) * Math.min(1, dt * 5);
    const close = this.mode === 'close'; // debug close-up of the operator's hands
    const tp = close ? new THREE.Vector3(0, 1.45, 1.7) : new THREE.Vector3(0, 1.35, 4.6);
    const tt = new THREE.Vector3(0, close ? 1.25 : zoom ? 1.3 : 1.0, 0);
    this.camPos.lerp(tp, Math.min(1, dt * 4)); this.camTarget.lerp(tt, Math.min(1, dt * 4));
    // shift the subject left so the right panel doesn't cover it
    const wide = innerWidth > 900 && !close;
    this.camera.position.copy(this.camPos).add(new THREE.Vector3(wide ? 0.9 : 0, 0, 0));
    this.camera.lookAt(this.camTarget.clone().add(new THREE.Vector3(wide ? 0.9 : 0, 0, 0)));
  }

  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  render(renderer) { renderer.render(this.scene, this.camera); }
}

// ---------------------------------------------------------------- menu UI
export class Menu {
  constructor(preview, callbacks) {
    this.preview = preview; this.cb = callbacks;
    this.tab = 'play';
    this.skinGun = getProfile().loadout.primary;
    this.armoryTab = 'weapon';
    $('menuNav').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]'); if (!b) return;
      initAudio(); sfxClick(0.3);
      this.show(b.dataset.tab);
    });
    $('menuPanel').addEventListener('click', (e) => this.onClick(e));
    $('lootOv').addEventListener('click', (e) => {
      const b = e.target.closest('[data-lo]'); if (!b || b.disabled) return;
      sfxClick(0.25);
      const id = $('lootOv').dataset.box;
      if (b.dataset.lo === 'again' && boxCount(id)) this.openLoot(id);
      else { $('lootOv').classList.remove('on'); if (this.tab === 'store') this.show('store'); }
    });
    $('menuPanel').addEventListener('input', (e) => this.onInput(e));
    const cv = document.querySelector('#app canvas');
    this.dragHandlers(cv);
    this.applySettings();
    this.refreshPreview();
    this.show('play');
  }

  dragHandlers(cv) {
    cv.addEventListener('pointerdown', (e) => { if (!this.visible) return; this.preview.drag = { x: e.clientX, yaw: this.preview.yaw }; });
    addEventListener('pointermove', (e) => { const d = this.preview.drag; if (d) this.preview.yaw = d.yaw + (e.clientX - d.x) * 0.01; });
    addEventListener('pointerup', () => { this.preview.drag = null; });
  }

  get visible() { return $('menu').classList.contains('on'); }
  open() { $('menu').classList.add('on'); this.show(this.tab); this.refreshPreview(); }
  close() { $('menu').classList.remove('on'); }

  refreshPreview() {
    const p = getProfile();
    const gun = this.tab === 'armory' && this.armoryTab === 'weapon' ? this.skinGun : p.loadout.primary;
    const show = this.tab === 'loadout' && this.showItem && WEAPONS[this.showItem] ? this.showItem : null;
    if (!this.preview.op) this.preview.build(p.team, p.operatorSkin, gun, getWeaponSkin(gun));
    else { this.preview.setTeam(p.team); this.preview.setSkin(p.team, p.operatorSkin); this.preview.setGun(gun, getWeaponSkin(gun), show); }
    document.documentElement.style.setProperty('--team', TEAMS[p.team].css);
    $('menuTeam').textContent = TEAMS[p.team].name;
    $('menuName').textContent = p.name;
    $('devBadge').style.display = isDev() ? '' : 'none';
    $('menuLevel').innerHTML = badgeHtml(p);
    $('menuBucks').innerHTML = `<span class="tbCoin">T</span>${(p.tbucks || 0).toLocaleString()}`;
  }

  show(tab) {
    this.tab = tab;
    for (const b of document.querySelectorAll('#menuNav [data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
    this.preview.setMode((tab === 'armory' && this.armoryTab === 'weapon') || tab === 'loadout' ? 'gun' : 'home');
    const html = this['render_' + tab]();
    $('menuPanel').innerHTML = html;
    $('menuPanel').classList.toggle('wide', tab === 'store' || tab === 'leaderboard');
    $('menuPanel').scrollTop = 0;
    this.refreshPreview();
  }

  // ---------- PLAY
  render_play() {
    const p = getProfile();
    const tags = { zombies: '4-player squad', tdm: '6v6 · AI fill', range: 'Solo · no AI' };
    return `<h2>Deploy</h2>
    <h3>Game mode</h3>
    ${Object.values(MODES).map((m) => `<button class="mode ${p.mode === m.id ? 'on' : ''}" data-mode="${m.id}"><div><b>${esc(m.name)}</b><span>${esc(m.desc)}</span></div><em>${tags[m.id]}</em></button>`).join('')}
    <h3>Team</h3>
    <div class="teams">${Object.values(TEAMS).map((t) => `<button class="teamBtn ${p.team === t.id ? 'on' : ''}" data-team="${t.id}" style="--c:${t.css}"><b>${t.name}</b><span>${t.id === 'IDF' ? 'Blue team' : 'Red team'}</span></button>`).join('')}</div>
    ${p.mode === 'range' ? '<h3>Map</h3><p class="sub">Training Range has its own map: targets at 10, 25 and 50 m.</p>' : `<h3>Map</h3>
    <div class="maps">${MAP_LIST.map((id) => { const m = MAPS[id]; return `<button class="mapCard ${p.map === id ? 'on' : ''}" data-map="${id}" style="--a:${m.sky.top};--b:${m.sky.bottom}"><b>${m.name}</b><span>${esc(m.desc)}</span></button>`; }).join('')}</div>`}
    <h3>Killstreaks</h3>
    <div class="ksList">${KILLSTREAKS.map((k) => `<div><b>${k.kills}</b><span><strong>${esc(k.name)}</strong> ${esc(k.desc)} <kbd>${k.key}</kbd></span></div>`).join('')}</div>
    <button class="deploy" data-act="deploy">Deploy</button>`;
  }

  // ---------- LOADOUT
  render_loadout() {
    const p = getProfile();
    const stat = (w) => {
      const dmg = Math.min(1, (w.dmg * (w.pellets || 1)) / 140), rate = Math.min(1, w.rpm / 1000), mob = Math.min(1, (w.speedMul - 0.8) / 0.3), cap = Math.min(1, w.mag / 100);
      return [['Damage', dmg], ['Fire rate', rate], ['Mobility', mob], ['Magazine', cap]].map(([n, v]) => `<div class="bar"><span>${n}</span><i style="width:${Math.round(v * 100)}%"></i></div>`).join('');
    };
    const mstat = (w) => [['Damage', Math.min(1, w.dmg / 400)], ['Speed', Math.min(1, 0.3 / w.swing)], ['Reach', Math.min(1, w.range / 3.4)], ['Cleave', Math.min(1, w.cleave / 4)]].map(([n, v]) => `<div class="bar"><span>${n}</span><i style="width:${Math.round(v * 100)}%"></i></div>`).join('');
    const card = (id) => { const w = WEAPONS[id], slot = w.slot, melee = slot === 'melee'; return `<button class="gun ${p.loadout[slot] === id ? 'on' : ''}" data-gun="${id}" data-slot="${slot}"><div class="gunHead"><b>${esc(w.name)}</b><em>${melee ? 'Melee' : w.cls}${w.cat && slot === 'secondary' ? ' · Secondary' : w.cat ? ' · Primary' : ''}</em></div><span>${esc(w.desc)}</span>${melee ? mstat(w) : stat(w)}</button>`; };
    const std = (ids) => ids.filter((id) => !SCAVENGED.includes(id));
    return `<h2>Loadout</h2><h3>Primary</h3><div class="guns">${std(PRIMARIES).map(card).join('')}</div><h3>Secondary</h3><div class="guns">${std(SECONDARIES).map(card).join('')}</div>
      <h3>Scavenged <small>Zombie Apocalypse Kit · fill your primary or secondary</small></h3><div class="guns">${SCAVENGED.map(card).join('')}</div>
      <h3>Melee <small>press V or F</small></h3><div class="guns">${MELEE.map(card).join('')}</div>`;
  }

  // ---------- ARMORY
  render_armory() {
    const p = getProfile();
    const tabs = `<div class="pills"><button class="pill ${this.armoryTab === 'weapon' ? 'on' : ''}" data-armory="weapon">Weapon skins</button><button class="pill ${this.armoryTab === 'operator' ? 'on' : ''}" data-armory="operator">Operator skins</button></div>`;
    const lockText = (key) => { const c = CHALLENGES.find((x) => x.reward === key); if (c) return `Unlock: ${c.name}`; const [k, id] = key.split(':'); const s = (k === 'w' ? WEAPON_SKINS : OPERATOR_SKINS).find((x) => x.id === id); return s && s.loot ? 'Loot boxes' : 'Locked'; };
    if (this.armoryTab === 'weapon') {
      const cur = getWeaponSkin(this.skinGun);
      return `<h2>Armory</h2>${tabs}
      <div class="pills small">${PRIMARIES.concat(SECONDARIES).filter((id) => !SCAVENGED.includes(id)).map((id) => `<button class="pill ${this.skinGun === id ? 'on' : ''}" data-skingun="${id}">${esc(WEAPONS[id].name)}</button>`).join('')}</div>
      <div class="skins">${WEAPON_SKINS.map((s) => { const key = 'w:' + s.id, un = isUnlocked(key); return `<button class="skin ${cur === s.id ? 'on' : ''} ${un ? '' : 'locked'}" data-wskin="${s.id}" style="--r:${RARITY[s.rarity]}"><img alt="" src="${skinSwatch(s.id)}"><b>${esc(s.name)}</b><em>${un ? s.rarity : esc(lockText(key))}</em></button>`; }).join('')}</div>`;
    }
    return `<h2>Armory</h2>${tabs}
    <div class="skins">${OPERATOR_SKINS.map((s) => { const key = 'o:' + s.id, un = isUnlocked(key); const col = s.tint || TEAMS[p.team].css; return `<button class="skin ${p.operatorSkin === s.id ? 'on' : ''} ${un ? '' : 'locked'}" data-oskin="${s.id}" style="--r:${RARITY[s.rarity]}"><i class="sw" style="background:${col}"></i><b>${esc(s.name)}</b><em>${un ? s.rarity : esc(lockText(key))}</em></button>`; }).join('')}</div>`;
  }

  // ---------- CHALLENGES
  render_challenges() {
    const p = getProfile();
    const done = CHALLENGES.filter((c) => p.completed.includes(c.id)).length;
    const li = levelInfo(p.xp || 0), pr = p.prestige || 0;
    const master = pr >= MAX_PRESTIGE && li.level >= MAX_LEVEL;
    const levelCard = `<div class="lvCard"><div class="lvTop">${pr ? `<i class="pbadge" style="--pc:${PRESTIGE_COLORS[pr]}">${master ? 'M' : pr}</i>` : ''}<span class="lvNum">${li.level}</span><div><b>${esc(rankName(li.level))}</b><div class="lvName">${master ? 'Prestige Master' : pr ? `Prestige ${pr}` : 'No prestige yet'}</div></div></div>
      <div class="lvBar"><i style="width:${(li.frac * 100).toFixed(1)}%"></i></div>
      <small>${li.level >= MAX_LEVEL ? 'Max level reached' : `${li.into.toLocaleString()} / ${li.need.toLocaleString()} XP to level ${li.level + 1}`} · ${(TOTAL[MAX_LEVEL] - Math.min(TOTAL[MAX_LEVEL], p.xp || 0)).toLocaleString()} XP to 55</small>
      ${canPrestige(p) ? `<button class="prestigeBtn" data-act="prestige">Enter Prestige ${pr + 1}</button><small>Resets you to level 1 with a new badge. Your skins and challenges stay.</small>` : ''}</div>`;
    return `<h2>Level</h2>${levelCard}
    <details><summary class="sub" style="cursor:pointer;margin:0 0 6px">How to earn XP</summary><div class="xpList">
      <span>Team Deathmatch kill</span><b>${XP.pvpKill}</b><span>Headshot bonus</span><b>+${XP.pvpHead}</b><span>Knife bonus</span><b>+${XP.knife}</b>
      <span>Zombie kill (walker / runner / brute)</span><b>${XP.zombieKill.walker} / ${XP.zombieKill.runner} / ${XP.zombieKill.brute}</b><span>Zombie headshot bonus</span><b>+${XP.zombieHead}</b>
      <span>Wave cleared</span><b>${XP.waveClear} × wave</b><span>Win / lose a TDM match</span><b>${XP.win} / ${XP.loss}</b>
      <span>Use a killstreak</span><b>${XP.streakUse}</b><span>Complete a challenge</span><b>${XP.challenge}</b></div></details>
    <h2 style="margin-top:18px">Challenges</h2><p class="sub">${done} of ${CHALLENGES.length} complete · finish them to unlock skins</p>
    <div class="chals">${CHALLENGES.map((c) => {
      const prog = challengeProgress(c), complete = p.completed.includes(c.id), r = rewardInfo(c.reward);
      return `<div class="chal ${complete ? 'done' : ''}"><div class="chTop"><b>${esc(c.name)}</b><em style="color:${RARITY[r.rarity] || '#fff'}">${esc(r.name)}</em></div><span>${esc(c.desc)}</span><div class="prog"><i style="width:${(prog / c.target) * 100}%"></i></div><small>${complete ? 'Complete' : `${prog.toLocaleString()} / ${c.target.toLocaleString()}`} · ${r.kind}</small></div>`;
    }).join('')}</div>
    <h3>Career</h3><div class="career">${[['Kills', p.stats.kills], ['Headshots', p.stats.headshots], ['Best wave', p.stats.bestWave], ['Games', p.stats.games], ['UAVs', p.stats.uavs], ['Deaths', p.stats.deaths]].map(([k, v]) => `<div><b>${(v || 0).toLocaleString()}</b><span>${k}</span></div>`).join('')}</div>`;
  }

  // ---------- SETTINGS
  render_settings() {
    const s = getProfile().settings;
    return `<h2>Settings</h2>
    <h3 style="margin-top:4px">Account</h3>
    <p class="sub">Signed in as <b>${esc(currentUser() || getProfile().name)}</b>. ${isOnline() ? '<span class="netOn">● Online</span> Your progress saves to the cloud, so you can log in from any computer.' : '<span class="netOff">● Offline</span> Your progress saves in this browser. It uploads when the game server is reachable.'}</p>
    <div class="row"><button class="ghost" data-act="logout">Log out</button><button class="ghost" data-act="chpw">Change password</button></div>
    <div id="chpwBox" style="display:none;margin:8px 0 4px">
      <label class="field">Current password<input id="pwOld" type="password" autocomplete="current-password" maxlength="64"></label>
      <label class="field">New password<input id="pwNew" type="password" autocomplete="new-password" maxlength="64"></label>
      <div class="row"><button class="ghost" data-act="chpwGo">Save new password</button></div>
    </div>
    <p class="sub" id="accMsg"></p>
    <h3>Game</h3>
    <label class="field">Mouse sensitivity <output id="oSens">${s.sens.toFixed(2)}</output><input id="setSens" type="range" min="0.2" max="3" step="0.05" value="${s.sens}"></label>
    <label class="field">Field of view <output id="oFov">${s.fov}</output><input id="setFov" type="range" min="65" max="105" step="1" value="${s.fov}"></label>
    <label class="field">Volume <output id="oVol">${Math.round(s.volume * 100)}%</output><input id="setVol" type="range" min="0" max="1" step="0.05" value="${s.volume}"></label>
    <div class="field">Graphics<div class="pills">${['low', 'medium', 'high'].map((q) => `<button class="pill ${s.quality === q ? 'on' : ''}" data-quality="${q}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}</div></div>
    <label class="check"><input id="setFps" type="checkbox" ${s.showFps ? 'checked' : ''}> Show FPS counter</label>
    <label class="check"><input id="setVoice" type="checkbox" ${s.voice ? 'checked' : ''}> Killstreak announcer voice</label>
    <h3>Controls</h3>
    <div class="keys">${[['WASD', 'Move'], ['Mouse', 'Aim'], ['Left click', 'Shoot'], ['Right click', 'Aim down sights'], ['Shift', 'Sprint'], ['Space', 'Jump'], ['C / Ctrl', 'Crouch'], ['R', 'Reload'], ['1 / 2 / wheel', 'Switch weapon'], ['V or F', 'Melee'], ['E', 'Wall-buy / Mystery Box (Zombies)'], ['G', 'Frag grenade'], ['Q', 'Flashbang'], ['L', 'Change loadout'], ['3 / 4 / 5', 'Killstreaks'], ['Tab', 'Scoreboard'], ['Esc or P', 'Pause']].map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</div>
    ${isDev() ? `<h3>Developer</h3>
    <p class="sub">Dev mode is on. Press \` in a match for the debug menu.</p>
    <div class="row"><button class="ghost" data-act="unlockall">Unlock all skins</button><button class="ghost danger" data-act="reset">Reset progress</button></div>` : ''}
    <p class="sub" id="setMsg"></p>`;
  }

  // ---------- LEADERBOARD (global kills; this device until multiplayer launches)
  render_leaderboard() {
    leaderboard.top(50).then((rows) => {
      const el = document.getElementById('lbBody'); if (!el || this.tab !== 'leaderboard') return;
      el.innerHTML = rows.length ? rows.map((r, i) => `${r.apart ? '<tr class="gap"><td colspan="7">⋯</td></tr>' : ''}<tr class="${r.me ? 'me' : ''}"><td class="rk">${r.rank || i + 1}</td><td><div class="pn">${badgeHtml({ xp: r.xp, prestige: r.prestige })}${esc(r.name)}${r.me ? ' <small>(you)</small>' : ''}</div></td><td class="n"><b>${r.kills.toLocaleString()}</b></td><td class="n">${r.zombieKills.toLocaleString()}</td><td class="n">${r.pvpKills.toLocaleString()}</td><td class="n">${r.headshots.toLocaleString()}</td><td class="n">${r.bestWave}</td></tr>`).join('')
        : '<tr><td colspan="7">No players yet.</td></tr>';
    });
    return `<h2>Leaderboard</h2>
      <div class="lbStatus ${leaderboard.online ? 'live' : ''}"><i></i><div><b>${leaderboard.online ? 'Global · live' : 'Offline · this device only'}</b><br><small>${leaderboard.online ? 'Every DEAD SIX player, ranked by total kills.' : 'Can\'t reach the game server, so this ranks the accounts on this device. Your totals upload when you\'re back online.'}</small></div></div>
      <table class="lbTable"><thead><tr><th>#</th><th>Player</th><th class="n">Kills</th><th class="n">Zombies</th><th class="n">TDM</th><th class="n">Headshots</th><th class="n">Best wave</th></tr></thead><tbody id="lbBody"><tr><td colspan="7">Loading…</td></tr></tbody></table>`;
  }

  // ---------- STORE (loot boxes bought with T-Bucks)
  render_store() {
    const c = collection();
    const odds = (b) => Object.entries(b.odds).map(([r, v]) => `<span style="color:${RARITY[r]}">${r} ${v}%</span>`).join(' · ');
    const card = (b) => {
      const n = boxCount(b.id), can = tbucks() >= b.price;
      return `<div class="lootCard ${b.id}" style="--c:${b.color}">
        <div class="lcTitle"><b>${esc(b.name)}</b><span>${esc(b.tag)}</span></div>
        <div class="lcIcon">${BOX_ICONS[b.id]}<i class="lcCount">${n}</i></div>
        <div class="lcBtns"><button class="lcBuy ${can ? '' : 'off'}" data-buy="${b.id}"><span class="tbCoin">T</span>${b.price}</button><button class="lcOpen" data-open="${b.id}" ${n ? '' : 'disabled'}>Open${n ? ` (${n})` : ''}</button></div>
        <small>${b.items} item${b.items > 1 ? 's' : ''}${b.guarantee ? ` · 1 ${b.guarantee} or better guaranteed` : ''}<br>${odds(b)}</small>
      </div>`;
    };
    return `<h2>Store</h2>
      <div class="tbBal"><span class="tbCoin big">T</span><div><b>${tbucks().toLocaleString()} T-Bucks</b><small>Collection ${c.owned} / ${c.total} · duplicates turn back into T-Bucks</small></div></div>
      <div class="lootRow">${LOOT_BOXES.map(card).join('')}</div>
      <h3>How to earn T-Bucks</h3>
      <p class="sub">Win a Team Deathmatch. Your place on the winning team (by score) pays: <b>1st 100</b> · <b>2nd 75</b> · <b>3rd 50</b> · everyone else <b>25</b>. The losing team gets nothing.</p>
      <h3>What's inside</h3>
      <p class="sub">Every weapon camo and operator skin except Diamond, including ${LOOT_POOL.filter((x) => x.skin.loot).length} that only come from loot boxes.</p>`;
  }

  // the box shakes, bursts open and the cards flip in one by one
  openLoot(id) {
    const items = openBox(id);
    if (!items) return;
    const box = LOOT_BOXES.find((b) => b.id === id);
    const ov = $('lootOv');
    const best = Math.max(...items.map((x) => rarityTier(x.rarity)));
    ov.style.setProperty('--c', box.color);
    ov.innerHTML = `<div class="loStage"><div class="loBox">${BOX_ICONS[id]}</div><div class="loItems"></div>
      <div class="loBtns"><button data-lo="again">Open another (${boxCount(id)})</button><button data-lo="done">Done</button></div></div>`;
    ov.classList.add('on'); ov.dataset.box = id;
    const boxEl = ov.querySelector('.loBox'), list = ov.querySelector('.loItems'), btns = ov.querySelector('.loBtns');
    btns.style.visibility = 'hidden';
    ov.querySelector('[data-lo=again]').disabled = !boxCount(id);
    sfxLootShake();
    boxEl.classList.add('shake');
    setTimeout(() => {
      boxEl.classList.add('burst');
      sfxLootReveal(best);
      items.forEach((it, i) => setTimeout(() => {
        const sw = it.key[0] === 'w' ? `<img alt="" src="${skinSwatch(it.skin.id)}">` : `<i class="sw" style="background:${it.skin.tint || TEAMS[getProfile().team].css}"></i>`;
        const el = document.createElement('div');
        el.className = 'loItem r' + rarityTier(it.rarity);
        el.style.setProperty('--r', RARITY[it.rarity]);
        el.innerHTML = `${sw}<b>${esc(it.name)}</b><span>${it.kind}</span><em>${it.rarity}</em>${it.dup ? `<u>Duplicate · +${it.refund} T-Bucks</u>` : '<u class="new">New!</u>'}`;
        list.appendChild(el);
        if (i) sfxLootReveal(rarityTier(it.rarity));
        if (i === items.length - 1) setTimeout(() => { btns.style.visibility = ''; this.refreshPreview(); }, 350);
      }, 250 + i * 420));
    }, 900);
  }

  render_credits() {
    return `<h2>Credits</h2>
    <div class="credits">
    <p><b>Engine</b> three.js r187 (MIT licence).</p>
    <p><b>Operators</b> Soldier.glb from the three.js examples (Mixamo character and animations).</p>
    <p><b>Modes</b> Zombies lobbies hold 4 players; Team Deathmatch lobbies hold 12 (6v6). Until online play is added, AI bots fill every empty slot.</p>
    <p><b>Zombies, scavenged weapons, melee weapons and street props</b> "Zombie Apocalypse Kit" by Quaternius (CC0, quaternius.com). Thank you!</p>
    <p><b>Downtown map</b> buildings, streets and sidewalks from the "Downtown City MegaKit" by Quaternius (CC0, quaternius.com).</p>
    <p><b>Lab Zeta map</b> walls, floors, doors and lab props from the "Modular Sci-Fi MegaKit" by Quaternius (CC0, quaternius.com).</p>
    <p><b>Guns</b> "CC0 Flat Guns West" and "CC0 Flat Guns East" by Pichuliru (CC0, itch.io). Thank you!</p>
    <p><b>Grass texture</b> "Dark grass" from OpenGameArt.org, CC-BY 3.0 (via the three.js examples).</p>
    <p><b>Brick, hardwood, checker floor and crate textures</b> from the three.js examples textures folder.</p>
    <p><b>Sand, concrete, sandbag, metal and hedge textures, all weapon camos, scopes and sound effects</b> generated in code for this game.</p>
    </div>`;
  }

  // ---------- events
  onClick(e) {
    const t = e.target.closest('button'); if (!t) return;
    const p = getProfile(); const d = t.dataset;
    initAudio(); sfxClick(0.25);
    if (d.mode) { p.mode = d.mode; saveProfile(); this.show('play'); }
    else if (d.team) { p.team = d.team; saveProfile(); this.show('play'); }
    else if (d.map) { p.map = d.map; saveProfile(); this.show('play'); }
    else if (d.act === 'deploy') { this.cb.deploy(p.map, p.team, p.mode); }
    else if (d.gun) { p.loadout[d.slot] = d.gun; this.showItem = d.gun; if (d.slot !== 'melee' && !SCAVENGED.includes(d.gun)) this.skinGun = d.gun; saveProfile(); this.show('loadout'); }
    else if (d.buy) {
      if (buyBox(d.buy)) { sfxCoins(); this.show('store'); }
      else { sfxDeny(); t.classList.remove('nope'); void t.offsetWidth; t.classList.add('nope'); }
    }
    else if (d.open) this.openLoot(d.open);
    else if (d.armory) { this.armoryTab = d.armory; this.show('armory'); }
    else if (d.skingun) { this.skinGun = d.skingun; this.show('armory'); }
    else if (d.wskin) { if (!isUnlocked('w:' + d.wskin)) return; p.weaponSkins[this.skinGun] = d.wskin; saveProfile(); this.show('armory'); }
    else if (d.oskin) { if (!isUnlocked('o:' + d.oskin)) return; p.operatorSkin = d.oskin; saveProfile(); this.show('armory'); }
    else if (d.quality) { p.settings.quality = d.quality; saveProfile(); this.applySettings(); this.show('settings'); }
    else if (d.act === 'prestige') {
      if (t.dataset.armed) { if (doPrestige()) { sfxClick(0.5); this.show('challenges'); this.refreshPreview(); } }
      else { t.dataset.armed = '1'; t.textContent = 'Click again to confirm prestige'; }
    }
    else if (d.act === 'logout') { window.__logout && window.__logout(); }
    else if (d.act === 'chpw') { const b = $('chpwBox'); b.style.display = b.style.display === 'none' ? '' : 'none'; }
    else if (d.act === 'chpwGo') {
      changePassword(currentUser(), $('pwOld').value, $('pwNew').value).then((r) => {
        $('accMsg').textContent = r.ok ? 'Password changed.' : r.error;
        if (r.ok) { $('pwOld').value = ''; $('pwNew').value = ''; $('chpwBox').style.display = 'none'; }
      });
    }
    else if (d.act === 'unlockall') { unlockAll(); $('setMsg').textContent = 'All skins unlocked.'; }
    else if (d.act === 'reset') {
      if (t.dataset.armed) { resetProgress(); this.applySettings(); this.show('settings'); $('setMsg').textContent = 'Progress reset.'; }
      else { t.dataset.armed = '1'; t.textContent = 'Click again to confirm'; }
    }
  }

  onInput(e) {
    const s = getProfile().settings, id = e.target.id, v = e.target.value;
    if (id === 'setName') { getProfile().name = v.trim().slice(0, 16) || 'Player'; $('menuName').textContent = getProfile().name; }
    else if (id === 'setSens') { s.sens = +v; $('oSens').textContent = s.sens.toFixed(2); }
    else if (id === 'setFov') { s.fov = +v; $('oFov').textContent = s.fov; }
    else if (id === 'setVol') { s.volume = +v; $('oVol').textContent = Math.round(s.volume * 100) + '%'; }
    else if (id === 'setFps') s.showFps = e.target.checked;
    else if (id === 'setVoice') s.voice = e.target.checked;
    this.applySettings();
    saveProfile();
  }

  applySettings() {
    const s = getProfile().settings;
    setVolume(s.volume); setVoice(s.voice);
    this.cb.quality && this.cb.quality(s.quality);
  }
}
