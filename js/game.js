// =============================================================
//  Game session. Two modes:
//   * zombies — 4-operator squad (you + 3 AI) vs endless waves.
//               Multiplayer later: 4 real players per lobby.
//   * tdm     — 6v6 Team Deathmatch, IDF vs PLO. AI bots fill every
//               slot that isn't a real player (all of them for now).
//  Every player, bot and zombie is a plain object with an id so a
//  server can take over the state later — see net.js.
// =============================================================
import * as THREE from 'three';
import { PLAYER, WEAPONS, TEAMS, KILLSTREAKS, UAV_TIME, ZOMBIES, SQUAD_NAMES, START_TICKETS, OPERATOR_SKINS, MODES, BOT_GUNS, GRENADES, ZOMBIE_ECON } from './config.js';
import { ZombieShop } from './zshop.js';
import { tbucksFor, addTbucks } from './loot.js';
import { buildMap, NavGrid, MAPS } from './maps.js';
import { createOperator, createZombie, playAction, poseZombieArms, poseOperatorArms, updateDeath, gunHoldOffset, resetZombieAnim, playZombieDeath } from './characters.js';
import { ViewModel, buildGunModel } from './weapons.js';
import * as SFX from './audio.js';
import { getProfile, addStat, setStatMax, getWeaponSkin, saveProfile, rewardInfo } from './save.js';
import { decalTexture, bloodTexture, TEX, canvasTex } from './textures.js';
import { DEBUG } from './debug.js';
import { XP, addXP, levelInfo, rankName, MAX_LEVEL } from './progression.js';

const V = () => new THREE.Vector3();
const _v1 = V(), _v2 = V(), _v3 = V(), _dir = V(), _flow = { x: 0, z: 0 };
let nextId = 1;
const ZNAME = { walker: 'Zombie', runner: 'Runner', brute: 'Brute' };

export class Game {
  constructor(renderer, hud, opts, callbacks) {
    this.renderer = renderer; this.hud = hud; this.cb = callbacks;
    this.profile = getProfile();
    this.settings = this.profile.settings;
    this.mode = MODES[opts.mode] ? opts.mode : 'zombies';
    this.modeDef = MODES[this.mode];
    this.isTdm = this.mode === 'tdm';
    this.isRange = this.mode === 'range';
    this.mapId = this.isRange ? 'range' : opts.mapId; this.teamId = opts.team;
    this.enemyId = this.teamId === 'IDF' ? 'PLO' : 'IDF';
    this.team = TEAMS[this.teamId];
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, innerWidth / innerHeight, 0.1, 600);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.map = buildMap(this.mapId, this.scene);
    this.scene.environment = TEX.env || null;
    this.scene.environmentIntensity = MAPS[this.mapId].envIntensity ?? { outpost: 0.35, village: 0.25, warehouse: 0.12, crossroads: 0.28 }[this.mapId] ?? 0.3;
    this.map.setShadowQuality(this.settings.quality);
    this.nav = new NavGrid(this.map.bounds, this.map.colliders, 0.5); // half-metre cells so thin building walls always block
    if (this.isTdm) this.nav.buildWaypoints(MAPS[this.mapId]);
    // zombies get their own grid where window sills are open (they climb through)
    this.znav = this.isTdm || this.isRange ? this.nav : new NavGrid(this.map.bounds, this.map.colliders, 0.5, { climb: true });
    this.navT = 0;
    this.mounds = [];
    this.vm = new ViewModel();
    const md = MAPS[this.mapId];
    this.vm.key.color.set(md.sun.color);
    this.vm.key.intensity = Math.min(1.8, md.sun.intensity * 0.7 + 0.4);
    this.vm.scene.children[0].intensity = md.hemi.intensity + 0.3;
    this.vm.scene.environmentIntensity = Math.min(0.8, md.hemi.intensity * 0.6);
    this.time = 0;
    this.paused = false; this.ended = false;
    this.tickets = START_TICKETS;
    this.teamScore = { IDF: 0, PLO: 0 };
    this.clock = this.isTdm ? this.modeDef.timeLimit : 0;
    this.uav = 0;
    this.keys = new Set();
    this.mouse = { fire: false, ads: false, consumed: false };
    this.look = { dx: 0, dy: 0, vdx: 0, vdy: 0 };
    this.session = { kills: 0, headshots: 0, score: 0, bestStreak: 0, challenges: [], xp: 0, levelStart: levelInfo(this.profile.xp || 0).level, levelUps: [] };
    this.zombies = []; this.zombiePool = { walker: [], runner: [], brute: [] };
    this.bots = [];
    this.wave = { n: 0, state: 'intermission', timer: 6, toSpawn: 0, spawned: 0, spawnCd: 0 };
    this.fpsAcc = 0; this.fpsN = 0; this.fpsShown = 0;
    this.initEffects();
    this.initPlayer();
    // Zombies: points, chalk wall-buys and the Mystery Box
    this.shop = !this.isTdm && !this.isRange ? new ZombieShop(this) : null;
    if (this.shop) this.hud.points(this.p.points, 0);
    if (this.isRange) this.createTargets(); else this.initBots();
    this.bindInput();
    this.hud.setTeam(this.teamId);
    this.hud.setMode(this.mode, this.teamId, this.enemyId);
    this.hud.levelBar(levelInfo(this.profile.xp || 0), this.profile.prestige || 0);
    this.hud.show(true);
    if (this.isRange) {
      this.hud.notify('TRAINING RANGE', 'Targets at 10, 25 and 50 m · press T to clear bullet holes', '#ffd34d', 3.5);
    } else if (this.isTdm) {
      this.hud.notify('TEAM DEATHMATCH', `First to ${this.modeDef.scoreLimit} kills · ${TEAMS[this.teamId].name} vs ${TEAMS[this.enemyId].name}`, this.team.light, 3);
    } else this.startIntermission(1);
    this.hintT = 9;
    document.getElementById('hint').classList.add('on');
  }

  // ------------------------------------------------------------ player
  initPlayer() {
    const lo = this.profile.loadout;
    const sleeveSkin = OPERATOR_SKINS.find((s) => s.id === this.profile.operatorSkin);
    this.sleeveColor = sleeveSkin && sleeveSkin.tint ? sleeveSkin.tint : this.team.css;
    this.p = {
      id: 'p' + nextId++, name: this.profile.name || 'You', team: this.teamId, isPlayer: true,
      pos: V(), vel: V(), yaw: 0, pitch: 0, onGround: true, crouch: 0,
      hp: PLAYER.baseHp, maxHp: PLAYER.baseHp, alive: true, deathT: 0, lastHurt: -99, spawnProt: 0,
      kills: 0, deaths: 0, score: 0, streak: 0, ready: {}, used: {}, killedBy: null,
      slots: [lo.primary, lo.secondary, null], cur: 0, last: 1, ammo: {},
      meleeId: WEAPONS[lo.melee] ? lo.melee : 'knife',
      points: ZOMBIE_ECON.start,
      fireCd: 0, reload: null, swap: null, melee: -1, meleeHit: false, adsT: 0, bloom: 0, kick: 0, recoilBack: 0, bob: 0,
    };
    this.respawnPlayer(true);
  }

  restock() {
    const p = this.p;
    for (const id of p.slots) if (id && id !== 'gdeagle') p.ammo[id] = { mag: WEAPONS[id].mag, reserve: WEAPONS[id].reserve };
    p.nades = { frag: GRENADES.frag.count, flash: GRENADES.flash.count };
  }

  // ------------------------------------------------------------ grenades
  // G throws a frag, Q throws a flashbang. They bounce off walls and the ground, then go off on a fuse.
  throwGrenade(kind) {
    const p = this.p;
    if (!p.alive || p.throwCd > 0 || p.swap || p.melee >= 0) return;
    const unlimited = this.isRange || DEBUG.ammo;
    if (!unlimited && p.nades[kind] <= 0) { SFX.sfxClick(); return; }
    if (!unlimited) p.nades[kind]--;
    p.throwCd = 0.9; p.throwT = 0; p.reload = null;
    const cam = this.camera;
    const fwd = V().set(0, 0, -1).applyQuaternion(cam.quaternion);
    const right = V().set(1, 0, 0).applyQuaternion(cam.quaternion);
    const pos = cam.position.clone().addScaledVector(fwd, 0.5).addScaledVector(right, -0.15).add(V().set(0, -0.12, 0));
    const vel = fwd.clone().multiplyScalar(15).add(V().set(0, 3.2, 0)).add(V().set(p.vel.x * 0.6, 0, p.vel.z * 0.6));
    const mesh = this.grenadeMesh(kind);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.grenades.push({ kind, mesh, pos, vel, fuse: GRENADES[kind].fuse, owner: p, spin: V().set(Math.random() * 8, Math.random() * 8, 0) });
    SFX.sfxThrow();
  }

  grenadeMesh(kind) {
    if (!this.nadeParts) {
      this.nadeParts = {
        fragBody: new THREE.SphereGeometry(0.055, 12, 10), fragTop: new THREE.CylinderGeometry(0.018, 0.022, 0.04, 8),
        flashBody: new THREE.CylinderGeometry(0.034, 0.034, 0.12, 12), flashBand: new THREE.CylinderGeometry(0.036, 0.036, 0.02, 12),
        olive: new THREE.MeshStandardMaterial({ color: 0x4b5a2a, roughness: 0.7 }), metal: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.7, roughness: 0.35 }),
        grey: new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.6 }), band: new THREE.MeshStandardMaterial({ color: 0xd8d2b0, roughness: 0.6 }),
      };
    }
    const P = this.nadeParts, g = new THREE.Group();
    if (kind === 'frag') {
      const b = new THREE.Mesh(P.fragBody, P.olive); b.castShadow = true; g.add(b);
      const t = new THREE.Mesh(P.fragTop, P.metal); t.position.y = 0.06; g.add(t);
    } else {
      const b = new THREE.Mesh(P.flashBody, P.grey); b.castShadow = true; g.add(b);
      const t = new THREE.Mesh(P.flashBand, P.band); g.add(t);
    }
    return g;
  }

  updateGrenades(dt) {
    const camPos = this.camera.position;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      const steps = 3, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        g.vel.y -= 18 * h;
        g.pos.addScaledVector(g.vel, h);
        const r = 0.07;
        // ground
        if (g.pos.y < r) {
          g.pos.y = r;
          if (Math.abs(g.vel.y) > 1.2) SFX.sfxBounce(0.5 / (1 + camPos.distanceTo(g.pos) * 0.1));
          g.vel.y = Math.abs(g.vel.y) > 1 ? -g.vel.y * 0.35 : 0;
          g.vel.x *= 0.7; g.vel.z *= 0.7;
        }
        // walls and props: push out along the shallowest axis and bounce
        for (const c of this.map.colliders) {
          if (g.pos.x < c.minX - r || g.pos.x > c.maxX + r || g.pos.y < c.minY - r || g.pos.y > c.maxY + r || g.pos.z < c.minZ - r || g.pos.z > c.maxZ + r) continue;
          const pen = [[g.pos.x - (c.minX - r), 'x', -1], [(c.maxX + r) - g.pos.x, 'x', 1], [g.pos.y - (c.minY - r), 'y', -1], [(c.maxY + r) - g.pos.y, 'y', 1], [g.pos.z - (c.minZ - r), 'z', -1], [(c.maxZ + r) - g.pos.z, 'z', 1]];
          pen.sort((a, b) => a[0] - b[0]);
          const [d, ax, sgn] = pen[0];
          g.pos[ax] += d * sgn;
          if (g.vel[ax] * sgn < 0) {
            if (Math.abs(g.vel[ax]) > 1.5) SFX.sfxBounce(0.5 / (1 + camPos.distanceTo(g.pos) * 0.1));
            g.vel[ax] = -g.vel[ax] * 0.4;
            for (const o of ['x', 'y', 'z']) if (o !== ax) g.vel[o] *= 0.8;
          }
        }
      }
      g.mesh.position.copy(g.pos);
      const sp = Math.min(1, g.vel.length() / 6);
      g.mesh.rotation.x += g.spin.x * dt * sp; g.mesh.rotation.y += g.spin.y * dt * sp;
      g.fuse -= dt;
      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
        if (g.kind === 'frag') this.explodeFrag(g); else this.explodeFlash(g);
      }
    }
  }

  explodeFrag(g) {
    const def = GRENADES.frag, pos = g.pos;
    const eye = _v1.set(pos.x, pos.y + 0.25, pos.z).clone();
    const victims = [];
    for (const z of this.zombies) if (!z.dead) victims.push(z);
    for (const b of this.bots) if (b.alive && (b.team !== this.teamId)) victims.push(b);
    if (this.targets) for (const t of this.targets) victims.push(t);
    if (this.p.alive && !this.isRange) victims.push(this.p);
    let hitAny = false, killed = false;
    for (const v of victims) {
      const c = V().set(v.pos.x, v.pos.y + (v.kind === 'target' ? 1.3 : 1.0), v.pos.z);
      const d = c.distanceTo(eye);
      if (d > def.radius || !this.los(eye, c)) continue;
      let dmg = def.maxDmg * Math.pow(1 - d / def.radius, 0.7);
      if (v === this.p) dmg *= 0.6; // you can hurt yourself, but less
      if (dmg < 1) continue;
      if (v !== this.p) hitAny = true;
      if (v.kind === 'target') this.range.last = { dist: v.dist, zone: 'Grenade', dmg: Math.round(dmg) };
      if (this.damage(v, dmg, false, g.owner, 'frag', c)) killed = killed || v !== this.p;
    }
    if (hitAny && g.owner === this.p) { this.hud.hitmarker(killed ? 'kill' : 'hit'); SFX.sfxHit(false); if (killed) SFX.sfxKill(); }
    // effects
    this.burst(pos, 45, 0xffa030, 9, 1.2);
    this.burst(pos, 35, 0x4a4540, 5, 1.5);
    this.burst(pos, 20, 0x2a241e, 3, 2);
    this.exLight.position.set(pos.x, pos.y + 0.6, pos.z); this.exLight.intensity = 260;
    const dc = this.camera.position.distanceTo(pos);
    SFX.sfxExplosion(1 / (1 + dc * 0.05));
    this.shake = Math.max(this.shake || 0, Math.max(0, 1 - dc / 22));
    if (pos.y < 0.2) this.decal(V().set(pos.x, 0.01, pos.z), _v2.set(0, 1, 0));
  }

  explodeFlash(g) {
    const def = GRENADES.flash, pos = g.pos;
    const eye = V().set(pos.x, pos.y + 0.2, pos.z);
    this.burst(pos, 30, 0xffffff, 6, 1);
    this.exLight.position.copy(eye); this.exLight.intensity = 400;
    const dc = this.camera.position.distanceTo(pos);
    SFX.sfxFlashbang(1 / (1 + dc * 0.04));
    // you
    const p = this.p;
    if (p.alive && dc < def.radius && this.los(eye, this.camera.position)) {
      const fwd = V().set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const toFlash = V().subVectors(eye, this.camera.position).normalize();
      const facing = Math.max(0, fwd.dot(toFlash));
      const amt = (1 - dc / def.radius) * (0.35 + 0.65 * facing);
      if (amt > 0.05) { this.hud.flash(def.blind * amt + 0.4); SFX.sfxRing(Math.min(1, amt + 0.2)); }
    }
    // bots and zombies get stunned (can't shoot / barely move)
    const stun = (v, d) => { v.stun = Math.max(v.stun || 0, 1 + 3 * (1 - d / def.radius)); };
    for (const b of this.bots) {
      if (!b.alive) continue;
      const c = V().set(b.pos.x, 1.5, b.pos.z), d = c.distanceTo(eye);
      if (d < def.radius && this.los(eye, c)) stun(b, d);
    }
    for (const z of this.zombies) {
      if (z.dead) continue;
      const c = V().set(z.pos.x, 1.4, z.pos.z), d = c.distanceTo(eye);
      if (d < def.radius && this.los(eye, c)) stun(z, d);
    }
  }

  respawnPlayer(first) {
    const p = this.p;
    const sp = this.pickSpawn(this.teamId);
    p.pos.set(sp.x, 0, sp.z); p.vel.set(0, 0, 0);
    p.slots[0] = this.profile.loadout.primary; p.slots[1] = this.profile.loadout.secondary;
    this.pendingLoadout = false;
    p.yaw = sp.h; p.pitch = 0;
    p.hp = p.maxHp = PLAYER.baseHp; p.alive = true;
    p.spawnProt = this.isTdm ? 1.5 : 0;
    p.slots[2] = null; p.cur = 0; p.reload = null; p.swap = null; p.melee = -1; p.throwT = -1; p.throwCd = 0;
    p.streak = 0; p.used = {}; // earned-but-unused streaks stay in p.ready
    this.restock();
    this.vm.setWeapon(p.slots[0], getWeaponSkin(p.slots[0]), this.sleeveColor);
    this.vm.setMelee(p.meleeId);
    this.hud.center('');
    if (!first && !this.isTdm) this.hud.notify('BACK IN THE FIGHT', `${this.tickets} squad lives left`, this.team.light, 1.6);
  }

  // Called from the pause menu's loadout picker
  loadoutChanged() {
    const lo = this.profile.loadout, p = this.p;
    if (lo.melee && lo.melee !== p.meleeId && WEAPONS[lo.melee]) {
      // a melee swap is just a different thing in your hand: no respawn needed
      p.meleeId = lo.melee; this.vm.setMelee(lo.melee);
      this.hud.notify('MELEE', WEAPONS[lo.melee].name, this.team.light, 1.6);
    }
    if (p.slots[0] === lo.primary && p.slots[1] === lo.secondary) { this.pendingLoadout = false; return; }
    if (this.isRange) { this.applyLoadoutNow(); return; } // you can't respawn on the range, so swap right away
    this.pendingLoadout = true;
  }

  applyLoadoutNow() {
    const p = this.p, lo = this.profile.loadout;
    p.slots[0] = lo.primary; p.slots[1] = lo.secondary;
    p.reload = null; p.swap = null; p.cur = 0; p.last = 1;
    this.restock();
    this.vm.setWeapon(p.slots[0], getWeaponSkin(p.slots[0]), this.sleeveColor);
    this.pendingLoadout = false;
    this.hud.notify('NEW LOADOUT', `${WEAPONS[lo.primary].name} · ${WEAPONS[lo.secondary].name}`, this.team.light, 2);
  }

  // In TDM pick the team spawn farthest from living enemies; in Zombies any team spawn
  pickSpawn(teamId, idx) {
    const list = MAPS[this.mapId].teamSpawns[teamId];
    if (idx !== undefined) return list[idx % list.length];
    if (!this.isTdm || !this.bots.length) return list[(Math.random() * list.length) | 0];
    const foes = this.soldiers().filter((s) => s.alive && s.team !== teamId);
    let best = list[0], bd = -1;
    for (const sp of list) {
      let m = Infinity;
      for (const f of foes) m = Math.min(m, Math.hypot(f.pos.x - sp.x, f.pos.z - sp.z));
      m += Math.random() * 6;
      if (m > bd) { bd = m; best = sp; }
    }
    return best;
  }

  // never returns an empty slot (e.g. right after the Golden Deagle runs out)
  curWeapon() { const p = this.p; return p.slots[p.cur] || p.slots[0]; }

  soldiers() { return [this.p, ...this.bots]; }

  // ------------------------------------------------------------ bots
  initBots() {
    this.botNames = SQUAD_NAMES.slice().sort(() => Math.random() - 0.5);
    this.botNameI = 0;
    const allies = this.isTdm ? this.modeDef.teamSize - 1 : this.modeDef.squad - 1;
    for (let i = 0; i < allies; i++) this.spawnBot(this.teamId, i);
    if (this.isTdm) for (let i = 0; i < this.modeDef.teamSize; i++) this.spawnBot(this.enemyId, i);
  }

  spawnBot(team, slot, atSpawn) {
    const enemy = team !== this.teamId;
    const pool = this.isTdm ? BOT_GUNS : BOT_GUNS.filter((g) => g !== 'm24' && g !== 'svd');
    const weaponId = pool[(Math.random() * pool.length) | 0];
    const c = createOperator(team, 'standard');
    const gun = buildGunModel(weaponId, 'factory');
    gun.position.copy(gunHoldOffset(WEAPONS[weaponId].cls));
    c.root.add(gun);
    const bot = {
      id: 'b' + nextId++, name: this.botNames[this.botNameI++ % this.botNames.length], team, enemy, c, gun, weaponId,
      pos: V(), vel: V(), h: 0, hp: 100, maxHp: 100, alive: true, deathT: 0, respawnT: 0, spawnProt: 0,
      kills: 0, deaths: 0, score: 0, fireCd: Math.random(), shots: 0, target: null, targetT: Math.random() * 0.3, react: 0,
      slot, goal: null, goalT: 0, strafe: 1, strafeT: 0, lastShotT: -99, state: { onGround: true }, crouch: 0,
    };
    if (!enemy) bot.tag = this.makeTag(bot.name, TEAMS[team].css, c.root);
    const sp = atSpawn ? this.pickSpawn(team) : this.pickSpawn(team, slot + (enemy ? 0 : 1));
    bot.pos.set(sp.x + (atSpawn ? (Math.random() - 0.5) * 2 : 0), 0, sp.z + (atSpawn ? (Math.random() - 0.5) * 2 : 0)); bot.h = sp.h;
    c.root.position.copy(bot.pos); c.root.rotation.y = bot.h;
    this.scene.add(c.root);
    this.bots.push(bot);
    return bot;
  }

  // ---------- training range targets ----------
  // Paper silhouette on a plywood board with two wooden legs. Targets are their own entities
  // (kind: 'target'): they have 100 HP like a player, fall back when "killed", record the
  // time-to-kill, and stand back up 2 seconds later. They never shoot back.
  createTargets() {
    this.targets = [];
    this.range = { shots: 0, hits: 0, head: 0, bull: 0, last: null, lastKill: null };
    const paper = targetPaperTexture();
    const wood = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.85 });
    const ply = new THREE.MeshStandardMaterial({ color: 0x8a6a45, map: TEX.wood, roughness: 0.9 });
    const paperMat = new THREE.MeshStandardMaterial({ map: paper, transparent: true, alphaTest: 0.5, roughness: 1 });
    this.holeGeo = new THREE.PlaneGeometry(0.03, 0.03);
    this.holeMat = new THREE.MeshBasicMaterial({ map: decalTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    for (const d of MAPS.range.targets) {
      const z = -d.dist;
      const g = new THREE.Group(); g.position.set(d.x, 0, z);
      for (const sx of [-0.3, 0.3]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.86, 0.07), wood); post.position.set(sx, 0.43, -0.06); post.castShadow = true; g.add(post); }
      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.08), wood); hinge.position.set(0, 0.85, -0.04); g.add(hinge);
      const face = new THREE.Group(); face.position.y = 0.85; g.add(face); // pivots at its base so it can fall back
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.04), ply); board.position.y = 0.55; board.castShadow = true; board.receiveShadow = true; face.add(board);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.98), paperMat); sheet.position.set(0, 0.55, 0.022); face.add(sheet);
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: rangeSignTexture(`${d.dist} m`), depthWrite: false }));
      sign.scale.set(0.9, 0.36, 1); sign.position.set(0, 2.35, 0); g.add(sign);
      this.scene.add(g);
      this.map.colliders.push({ minX: d.x - 0.4, maxX: d.x + 0.4, minY: 0, maxY: 0.86, minZ: z - 0.1, maxZ: z });
      this.targets.push({
        id: 't' + nextId++, kind: 'target', name: `${d.dist} m`, dist: d.dist, pos: new THREE.Vector3(d.x, 0, z), group: g, face,
        hp: 100, maxHp: 100, down: false, downT: 0, fall: 0, firstHitT: -1, lifeHits: 0,
        hits: 0, head: 0, bull: 0, wob: 0, wobV: 0, holes: [],
      });
    }
  }

  // Ray vs the paper face. Head = the silhouette's head circle. Fallen targets can't be hit.
  targetHit(t, o, d) {
    if (t.down || t.fall > 0.05 || Math.abs(d.z) < 1e-6) return null;
    const pz = t.pos.z + 0.024;
    const tt = (pz - o.z) / d.z;
    if (tt <= 0) return null;
    const x = o.x + d.x * tt - t.pos.x, y = o.y + d.y * tt;
    if (Math.abs(x) > 0.4 || y < 0.85 || y > 1.95) return null;
    const py = y - 1.4;
    const head = x * x + (py - 0.37) ** 2 <= 0.085 * 0.085;
    return { t: tt, head };
  }

  recordTargetHit(t, point, head, dmg) {
    const x = point.x - t.pos.x, py = point.y - 1.4;
    const onPaper = head || (py <= 0.25 && py >= -0.49 && Math.abs(x) <= 0.3);
    const ring = Math.hypot(x, py + 0.05);
    const zone = head ? 'Head' : !onPaper ? 'Board' : ring <= 0.05 ? 'Bullseye' : ring <= 0.11 ? 'Inner ring' : ring <= 0.17 ? 'Outer ring' : 'Body';
    if (onPaper) { t.hits++; this.range.hits++; }
    if (head) { t.head++; this.range.head++; }
    if (zone === 'Bullseye') { t.bull++; this.range.bull++; }
    t.lifeHits++;
    this.range.last = { dist: t.dist, zone, dmg: Math.round(dmg) };
    // bullet hole stuck to the target face, so it falls and stands up with it
    let hole;
    if (t.holes.length < 90) { hole = new THREE.Mesh(this.holeGeo, this.holeMat); t.face.add(hole); t.holes.push(hole); }
    else { hole = t.holes.shift(); t.holes.push(hole); }
    hole.position.set(x, point.y - 0.85, 0.026); hole.rotation.z = Math.random() * 6; hole.visible = true;
    this.burst(point, 4, 0xe9dcc2, 1.5);
  }

  // Damage from bullets, knife or grenades. Returns true when the target goes down.
  damageTarget(t, dmg, weaponId) {
    if (t.down) return false;
    if (t.firstHitT < 0) t.firstHitT = this.time;
    t.hp -= dmg; t.wobV += 1.4;
    if (t.hp > 0) return false;
    t.hp = 0; t.down = true; t.downT = 0;
    const w = WEAPONS[weaponId];
    this.range.lastKill = { dist: t.dist, ttk: Math.max(0, this.time - t.firstHitT), hits: t.lifeHits, gun: w ? w.name : weaponId };
    SFX.sfxTargetDown();
    return true;
  }

  updateTargets(dt) {
    for (const t of this.targets) {
      t.wobV += (-t.wob * 70 - t.wobV * 7) * dt;
      t.wob += t.wobV * dt;
      if (t.down) {
        t.downT += dt;
        t.fall = Math.min(1, t.fall + dt / 0.25);
        if (t.downT >= 2) { t.down = false; SFX.sfxTargetUp(); } // stand back up after 2 seconds
      } else if (t.fall > 0) {
        t.fall = Math.max(0, t.fall - dt / 0.6);
        if (t.fall === 0) { t.hp = t.maxHp; t.firstHitT = -1; t.lifeHits = 0; }
      }
      const f = t.fall < 1 ? t.fall * t.fall * (3 - 2 * t.fall) : 1; // smoothstep
      t.face.rotation.x = -f * 1.45 - t.wob * 0.06;
    }
  }

  clearTargets() {
    for (const t of this.targets) {
      for (const h of t.holes) h.visible = false;
      t.hits = 0; t.head = 0; t.bull = 0; t.hp = t.maxHp; t.firstHitT = -1; t.lifeHits = 0;
    }
    this.range.shots = 0; this.range.hits = 0; this.range.head = 0; this.range.bull = 0; this.range.last = null; this.range.lastKill = null;
    this.hud.notify('TARGETS CLEARED', '', '#ffd34d', 1.2, true);
  }

  // ---------- debug menu actions ----------
  debugAddBot(enemy) {
    if (enemy && !this.isTdm) return;
    const team = enemy ? this.enemyId : this.teamId;
    const slot = this.bots.filter((b) => b.team === team).length;
    this.spawnBot(team, slot, true);
  }

  debugRemoveBot(enemy) {
    let i = -1;
    for (let k = this.bots.length - 1; k >= 0; k--) {
      const b = this.bots[k];
      if (enemy === null || (enemy ? b.team !== this.teamId : b.team === this.teamId)) { i = k; break; }
    }
    if (i < 0) return;
    const b = this.bots[i];
    b.alive = false;
    this.scene.remove(b.c.root);
    if (b.tag) { b.tag.material.map.dispose(); b.tag.material.dispose(); }
    b.c.mixer.stopAllAction();
    this.bots.splice(i, 1);
  }

  debugKillAll() {
    for (const z of this.zombies) if (!z.dead) this.killZombie(z, { name: 'DEV', team: null }, 'knife', false);
  }

  debugSkipWave() {
    if (this.isTdm) return;
    const w = this.wave;
    if (w.state === 'intermission') { w.timer = 0; return; }
    w.spawned = w.toSpawn;
    this.debugKillAll();
  }

  debugSpawn(type, n) {
    if (this.isTdm) return;
    for (let i = 0; i < n; i++) this.spawnZombie(type, false);
  }

  // Floating name tag over teammates so you never shoot a friend
  makeTag(name, css, parent) {
    const tex = canvasTex(256, 64, (g) => {
      g.font = '600 34px Rajdhani, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(name, 128, 26);
      g.fillStyle = '#fff'; g.fillText(name, 128, 26);
      g.fillStyle = css; g.beginPath(); g.moveTo(114, 48); g.lineTo(142, 48); g.lineTo(128, 62); g.closePath(); g.fill();
    });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
    s.scale.set(0.11, 0.0275, 1); s.position.y = 2.15; s.renderOrder = 10;
    parent.add(s);
    return s;
  }

  respawnBot(b) {
    const sp = this.isTdm ? this.pickSpawn(b.team) : this.pickSpawn(b.team, b.slot + 1);
    b.pos.set(sp.x + (Math.random() - 0.5), 0, sp.z + (Math.random() - 0.5));
    b.vel.set(0, 0, 0);
    b.h = sp.h; b.hp = b.maxHp = 100; b.alive = true; b.deathT = 0; b.target = null; b.goal = null;
    b.spawnProt = this.isTdm ? 1.5 : 0; b.stun = 0;
    b.c.model.rotation.x = 0; b.c.root.position.copy(b.pos); b.c.root.visible = true;
    if (b.c.current) b.c.current.paused = false;
    playAction(b.c, 'idle', 0);
  }

  // ------------------------------------------------------------ input
  bindInput() {
    const cv = this.renderer.domElement;
    this.h = {
      kd: (e) => this.onKey(e, true), ku: (e) => this.onKey(e, false),
      md: (e) => this.onMouse(e, true), mu: (e) => this.onMouse(e, false),
      mm: (e) => { if (this.locked() || this.noLock) { this.look.dx += e.movementX || 0; this.look.dy += e.movementY || 0; } },
      wh: (e) => { if (!this.paused && this.p.alive) this.cycleWeapon(e.deltaY > 0 ? 1 : -1); },
      cm: (e) => e.preventDefault(),
      plc: () => { if (!this.locked() && !this.ended && !this.noLock && !this.debugOpen) this.pause(true); },
      ple: () => { this.noLock = true; },
      blur: () => { this.keys.clear(); this.mouse.fire = false; this.mouse.ads = false; },
    };
    addEventListener('keydown', this.h.kd); addEventListener('keyup', this.h.ku);
    cv.addEventListener('mousedown', this.h.md); addEventListener('mouseup', this.h.mu);
    addEventListener('mousemove', this.h.mm); cv.addEventListener('wheel', this.h.wh, { passive: true });
    addEventListener('contextmenu', this.h.cm);
    document.addEventListener('pointerlockchange', this.h.plc);
    document.addEventListener('pointerlockerror', this.h.ple);
    addEventListener('blur', this.h.blur);
  }

  locked() { return document.pointerLockElement === this.renderer.domElement; }

  requestLock() {
    try {
      const r = this.renderer.domElement.requestPointerLock({ unadjustedMovement: false });
      if (r && r.catch) r.catch(() => { this.noLock = true; });
    } catch (e) { this.noLock = true; }
  }

  onKey(e, down) {
    if (this.ended) return;
    const c = e.code;
    if (this.debugOpen || c === 'Backquote') return;
    if (c === 'Tab') { e.preventDefault(); this.showBoard = down; return; }
    if (down && c === 'Escape' && this.noLock) { this.pause(!this.paused); return; }
    if (down && c === 'KeyP') { this.pause(!this.paused); if (!this.paused) this.requestLock(); return; }
    if (down && c === 'KeyL' && !this.paused) { window.__openLoadout && window.__openLoadout(); return; }
    if (down) this.keys.add(c); else this.keys.delete(c);
    if (!down || this.paused || !this.p.alive) return;
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(c)) e.preventDefault();
    if (c === 'KeyR') this.startReload();
    else if (c === 'Digit1') this.switchTo(0);
    else if (c === 'Digit2') this.switchTo(1);
    else if (c === 'KeyG') this.throwGrenade('frag');
    else if (c === 'KeyQ') this.throwGrenade('flash');
    else if (c === 'Digit3') this.useStreak('uav');
    else if (c === 'Digit4') this.useStreak('armor');
    else if (c === 'Digit5') this.useStreak('gdeagle');
    else if (c === 'KeyV' || c === 'KeyF') this.startMelee();
    else if (c === 'KeyT' && this.isRange) this.clearTargets();
    else if (c === 'KeyE' && this.shop) this.shop.use();
  }

  onMouse(e, down) {
    if (this.ended) return;
    if (down && this.paused) return;
    if (down && this.debugOpen) return;
    if (down && !this.locked() && !this.noLock) { this.requestLock(); return; }
    if (e.button === 0) { this.mouse.fire = down; if (!down) this.mouse.consumed = false; }
    if (e.button === 2) this.mouse.ads = down;
  }

  pause(v) {
    if (this.ended) return;
    // TDM keeps running while paused (like a real online match); Zombies freezes
    this.paused = v;
    if (!v) { document.getElementById('pauseMain').style.display = ''; document.getElementById('loadPick').style.display = 'none'; }
    document.getElementById('pauseSub').textContent = this.isTdm ? 'The match keeps going while you are paused.' : 'Your squad holds position while you are away.';
    document.getElementById('pause').classList.toggle('on', v);
    this.keys.clear(); this.mouse.fire = false; this.mouse.ads = false;
    if (v && document.pointerLockElement) document.exitPointerLock();
  }

  // ------------------------------------------------------------ weapons
  switchTo(i) {
    const p = this.p;
    if (!p.slots[i] || i === p.cur || p.swap) return;
    p.reload = null;
    p.swap = { t: 0, dur: 0.42, to: i, changed: false };
  }

  cycleWeapon(d) {
    const p = this.p, n = p.slots.length;
    let i = p.cur;
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (p.slots[i]) break; }
    this.switchTo(i);
  }

  startReload() {
    const p = this.p, id = this.curWeapon(), w = WEAPONS[id], a = p.ammo[id];
    if (!a || p.reload || p.swap || a.mag >= w.mag || a.reserve <= 0 || w.reload === 0) return;
    p.reload = { t: 0, dur: w.reload };
    SFX.sfxReload(w.reload);
  }

  startMelee() {
    const p = this.p;
    if (p.melee >= 0 || p.swap) return;
    p.reload = null; p.melee = 0; p.meleeHit = false;
    const w = WEAPONS[p.meleeId] || WEAPONS.knife;
    if (w.heavy) SFX.sfxSwing(true); else SFX.sfxKnife();
  }

  useStreak(id) {
    const p = this.p;
    if (!p.ready[id]) return;
    p.ready[id] = false; p.used[id] = true;
    SFX.sfxStreak();
    this.grantXP(XP.streakUse, 'Killstreak');
    if (id === 'uav') {
      this.uav = UAV_TIME; SFX.sfxUav(); SFX.say('U A V online');
      this.hud.notify('UAV ONLINE', this.isTdm ? 'Enemies revealed on your minimap' : 'Zombies revealed on your minimap', '#ff6b6b');
      this.reward(addStat('uavs'));
    } else if (id === 'armor') {
      p.maxHp = PLAYER.baseHp + 50; p.hp = p.maxHp; SFX.sfxHeal(); SFX.say('Health boost');
      this.hud.notify('+50 HEALTH', '150 HP until you go down', '#4dff88');
    } else if (id === 'gdeagle') {
      p.slots[2] = 'gdeagle'; p.ammo.gdeagle = { mag: 4, reserve: 0 };
      SFX.say('Golden Deagle');
      this.hud.notify('GOLDEN DEAGLE', 'One shot kills · 4 bullets', '#ffcf3a');
      p.swap = null; this.switchTo(2);
    }
  }

  // ------------------------------------------------------------ effects
  initEffects() {
    this.tracers = [];
    const tm = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 48; i++) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const l = new THREE.Line(g, tm.clone()); l.visible = false; l.frustumCulled = false; this.scene.add(l);
      this.tracers.push({ l, life: 0 });
    }
    this.tracerI = 0;
    this.decals = [];
    const dg = new THREE.PlaneGeometry(0.16, 0.16);
    const dm = new THREE.MeshBasicMaterial({ map: decalTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    for (let i = 0; i < (this.isRange ? 320 : 70); i++) { const m = new THREE.Mesh(dg, dm); m.visible = false; this.scene.add(m); this.decals.push(m); }
    this.decalI = 0;
    // blood splats on floors and walls (fade out after a while)
    this.bloods = [];
    const btex = bloodTexture();
    for (let i = 0; i < 48; i++) {
      const g = new THREE.PlaneGeometry(1, 1);
      const k = i % 4, uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setX(j, (k + uv.getX(j)) / 4);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: btex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.visible = false; m.renderOrder = 1;
      this.scene.add(m); this.bloods.push({ m, t: 0 });
    }
    this.bloodI = 0;
    const N = 700;
    this.pN = N; this.pI = 0;
    this.pPos = new Float32Array(N * 3); this.pCol = new Float32Array(N * 3); this.pVel = new Float32Array(N * 3); this.pLife = new Float32Array(N);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, sizeAttenuation: true }));
    this.pts.frustumCulled = false;
    for (let i = 0; i < N; i++) this.pPos[i * 3 + 1] = -999;
    this.scene.add(this.pts);
    this.mLight = new THREE.PointLight(0xffc070, 0, 9, 2);
    this.scene.add(this.mLight);
    this.exLight = new THREE.PointLight(0xffb060, 0, 24, 2);
    this.scene.add(this.exLight);
    this.grenades = [];
    this.shake = 0;
  }

  tracer(a, b) {
    const t = this.tracers[this.tracerI++ % this.tracers.length];
    const arr = t.l.geometry.attributes.position.array;
    arr[0] = a.x; arr[1] = a.y; arr[2] = a.z; arr[3] = b.x; arr[4] = b.y; arr[5] = b.z;
    t.l.geometry.attributes.position.needsUpdate = true;
    t.l.visible = true; t.life = 0.06; t.l.material.opacity = 0.85;
  }

  // Blood when someone (or something) gets hit: a directional spray plus a splat on the
  // wall behind them or the floor under them
  blood(point, dir, big = false, scale = 1) {
    const n = big ? 22 : 12;
    for (let k = 0; k < n; k++) {
      const i = this.pI++ % this.pN;
      this.pPos[i * 3] = point.x; this.pPos[i * 3 + 1] = point.y; this.pPos[i * 3 + 2] = point.z;
      const sp = 1.5 + Math.random() * 3.5;
      this.pVel[i * 3] = dir.x * sp + (Math.random() - 0.5) * 2.2;
      this.pVel[i * 3 + 1] = dir.y * sp + Math.random() * 2.2;
      this.pVel[i * 3 + 2] = dir.z * sp + (Math.random() - 0.5) * 2.2;
      const s = 0.45 + Math.random() * 0.4;
      this.pCol[i * 3] = 0.55 * s; this.pCol[i * 3 + 1] = 0.02 * s; this.pCol[i * 3 + 2] = 0.03 * s;
      this.pLife[i] = 0.35 + Math.random() * 0.45;
    }
    // splat: wall within reach behind the target, otherwise the floor
    if (Math.random() < (big ? 0.95 : 0.6)) {
      const flat = V().set(dir.x, 0, dir.z);
      if (flat.lengthSq() < 1e-4) flat.set(1, 0, 0);
      flat.normalize();
      const r = this.rayWalls(point, flat, 2.6);
      if (r.t < 2.6 && r.n && Math.abs(r.n.y) < 0.5) this.splat(V().copy(point).addScaledVector(flat, r.t), V().copy(r.n), (0.45 + Math.random() * 0.4) * scale, point.y);
      else {
        const gx = point.x + flat.x * (0.4 + Math.random() * 1.2), gz = point.z + flat.z * (0.4 + Math.random() * 1.2);
        this.splat(V().set(gx, this.groundAt(gx, gz) + 0.012, gz), _v3.set(0, 1, 0), (0.6 + Math.random() * 0.5) * scale);
      }
    }
  }

  splat(pos, n, size, fromY) {
    const b = this.bloods[this.bloodI++ % this.bloods.length];
    b.m.position.copy(pos).addScaledVector(n, 0.01);
    if (fromY !== undefined) b.m.position.y = Math.max(0.15, Math.min(fromY, b.m.position.y));
    b.m.lookAt(_v1.copy(b.m.position).add(n));
    b.m.rotateZ(Math.random() * 6.28);
    b.m.scale.set(size, size * (0.8 + Math.random() * 0.4), 1);
    b.m.material.opacity = 1; b.m.visible = true; b.t = 30;
  }

  // top of whatever low floor (raised sidewalk etc.) is under a point
  groundAt(x, z) {
    let y = 0;
    for (const c of this.map.colliders) if (c.maxY <= 0.5 && x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) y = Math.max(y, c.maxY);
    return y;
  }

  decal(point, n) {
    const d = this.decals[this.decalI++ % this.decals.length];
    d.position.copy(point).addScaledVector(n, 0.01);
    d.lookAt(_v3.copy(d.position).add(n));
    d.rotation.z = Math.random() * 6;
    d.visible = true;
  }

  burst(pos, n, color, speed, up = 1) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.pI++ % this.pN;
      this.pPos[i * 3] = pos.x; this.pPos[i * 3 + 1] = pos.y; this.pPos[i * 3 + 2] = pos.z;
      this.pVel[i * 3] = (Math.random() - 0.5) * speed; this.pVel[i * 3 + 1] = Math.random() * speed * up; this.pVel[i * 3 + 2] = (Math.random() - 0.5) * speed;
      const s = 0.7 + Math.random() * 0.5;
      this.pCol[i * 3] = c.r * s; this.pCol[i * 3 + 1] = c.g * s; this.pCol[i * 3 + 2] = c.b * s;
      this.pLife[i] = 0.4 + Math.random() * 0.4;
    }
  }

  updateEffects(dt) {
    for (const b of this.bloods) if (b.t > 0) { b.t -= dt; if (b.t < 6) b.m.material.opacity = Math.max(0, b.t / 6); if (b.t <= 0) b.m.visible = false; }
    for (const t of this.tracers) if (t.life > 0) { t.life -= dt; t.l.material.opacity = Math.max(0, t.life / 0.06) * 0.85; if (t.life <= 0) t.l.visible = false; }
    const P = this.pPos, Vv = this.pVel;
    for (let i = 0; i < this.pN; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      if (this.pLife[i] <= 0) { P[i * 3 + 1] = -999; continue; }
      Vv[i * 3 + 1] -= 12 * dt;
      P[i * 3] += Vv[i * 3] * dt; P[i * 3 + 1] += Vv[i * 3 + 1] * dt; P[i * 3 + 2] += Vv[i * 3 + 2] * dt;
      if (P[i * 3 + 1] < 0.02) { P[i * 3 + 1] = 0.02; Vv[i * 3] *= 0.5; Vv[i * 3 + 2] *= 0.5; Vv[i * 3 + 1] = 0; }
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.geometry.attributes.color.needsUpdate = true;
    if (this.mLight.intensity > 0) this.mLight.intensity = Math.max(0, this.mLight.intensity - dt * 400);
    if (this.exLight.intensity > 0) this.exLight.intensity = Math.max(0, this.exLight.intensity - dt * 900);
  }

  // ------------------------------------------------------------ physics
  moveBody(pos, vel, dt, r, h, step, state, climb = false) {
    const cols = this.map.colliders;
    const axis = (ax, dv) => {
      if (!dv) return;
      const old = pos[ax];
      pos[ax] += dv;
      for (const c of cols) {
        if (climb && c.vault) continue;
        if (pos.x + r <= c.minX || pos.x - r >= c.maxX || pos.z + r <= c.minZ || pos.z - r >= c.maxZ) continue;
        if (pos.y >= c.maxY - 0.001 || pos.y + h <= c.minY) continue;
        if (c.maxY - pos.y <= step && state.onGround) { pos.y = c.maxY; continue; }
        const lo = ax === 'x' ? c.minX : c.minZ, hi = ax === 'x' ? c.maxX : c.maxZ;
        // already inside it before this step (spawned or shoved in)? leave by the nearest side,
        // never by the direction of travel, or a thin wall gets walked straight through
        const wasIn = old + r > lo && old - r < hi;
        const toLo = wasIn ? pos[ax] - lo < hi - pos[ax] : dv > 0;
        pos[ax] = toLo ? lo - r - 0.001 : hi + r + 0.001;
      }
    };
    axis('x', vel.x * dt);
    axis('z', vel.z * dt);
    let ground = 0, ceil = Infinity;
    for (const c of cols) {
      if (climb && c.vault) continue;
      if (pos.x + r <= c.minX || pos.x - r >= c.maxX || pos.z + r <= c.minZ || pos.z - r >= c.maxZ) continue;
      if (c.maxY <= pos.y + 0.05 && c.maxY > ground) ground = c.maxY;
      if (c.minY >= pos.y + h - 0.05 && c.minY < ceil) ceil = c.minY;
    }
    vel.y -= PLAYER.gravity * dt;
    pos.y += vel.y * dt;
    if (pos.y + h > ceil && vel.y > 0) { pos.y = ceil - h; vel.y = 0; }
    if (pos.y <= ground) { pos.y = ground; vel.y = 0; state.onGround = true; }
    else state.onGround = pos.y - ground < 0.02;
    const B = this.map.bounds - r;
    pos.x = Math.max(-B, Math.min(B, pos.x)); pos.z = Math.max(-B, Math.min(B, pos.z));
  }

  rayWalls(o, d, maxT = 300) {
    let best = maxT, nx = 0, ny = 1, nz = 0;
    if (d.y < -1e-6) { const t = -o.y / d.y; if (t > 0 && t < best) { best = t; nx = 0; ny = 1; nz = 0; } }
    for (const c of this.map.colliders) {
      let tmin = 0, tmax = best, ax = -1, sgn = 0;
      for (let k = 0; k < 3; k++) {
        const oo = k === 0 ? o.x : k === 1 ? o.y : o.z, dd = k === 0 ? d.x : k === 1 ? d.y : d.z;
        const mn = k === 0 ? c.minX : k === 1 ? c.minY : c.minZ, mx = k === 0 ? c.maxX : k === 1 ? c.maxY : c.maxZ;
        if (Math.abs(dd) < 1e-9) { if (oo < mn || oo > mx) { tmin = Infinity; break; } continue; }
        let t1 = (mn - oo) / dd, t2 = (mx - oo) / dd, s = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
        if (t1 > tmin) { tmin = t1; ax = k; sgn = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { tmin = Infinity; break; }
      }
      if (tmin < best && tmin > 0 && ax >= 0) { best = tmin; nx = ax === 0 ? sgn : 0; ny = ax === 1 ? sgn : 0; nz = ax === 2 ? sgn : 0; }
    }
    return { t: best, n: _v2.set(nx, ny, nz) };
  }

  // Can this zombie just walk straight at its target? Seeing it isn't enough (you can see
  // through a window but not walk through it), so check two rays at knee height, one per shoulder.
  clearWalk(z, t, d) {
    const px = -(t.pos.z - z.pos.z) / d * 0.32, pz = (t.pos.x - z.pos.x) / d * 0.32;
    for (const sgn of [-1, 1]) {
      if (!this.los(_v1.set(z.pos.x + px * sgn, z.pos.y + 0.45, z.pos.z + pz * sgn), _v3.set(t.pos.x + px * sgn, t.pos.y + 0.45, t.pos.z + pz * sgn))) return false;
    }
    return true;
  }

  los(a, b) {
    _dir.subVectors(b, a); const d = _dir.length(); _dir.divideScalar(d);
    return this.rayWalls(a, _dir, d).t >= d - 0.05;
  }

  // ------------------------------------------------------------ shooting
  // Head sphere + body box for any character with a skeleton (zombies and bots)
  hitTest(ent, o, d) {
    const s = ent.def ? ent.def.scale : 1;
    if (ent.c.bones.head) { ent.c.bones.head.getWorldPosition(_v1); _v1.y += (ent.c.headOffset ?? 0.09) * s; }
    else _v1.set(ent.pos.x, ent.pos.y + 1.62 * s, ent.pos.z); // model without a head bone
    const hr = (ent.c.headR ?? 0.15) * s;
    const ox = o.x - _v1.x, oy = o.y - _v1.y, oz = o.z - _v1.z;
    const bq = ox * d.x + oy * d.y + oz * d.z, cq = ox * ox + oy * oy + oz * oz - hr * hr, disc = bq * bq - cq;
    let tHead = Infinity;
    if (disc > 0) { const t = -bq - Math.sqrt(disc); if (t > 0) tHead = t; }
    const r = 0.3 * s, top = _v1.y - 0.13 * s;
    const mn = [ent.pos.x - r, ent.pos.y, ent.pos.z - r], mx = [ent.pos.x + r, top, ent.pos.z + r];
    const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
    let tmin = 0, tmax = Infinity;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(dd[k]) < 1e-9) { if (oo[k] < mn[k] || oo[k] > mx[k]) { tmin = Infinity; break; } continue; }
      let t1 = (mn[k] - oo[k]) / dd[k], t2 = (mx[k] - oo[k]) / dd[k];
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) { tmin = Infinity; break; }
    }
    if (tHead <= tmin) return tHead < Infinity ? { t: tHead, head: true } : null;
    return tmin < Infinity ? { t: tmin, head: false } : null;
  }

  // Everything the player is allowed to shoot
  shootables() {
    const list = [];
    for (const z of this.zombies) if (!z.dead) list.push(z);
    for (const b of this.bots) if (b.alive && b.team !== this.teamId) list.push(b);
    if (this.targets) for (const t of this.targets) list.push(t);
    return list;
  }

  playerFire() {
    const p = this.p, id = this.curWeapon(), w = WEAPONS[id], a = p.ammo[id];
    if (p.fireCd > 0 || p.swap || p.reload || p.melee >= 0 || p.throwT >= 0) return;
    if (!w.auto && this.mouse.consumed) return;
    this.mouse.consumed = true;
    if (a.mag <= 0) {
      SFX.sfxClick(); p.fireCd = 0.25;
      if (a.reserve > 0) this.startReload();
      return;
    }
    if (!DEBUG.ammo) a.mag--;
    p.fireCd = Math.max(-0.03, p.fireCd) + 60 / w.rpm;
    p.spawnProt = 0;
    p.lastShotT = this.time;
    const cam = this.camera;
    const fwd = _v3.set(0, 0, -1).applyQuaternion(cam.quaternion).clone();
    const right = V().set(1, 0, 0).applyQuaternion(cam.quaternion);
    const up = V().set(0, 1, 0).applyQuaternion(cam.quaternion);
    const spread = this.currentSpread();
    const muzzle = cam.position.clone().addScaledVector(fwd, 0.7).addScaledVector(right, 0.13 * (1 - p.adsT)).addScaledVector(up, -0.09 - 0.03 * (1 - p.adsT));
    const pellets = w.pellets || 1;
    if (this.isRange) this.range.shots += pellets;
    const hits = new Map();
    const targets = this.shootables();
    for (let i = 0; i < pellets; i++) {
      const a1 = Math.random() * Math.PI * 2, r1 = Math.sqrt(Math.random()) * spread;
      const dir = fwd.clone().addScaledVector(right, Math.cos(a1) * r1).addScaledVector(up, Math.sin(a1) * r1).normalize();
      this.hitscan(cam.position, dir, w, muzzle, hits, i < 3 || pellets === 1, targets);
    }
    let anyHead = false, any = false, killed = false;
    for (const [t, h] of hits) {
      any = true; anyHead = anyHead || h.head;
      if (this.damage(t, h.dmg, h.head, this.p, id, h.point)) killed = true;
    }
    if (any) { this.hud.hitmarker(killed ? 'kill' : anyHead ? 'head' : 'hit'); SFX.sfxHit(anyHead); if (killed) SFX.sfxKill(); }
    const adsK = 1 - p.adsT * 0.45;
    p.pitch += w.recoil * adsK; p.recoilBack += w.recoil * adsK * 0.6;
    p.yaw += (Math.random() - 0.5) * w.recoil * 0.6 * adsK;
    p.bloom = Math.min(0.06, p.bloom + w.recoil * 0.5);
    p.kick = 1;
    this.vm.muzzleFlash();
    this.mLight.position.copy(muzzle); this.mLight.intensity = 25;
    SFX.sfxShot(w.sound, 0.9);
    if (w.bolt) SFX.sfxBolt();
    if (w.pump) SFX.sfxPump();
    if (w.oneShot && a.mag <= 0) setTimeout(() => this.removeGoldDeagle(), 450);
  }

  removeGoldDeagle() {
    const p = this.p;
    if (p.slots[2] !== 'gdeagle') return;
    p.slots[2] = null;
    if (p.last === 2) p.last = 1;
    if (p.cur === 2) {
      // switch straight back to the primary and play the "raise" half of the swap animation
      p.cur = 0; p.reload = null;
      const id = p.slots[0];
      this.vm.setWeapon(id, getWeaponSkin(id), this.sleeveColor);
      p.swap = { t: 0.21, dur: 0.42, to: 0, changed: true };
    }
  }

  hitscan(origin, dir, w, muzzle, hits, drawTracer, targets) {
    const wall = this.rayWalls(origin, dir, 250);
    const cand = [];
    for (const z of targets) {
      _v1.subVectors(z.pos, origin); const along = _v1.dot(dir);
      if (along < -1 || along > wall.t + 1) continue;
      const perp2 = _v1.lengthSq() - along * along;
      const sc = z.def ? z.def.scale : 1;
      if (perp2 > 4 * sc * sc) continue;
      const h = z.kind === 'target' ? this.targetHit(z, origin, dir) : this.hitTest(z, origin, dir);
      if (h && h.t < wall.t) cand.push({ z, t: h.t, head: h.head });
    }
    cand.sort((a, b) => a.t - b.t);
    const pierce = w.pierce || 1;
    let endT = wall.t;
    for (let i = 0; i < Math.min(pierce, cand.length); i++) {
      const c = cand[i];
      const point = origin.clone().addScaledVector(dir, c.t);
      const dmg = w.dmg * (c.head ? w.head : 1);
      const prev = hits.get(c.z);
      if (prev) { prev.dmg += dmg; prev.head = prev.head || c.head; }
      else hits.set(c.z, { dmg: w.oneShot ? 1e6 : dmg, head: c.head, point });
      if (c.z.kind === 'target') { this.recordTargetHit(c.z, point, c.head, w.oneShot ? 0 : dmg); endT = c.t; continue; }
      this.blood(point, dir, c.head, c.z.def ? c.z.def.scale : 1);
      endT = c.t;
    }
    const end = origin.clone().addScaledVector(dir, Math.min(endT, 250));
    if (cand.length < pierce || !cand.length) {
      if (wall.t < 250) { this.decal(end, wall.n); this.burst(end, 5, 0xd8c8a0, 2.5); }
    }
    if (drawTracer) this.tracer(muzzle, end);
  }

  currentSpread() {
    const p = this.p, w = WEAPONS[this.curWeapon()];
    let s = w.spread + (w.adsSpread - w.spread) * p.adsT;
    const hs = Math.hypot(p.vel.x, p.vel.z);
    s += (hs / PLAYER.walk) * 0.025 * (1 - p.adsT * 0.8);
    if (!p.onGround) s += 0.05;
    if (p.crouch > 0.5) s *= 0.75;
    return s + p.bloom;
  }

  // Generic damage: zombies, bots and the player. Returns true on a kill.
  damage(t, dmg, head, shooter, weaponId, point) {
    if (t.kind === 'target') return this.damageTarget(t, dmg, weaponId);
    if (t.kind === 'zombie') {
      if (t.dead) return false;
      t.hp -= dmg; t.flinch = 0.12;
      const mine = shooter === this.p && this.shop;
      if (t.hp > 0) {
        // +10 a hit (once per shot, so shotgun pellets don't count ten times)
        if (mine && t.ptsT !== this.time) { t.ptsT = this.time; this.addPoints(ZOMBIE_ECON.hit); }
        return false;
      }
      if (mine) this.addPoints(WEAPONS[weaponId] && WEAPONS[weaponId].slot === 'melee' ? ZOMBIE_ECON.melee : head ? ZOMBIE_ECON.head : ZOMBIE_ECON.kill);
      this.killZombie(t, shooter, weaponId, head);
      return true;
    }
    if (!t.alive || t.spawnProt > 0) return false;
    if (t.isPlayer && DEBUG.god) return false;
    t.hp -= dmg;
    if (t.isPlayer) {
      t.lastHurt = this.time;
      this.hud.damage(dmg); SFX.sfxHurt();
      if (shooter && shooter.pos) {
        const ang = Math.atan2(-(shooter.pos.x - t.pos.x), -(shooter.pos.z - t.pos.z));
        this.hud.damageDir(angDiff(t.yaw, ang));
      }
    }
    if (t.hp > 0) return false;
    this.killSoldier(t, shooter, weaponId, head);
    return true;
  }

  // Zombies points you spend on wall-buys and the Mystery Box
  addPoints(n) {
    if (!this.shop) return;
    this.p.points += n;
    this.hud.points(this.p.points, n);
  }

  // XP for anything the player does. Objective modes (Domination, CTF) will call this too.
  grantXP(amount, label) {
    if (amount <= 0) return;
    this.session.xp += amount;
    this.hud.xpPop(amount, label);
    const ups = addXP(amount);
    if (ups.length) {
      this.session.levelUps.push(...ups);
      const l = ups[ups.length - 1]; // one notice even if several levels came at once
      SFX.sfxChallenge();
      this.hud.notify(`LEVEL UP · ${l}`, l >= MAX_LEVEL ? 'Commander · you can Prestige from the menu' : rankName(l), '#ffd34d', 3);
    }
    this.hud.levelBar(levelInfo(this.profile.xp), this.profile.prestige || 0);
  }

  creditPlayerKill(weaponId, head, pts, pvp, ztype) {
    const p = this.p, w = WEAPONS[weaponId];
    let xp = pvp ? XP.pvpKill : (XP.zombieKill[ztype] || 50);
    if (head) xp += pvp ? XP.pvpHead : XP.zombieHead;
    const isMelee = w.slot === 'melee';
    if (isMelee) xp += XP.knife;
    this.grantXP(xp, head ? 'Headshot' : isMelee ? 'Melee kill' : 'Kill');
    p.kills++; p.streak++;
    p.score += pts + (head ? 50 : 0);
    this.session.kills++; if (head) this.session.headshots++;
    this.session.bestStreak = Math.max(this.session.bestStreak, p.streak);
    let done = addStat(pvp ? 'pvpKills' : 'kills');
    done = done.concat(addStat('kills_' + w.cls));
    if (head) done = done.concat(addStat('headshots'));
    this.reward(done);
    for (const k of KILLSTREAKS) {
      if (p.streak === k.kills && !p.ready[k.id] && !p.used[k.id]) {
        p.ready[k.id] = true;
        SFX.sfxStreak();
        this.hud.notify(k.name.toUpperCase() + ' READY', `Press ${k.key} to use`, '#ffd34d', 2, true);
        SFX.say(k.id === 'uav' ? 'U A V ready' : k.id === 'armor' ? 'Health boost ready' : 'Golden Deagle ready');
        if (k.id === 'gdeagle') this.reward(addStat('gdeagles'));
      }
    }
  }

  killZombie(z, killer, weaponId, head) {
    z.dead = true; z.deathT = 0;
    z.c.fallDir = Math.random() < 0.5 ? 1 : -1;
    playZombieDeath(z.c);
    this.hud.killfeed(killer.name, killer.team, weaponId, ZNAME[z.type], head, this.teamId);
    if (killer === this.p) this.creditPlayerKill(weaponId, head, z.def.reward, false, z.type);
    else if (killer.kills !== undefined) { killer.kills++; killer.score += z.def.reward; }
  }

  killSoldier(v, killer, weaponId, head) {
    v.alive = false; v.deaths++; v.deathT = 0; v.hp = 0;
    const kName = killer ? killer.name : '?';
    this.hud.killfeed(kName, killer && killer.team, weaponId, v.name, head, this.teamId, v.team);
    if (killer && killer !== v && killer.kind !== 'zombie') {
      if (killer === this.p) this.creditPlayerKill(weaponId, head, 100, true);
      else { killer.kills++; killer.score += 100 + (head ? 50 : 0); }
      if (this.isTdm) { this.teamScore[killer.team]++; this.checkTdmEnd(); }
    }
    if (v.isPlayer) { v.killedBy = killer; this.playerDie(); }
    else {
      v.c.fallDir = Math.random() < 0.5 ? 1 : -1;
      if (v.c.current) v.c.current.paused = true;
      if (this.isTdm) v.respawnT = 4;
      else { v.respawnT = 6; this.useTicket(); }
    }
  }

  reward(list) {
    for (const c of list || []) {
      const r = rewardInfo(c.reward);
      this.session.challenges.push(c);
      SFX.sfxChallenge();
      this.hud.notify('CHALLENGE COMPLETE: ' + c.name.toUpperCase(), `Unlocked ${r.kind}: ${r.name}`, '#4de8ff', 3.4);
      this.grantXP(XP.challenge, 'Challenge');
    }
  }

  // ------------------------------------------------------------ zombies
  spawnZombie(forceType, counted = true) {
    const n = Math.max(1, this.wave.n), r = Math.random();
    const bruteP = n >= 4 ? Math.min(0.18, 0.04 * (n - 3)) : 0;
    const runP = n >= 2 ? Math.min(0.45, 0.1 * (n - 1)) : 0;
    const type = forceType || (r < bruteP ? 'brute' : r < bruteP + runP ? 'runner' : 'walker');
    const sp = this.pickZombieSpot();
    const def = ZOMBIES[type];
    let z = this.zombiePool[type].pop();
    if (!z) {
      const c = createZombie(type);
      z = { id: 'z' + nextId++, kind: 'zombie', name: ZNAME[type], team: null, type, def, c, pos: V(), vel: V(), state: { onGround: true } };
    }
    z.c.model.rotation.x = 0;
    z.c.root.position.y = 0;
    resetZombieAnim(z.c);
    z.pos.set(sp.x, 0, sp.z);
    z.vel.set(0, 0, 0);
    // face the nearest survivor while digging out
    const near = this.humans().reduce((a, h) => (!a || (h.pos.x - sp.x) ** 2 + (h.pos.z - sp.z) ** 2 < (a.pos.x - sp.x) ** 2 + (a.pos.z - sp.z) ** 2 ? h : a), null);
    z.h = near ? Math.atan2(-(near.pos.x - sp.x), -(near.pos.z - sp.z)) : Math.atan2(z.pos.x, z.pos.z);
    // rise out of the ground (or the floor of a building)
    z.riseDur = type === 'brute' ? 2.0 : type === 'runner' ? 1.1 : 1.5;
    z.rise = z.riseDur; z.lift = 0; z.from = sp.kind;
    this.addMound(sp.x, sp.z, def.scale);
    if (z.c.quaternius) playAction(z.c, z.c.actions.idle_attack ? 'idle_attack' : 'idle', 0, 1.3);
    // a bit tougher than before since the squad is now 4 instead of 6
    z.maxHp = z.hp = def.hp * (1 + (n - 1) * 0.15);
    z.speed = def.speed + (type === 'walker' ? Math.min(0.9, (n - 1) * 0.07) : type === 'runner' ? Math.min(0.8, (n - 3) * 0.05) : 0);
    z.speed *= 0.9 + Math.random() * 0.2;
    z.dead = false; z.deathT = 0; z.climbing = false; z.attackCd = 0.6; z.targetT = 0; z.target = null; z.losT = 0; z.los = false;
    z.groanT = 1 + Math.random() * 5; z.flinch = 0; z.sway = Math.random() * 6; z.stun = 0;
    z.c.root.position.copy(z.pos); z.c.root.position.y = -1.9 * def.scale; z.c.root.rotation.y = z.h; z.c.root.visible = true;
    this.scene.add(z.c.root);
    this.zombies.push(z);
    if (counted) this.wave.spawned++;
  }

  // Where the next zombie claws its way out:
  //  * the dirt somewhere 9–26 m from a survivor (out of the ground)
  //  * inside a building nobody is in (then it climbs out a window or walks out the door)
  //  * the old edge spawns outside the walls as a fallback
  pickZombieSpot() {
    const md = MAPS[this.mapId], humans = this.humans(), ints = this.map.interiors || [];
    const far = (x, z, d) => humans.every((h) => (h.pos.x - x) ** 2 + (h.pos.z - z) ** 2 > d * d);
    const inside = (x, z, pad = 0.6) => ints.some((r) => Math.abs(x - r.x) < r.w / 2 + pad + 0.6 && Math.abs(z - r.z) < r.d / 2 + pad + 0.6);
    const reach = (x, z) => { const g = this.znav; return g.dist[g.ix(z) * g.n + g.ix(x)] < 1e6; };
    const roll = Math.random();
    if (ints.length && roll < 0.38) {
      for (let tries = 0; tries < 8; tries++) {
        const r = ints[(Math.random() * ints.length) | 0];
        const x = r.x + (Math.random() - 0.5) * (r.w - 0.6), z = r.z + (Math.random() - 0.5) * (r.d - 0.6);
        const occupied = humans.some((h) => Math.abs(h.pos.x - r.x) < r.w / 2 + 0.6 && Math.abs(h.pos.z - r.z) < r.d / 2 + 0.6);
        if (!occupied && far(x, z, 7) && this.znav.isOpen(x, z) && reach(x, z)) return { x, z, kind: 'building' };
      }
    }
    if (humans.length && roll < 0.85) {
      const half = md.half - 1.5;
      for (let tries = 0; tries < 14; tries++) {
        const h = humans[(Math.random() * humans.length) | 0];
        const a = Math.random() * Math.PI * 2, d = 9 + Math.random() * 17;
        const x = h.pos.x + Math.cos(a) * d, z = h.pos.z + Math.sin(a) * d;
        if (Math.abs(x) > half || Math.abs(z) > half || inside(x, z) || !far(x, z, 8.5)) continue;
        if (!this.znav.isOpen(x, z) || !this.znav.isOpen(x + 0.6, z) || !this.znav.isOpen(x - 0.6, z) || !this.znav.isOpen(x, z + 0.6) || !this.znav.isOpen(x, z - 0.6)) continue;
        if (!reach(x, z)) continue;
        return { x, z, kind: 'ground' };
      }
    }
    const spots = md.zombieSpawns;
    let s = null;
    for (let tries = 0; tries < 10 && !s; tries++) { const c = spots[(Math.random() * spots.length) | 0]; if (far(c[0], c[1], 14)) s = c; }
    s = s || spots[(Math.random() * spots.length) | 0];
    return { x: s[0] + (Math.random() - 0.5) * 3, z: s[1] + (Math.random() - 0.5) * 3, kind: 'edge' };
  }

  // Broken-up dirt where a zombie came out (fades after a while)
  addMound(x, z, s = 1) {
    let m = this.mounds.find((o) => o.t <= 0);
    if (!m && this.mounds.length < 24) {
      if (!this._moundGeo) {
        const g = new THREE.DodecahedronGeometry(0.75, 0); g.scale(1, 0.28, 1); g.translate(0, 0.02, 0);
        this._moundGeo = g;
        this._moundMat = new THREE.MeshStandardMaterial({ color: 0x3d2f22, roughness: 1, flatShading: true, transparent: true });
      }
      const mesh = new THREE.Mesh(this._moundGeo, this._moundMat.clone());
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      m = { mesh, t: 0 };
      this.mounds.push(m);
    }
    if (!m) m = this.mounds.reduce((a, o) => (o.t < a.t ? o : a));
    m.t = 9; m.s = s; m.mesh.visible = true;
    m.mesh.position.set(x, 0, z); m.mesh.rotation.y = Math.random() * 6;
    m.mesh.scale.setScalar(0.01); m.mesh.material.opacity = 1;
    const d = Math.hypot(this.camera.position.x - x, this.camera.position.z - z);
    SFX.sfxDirt(0.9 / (1 + d * 0.1));
  }

  updateMounds(dt) {
    for (const m of this.mounds) {
      if (m.t <= 0) continue;
      m.t -= dt;
      const grow = Math.min(1, (9 - m.t) / 0.5);
      m.mesh.scale.set(m.s * (0.6 + grow * 0.6), m.s * grow, m.s * (0.6 + grow * 0.6));
      m.mesh.material.opacity = Math.min(1, m.t / 2);
      if (m.t <= 0) m.mesh.visible = false;
    }
  }

  humans() {
    const list = [];
    if (this.p.alive) list.push(this.p);
    for (const b of this.bots) if (b.alive) list.push(b);
    return list;
  }

  updateZombies(dt) {
    const humans = this.humans();
    const camPos = this.camera.position;
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.dead) {
        z.deathT += dt;
        updateDeath(z.c, z.deathT, dt);
        if (z.deathT > 4) { this.scene.remove(z.c.root); this.zombies.splice(i, 1); this.zombiePool[z.type].push(z); }
        continue;
      }
      if (z.rise > 0) {
        // clawing out of the ground: can be shot (once the head is up) but can't move or bite yet
        z.rise -= dt;
        const k = 1 - Math.max(0, z.rise) / z.riseDur, e = 1 - (1 - k) * (1 - k);
        z.c.root.position.set(z.pos.x + Math.sin(this.time * 31 + z.sway) * 0.02 * (1 - k), z.pos.y - 1.9 * z.def.scale * (1 - e), z.pos.z);
        if (Math.random() < dt * 14 * (1 - k)) this.burst(_v1.set(z.pos.x + (Math.random() - 0.5) * 0.7, 0.05, z.pos.z + (Math.random() - 0.5) * 0.7), 3, 0x4a3826, 3.2, 1.4);
        z.c.mixer.update(dt);
        if (z.rise <= 0) { z.c.root.position.y = z.pos.y; if (z.c.quaternius) resetZombieAnim(z.c); }
        continue;
      }
      z.targetT -= dt;
      if (z.targetT <= 0 || (z.target && !z.target.alive)) {
        z.targetT = 0.5; z.target = null; let bd = Infinity;
        for (const h of humans) { const d = (h.pos.x - z.pos.x) ** 2 + (h.pos.z - z.pos.z) ** 2; if (d < bd) { bd = d; z.target = h; } }
      }
      let mvx = 0, mvz = 0, speed = z.speed;
      if (z.flinch > 0) { z.flinch -= dt; speed *= 0.35; }
      if (z.stun > 0) { z.stun -= dt; speed *= 0.2; z.attackCd = Math.max(z.attackCd, 0.3); }
      const t = z.target;
      z.inReach = false;
      if (t) {
        const dx = t.pos.x - z.pos.x, dz = t.pos.z - z.pos.z, d = Math.hypot(dx, dz);
        const reach = 1.25 * z.def.scale;
        if (d < reach && Math.abs(t.pos.y - z.pos.y) < 1.4) {
          z.inReach = true;
          z.h = turnTo(z.h, Math.atan2(-dx, -dz), dt * 8);
          z.attackCd -= dt;
          if (z.attackCd <= 0) {
            z.attackCd = 1.1;
            this.damage(t, z.def.dmg, false, z, 'Claws');
            const vol = 0.7 / (1 + Math.hypot(camPos.x - z.pos.x, camPos.z - z.pos.z) * 0.1);
            SFX.sfxBite(vol);
          }
        } else {
          z.losT -= dt;
          if (z.losT <= 0) { z.losT = 0.3; z.los = d < 9 && this.clearWalk(z, t, d); }
          if (z.los) { mvx = dx / d; mvz = dz / d; }
          else if (this.znav.dirAt(z.pos.x, z.pos.z, _flow)) { mvx = _flow.x; mvz = _flow.z; }
          else { mvx = dx / d; mvz = dz / d; }
        }
      }
      for (const o of this.zombies) {
        if (o === z || o.dead) continue;
        const sx = z.pos.x - o.pos.x, sz = z.pos.z - o.pos.z, d2 = sx * sx + sz * sz;
        if (d2 < 0.81 && d2 > 1e-4) { const d = Math.sqrt(d2), f = (0.9 - d) / 0.9; mvx += (sx / d) * f * 1.6; mvz += (sz / d) * f * 1.6; }
      }
      const ml = Math.hypot(mvx, mvz);
      const tx = ml > 0.01 ? (mvx / Math.max(1, ml)) * speed : 0, tz = ml > 0.01 ? (mvz / Math.max(1, ml)) * speed : 0;
      z.vel.x += (tx - z.vel.x) * Math.min(1, dt * 6); z.vel.z += (tz - z.vel.z) * Math.min(1, dt * 6);
      this.moveBody(z.pos, z.vel, dt, 0.3 * z.def.scale, Math.min(2, 1.7 * z.def.scale), 0.45, z.state, true);
      // climbing over a window sill: lift the model up onto it
      let lift = 0;
      const zr = 0.3 * z.def.scale;
      for (const v of this.map.vaults || []) {
        if (z.pos.x + zr > v.minX && z.pos.x - zr < v.maxX && z.pos.z + zr > v.minZ && z.pos.z - zr < v.maxZ) { lift = v.vault; break; }
      }
      if (lift && !z.climbing) { z.climbing = true; SFX.sfxDirt(0.35 / (1 + Math.hypot(camPos.x - z.pos.x, camPos.z - z.pos.z) * 0.15)); }
      if (!lift) z.climbing = false;
      z.lift += (lift - z.lift) * Math.min(1, dt * (lift ? 12 : 7));
      const hs = Math.hypot(z.vel.x, z.vel.z);
      if (hs > 0.2) z.h = turnTo(z.h, Math.atan2(-z.vel.x, -z.vel.z), dt * 6);
      z.c.root.position.copy(z.pos); z.c.root.position.y += z.lift; z.c.root.rotation.y = z.h;
      if (z.c.quaternius) {
        // real zombie animations: punch when in reach, otherwise walk / run matched to speed
        if (z.inReach && z.stun <= 0) playAction(z.c, z.c.attackAnim, 0.15, 1.1);
        else playAction(z.c, z.c.moveAnim, 0.2, Math.min(1.7, Math.max(0.35, hs / (z.type === 'runner' ? 4.2 : 1.5))));
      } else if (z.c.current) z.c.current.timeScale = (z.type === 'runner' ? 0.85 : 0.75) * Math.max(0.25, hs / Math.max(1, z.def.speed));
      z.c.mixer.update(dt);
      const dc = Math.hypot(camPos.x - z.pos.x, camPos.z - z.pos.z);
      if (dc < 40 && !z.c.quaternius) { z.sway += dt * 2; poseZombieArms(z.c, z.type === 'runner' ? 0.45 : 0.9, Math.sin(z.sway)); }
      z.groanT -= dt;
      if (z.groanT <= 0) { z.groanT = 3 + Math.random() * 6; SFX.sfxGroan(0.9 / (1 + dc * 0.12), z.type === 'brute' ? 0.7 : z.type === 'runner' ? 1.25 : 1); }
    }
  }

  useTicket() { if (this.tickets > 0) { this.tickets--; return true; } return false; }

  playerDie() {
    const p = this.p;
    p.streak = 0; p.maxHp = PLAYER.baseHp; p.reload = null; p.swap = null; p.melee = -1;
    if (p.slots[2] === 'gdeagle') p.slots[2] = null;
    if (!p.slots[p.cur]) p.cur = 0;
    this.mouse.fire = false;
    this.reward(addStat('deaths'));
    if (this.isTdm) return;
    if (this.tickets <= 0) { this.endGame(); return; }
    this.useTicket();
  }

  // ------------------------------------------------------------ bots
  // Pick the closest hostile the bot can actually see
  botAcquire(b) {
    let best = null, bd = (this.isTdm ? 60 : 34) ** 2;
    const eye = _v1.set(b.pos.x, b.pos.y + 1.5, b.pos.z);
    const consider = (t, y) => {
      const dx = t.pos.x - b.pos.x, dz = t.pos.z - b.pos.z, d2 = dx * dx + dz * dz;
      if (d2 >= bd) return;
      if (this.isTdm && d2 > 100) {
        // bots only notice you in front of them, or if you were shooting nearby
        const ang = Math.abs(angDiff(b.h, Math.atan2(-dx, -dz)));
        const loud = t.lastShotT !== undefined && this.time - t.lastShotT < 0.8 && d2 < 900;
        if (ang > 1.75 && !loud) return;
      }
      if (this.los(eye, _v3.set(t.pos.x, t.pos.y + y, t.pos.z))) { bd = d2; best = t; }
    };
    if (this.isTdm) { for (const s of this.soldiers()) if (s.alive && s.team !== b.team) consider(s, 1.4); }
    else for (const z of this.zombies) if (!z.dead) consider(z, 1.2);
    return best;
  }

  updateBots(dt) {
    const p = this.p, camPos = this.camera.position;
    for (const b of this.bots) {
      if (!b.alive) {
        b.deathT += dt;
        if (b.deathT < 3.5) updateDeath(b.c, b.deathT); else b.c.root.visible = false;
        b.respawnT -= dt;
        if (b.respawnT <= 0 && b.deathT > 1) {
          if (this.isTdm || this.tickets > 0) this.respawnBot(b); else b.respawnT = 1;
        }
        continue;
      }
      if (b.spawnProt > 0) b.spawnProt -= dt;
      if (b.stun > 0) { b.stun -= dt; b.target = null; b.targetT = 0.15; } // flashed: can't see anyone
      b.targetT -= dt;
      const tgtDead = b.target && (b.target.kind === 'zombie' ? b.target.dead : !b.target.alive);
      if (b.targetT <= 0 || tgtDead) {
        b.targetT = 0.3;
        const prev = b.target;
        b.target = b.stun > 0 ? null : this.botAcquire(b);
        if (b.target && b.target !== prev) b.react = (this.isTdm ? 0.35 + Math.random() * 0.45 : 0.1) / (b.team === this.teamId ? DEBUG.allyAim : DEBUG.enemyAim);
      }
      let mvx = 0, mvz = 0, speed = 4.4;
      if (this.isTdm) {
        if (b.target) {
          // strafe while fighting, close in if far
          const tx = b.target.pos.x - b.pos.x, tz = b.target.pos.z - b.pos.z, td = Math.hypot(tx, tz) || 1;
          b.strafeT -= dt;
          if (b.strafeT <= 0) { b.strafeT = 0.7 + Math.random() * 1.1; b.strafe = Math.random() < 0.5 ? -1 : Math.random() < 0.3 ? 0 : 1; }
          mvx = (-tz / td) * b.strafe; mvz = (tx / td) * b.strafe; speed = 3;
          if (td > 28) { mvx += tx / td; mvz += tz / td; speed = 4.5; }
        } else {
          b.goalT -= dt;
          const wps = this.nav.waypoints;
          if (!b.goal || b.goalT <= 0 || Math.hypot(b.goal.x - b.pos.x, b.goal.z - b.pos.z) < 3) {
            const opts = wps.filter((w) => !w.spawn && w !== b.goal);
            b.goal = opts[(Math.random() * opts.length) | 0]; b.goalT = 25;
          }
          if (this.nav.dirAt(b.pos.x, b.pos.z, _flow, b.goal.field)) { mvx = _flow.x; mvz = _flow.z; }
          speed = 5.4;
        }
      } else {
        let gx, gz;
        if (p.alive) {
          const ang = p.yaw + Math.PI + (b.slot - 1) * 0.7;
          const rad = 3.5 + (b.slot % 2) * 1.5;
          gx = p.pos.x - Math.sin(ang) * rad; gz = p.pos.z - Math.cos(ang) * rad;
        } else { gx = b.pos.x; gz = b.pos.z; }
        const dx = gx - b.pos.x, dz = gz - b.pos.z, d = Math.hypot(dx, dz);
        if (d > 1.2) {
          if (d > 9 && p.alive && this.nav.dirAt(b.pos.x, b.pos.z, _flow)) { mvx = _flow.x; mvz = _flow.z; speed = 6.8; }
          else { mvx = dx / d; mvz = dz / d; if (d > 5) speed = 6; }
        }
        if (b.target) {
          const tx = b.target.pos.x - b.pos.x, tz = b.target.pos.z - b.pos.z, td = Math.hypot(tx, tz);
          if (td < 3.2) { mvx = -tx / td; mvz = -tz / td; speed = 4.8; }
        }
      }
      for (const o of this.bots) { if (o === b || !o.alive) continue; const sx = b.pos.x - o.pos.x, sz = b.pos.z - o.pos.z, d2 = sx * sx + sz * sz; if (d2 < 1.4 && d2 > 1e-4) { const dd = Math.sqrt(d2); mvx += sx / dd * 0.8; mvz += sz / dd * 0.8; } }
      if (p.alive) { const sx = b.pos.x - p.pos.x, sz = b.pos.z - p.pos.z, d2 = sx * sx + sz * sz; if (d2 < 2 && d2 > 1e-4) { const dd = Math.sqrt(d2); mvx += sx / dd; mvz += sz / dd; } }
      const ml = Math.hypot(mvx, mvz);
      const vx = ml > 0.05 ? mvx / Math.max(1, ml) * speed : 0, vz = ml > 0.05 ? mvz / Math.max(1, ml) * speed : 0;
      b.vel.x += (vx - b.vel.x) * Math.min(1, dt * 8); b.vel.z += (vz - b.vel.z) * Math.min(1, dt * 8);
      this.moveBody(b.pos, b.vel, dt, 0.32, 1.8, 0.45, b.state);
      const hs = Math.hypot(b.vel.x, b.vel.z);
      if (b.target) {
        const tx = b.target.pos.x - b.pos.x, tz = b.target.pos.z - b.pos.z;
        const want = Math.atan2(-tx, -tz);
        b.h = turnTo(b.h, want, dt * 7);
        b.fireCd -= dt; b.react -= dt;
        if (b.fireCd <= 0 && b.react <= 0 && Math.abs(angDiff(b.h, want)) < 0.3) this.botFire(b);
      } else if (hs > 0.3) b.h = turnTo(b.h, Math.atan2(-b.vel.x, -b.vel.z), dt * 6);
      b.c.root.position.copy(b.pos); b.c.root.rotation.y = b.h;
      playAction(b.c, hs > 5 ? 'run' : hs > 0.6 ? 'walk' : 'idle', 0.25, hs > 5 ? 1 : Math.max(0.6, hs / 2.2));
      b.c.mixer.update(dt);
      if (Math.hypot(camPos.x - b.pos.x, camPos.z - b.pos.z) < 35) {
        b.c.root.updateMatrixWorld(true);
        const rT = b.gun.localToWorld(_v1.set(0.01, -0.09, 0.09)).clone();
        const lT = b.gun.localToWorld(_v3.copy(b.gun.userData.leftWrist || b.gun.userData.left)).clone();
        poseOperatorArms(b.c, rT, lT);
      }
    }
  }

  botFire(b) {
    const w = WEAPONS[b.weaponId], t = b.target;
    b.fireCd = (60 / w.rpm) * (1.4 + Math.random() * 1.2);
    b.shots++;
    if (b.shots >= w.mag) { b.shots = 0; b.fireCd = w.reload + 0.5; }
    b.lastShotT = this.time; b.spawnProt = 0;
    const isZ = t.kind === 'zombie';
    const scale = isZ ? t.def.scale : 1;
    const d = Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z);
    let chance;
    if (isZ) chance = 0.36 + (d < 10 ? 0.22 : 0) - (t.type === 'runner' ? 0.15 : 0);
    else {
      const tv = t.vel ? Math.hypot(t.vel.x, t.vel.z) : 0;
      chance = 0.24 + (d < 12 ? 0.22 : d < 25 ? 0.1 : 0) - (tv > 4 ? 0.08 : 0) - ((t.crouch || 0) > 0.5 ? 0.06 : 0);
      if (w.cls === 'Sniper') chance += 0.25;
      if (w.cls === 'Shotgun' && d > 15) chance -= 0.15;
    }
    chance *= b.team === this.teamId ? DEBUG.allyAim : DEBUG.enemyAim;
    const hit = Math.random() < Math.min(0.97, chance);
    const head = hit && Math.random() < (isZ ? 0.18 : 0.13);
    b.gun.updateMatrixWorld(true);
    const muzzle = b.gun.localToWorld(b.gun.userData.muzzle.clone());
    const aimY = t.isPlayer ? t.pos.y + (head ? 1.6 : 1.15) : t.pos.y + (head ? 1.6 : 1.1) * scale;
    const target = V().set(t.pos.x + (hit ? 0 : (Math.random() - 0.5) * 1.6), aimY + (hit ? 0 : Math.random() * 0.8), t.pos.z + (hit ? 0 : (Math.random() - 0.5) * 1.6));
    if (!hit) { _dir.subVectors(target, muzzle).normalize(); const r = this.rayWalls(muzzle, _dir, 120); target.copy(muzzle).addScaledVector(_dir, r.t); }
    this.tracer(muzzle, target);
    const dc = this.camera.position.distanceTo(b.pos);
    SFX.sfxShot(w.sound, 0.45 / (1 + dc * 0.07));
    if (!hit) return;
    const pellets = w.pellets || 1;
    const fall = pellets > 1 ? (d < 8 ? 0.85 : d < 16 ? 0.45 : 0.18) : 1;
    const dmg = w.dmg * pellets * fall * (head ? w.head : 1) * (isZ ? 0.85 : 1);
    if (!t.isPlayer) this.blood(target, _dir.subVectors(target, muzzle).normalize(), head, t.def ? t.def.scale : 1);
    this.damage(t, dmg, head, b, b.weaponId, target);
  }

  // ------------------------------------------------------------ zombies: waves
  startIntermission(n) {
    this.wave.n = n; this.wave.state = 'intermission'; this.wave.timer = n === 1 ? 7 : 9;
    if (n > 1) {
      this.hud.notify(`WAVE ${n - 1} CLEARED`, 'Ammo refilled · squad reinforced', '#4dff88');
      SFX.sfxWave(false);
      if (this.pendingLoadout && this.p.alive) this.applyLoadoutNow();
      this.restock();
      for (const b of this.bots) if (!b.alive && this.tickets > 0) { b.respawnT = 0; b.deathT = 2; }
      this.p.score += 250 * (n - 1);
      this.grantXP(XP.waveClear * (n - 1), `Wave ${n - 1} cleared`);
    }
  }

  updateWaves(dt) {
    const w = this.wave;
    if (w.state === 'intermission') {
      w.timer -= dt;
      if (this.p.alive) this.hud.center(`WAVE ${w.n}`, `Incoming in ${Math.ceil(w.timer)}`);
      if (w.timer <= 0) {
        w.state = 'active'; w.toSpawn = 8 + w.n * 5; w.spawned = 0; w.spawnCd = 0;
        if (this.p.alive) this.hud.center('');
        SFX.sfxWave(true);
        this.reward(setStatMax('bestWave', w.n));
        this.session.wave = w.n;
      }
    } else {
      w.spawnCd -= dt;
      const alive = this.zombies.reduce((n, z) => n + (z.dead ? 0 : 1), 0);
      const maxAlive = Math.min(30, 14 + w.n * 2);
      if (w.spawned < w.toSpawn && alive < maxAlive && w.spawnCd <= 0) { this.spawnZombie(); w.spawnCd = Math.max(0.25, 1.0 - w.n * 0.06); }
      if (w.spawned >= w.toSpawn && alive === 0) { this.startIntermission(w.n + 1); saveProfile(); }
    }
  }

  zombiesLeft() {
    const w = this.wave;
    if (w.state !== 'active') return 8 + w.n * 5;
    return w.toSpawn - w.spawned + this.zombies.reduce((n, z) => n + (z.dead ? 0 : 1), 0);
  }

  // ------------------------------------------------------------ TDM
  checkTdmEnd() {
    const lim = this.modeDef.scoreLimit;
    if (this.teamScore.IDF >= lim || this.teamScore.PLO >= lim || this.clock <= 0) this.endGame();
  }

  // ------------------------------------------------------------ main update
  update(dt) {
    dt = Math.min(dt, 0.05);
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fpsShown = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    this.hud.fps(this.fpsShown, this.settings.showFps);
    if (this.ended || (this.paused && !this.isTdm)) { this.look.dx = this.look.dy = 0; return; }
    this.time += dt;
    if (this.isTdm) { this.clock -= dt; if (this.clock <= 0) { this.clock = 0; this.checkTdmEnd(); } }
    else if (this.isRange) this.updateTargets(dt);
    else {
      this.navT -= dt;
      if (this.navT <= 0) {
        this.navT = 0.3;
        const tgt = this.p.alive ? this.p.pos : (this.bots.find((b) => b.alive) || this.p).pos;
        this.nav.compute(tgt.x, tgt.z);
        if (this.znav !== this.nav) this.znav.compute(tgt.x, tgt.z);
      }
    }
    if (this.uav > 0) this.uav -= dt;
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) document.getElementById('hint').classList.remove('on'); }
    if (this.paused) { this.look.dx = this.look.dy = 0; this.keys.clear(); this.mouse.fire = false; }
    this.updatePlayer(dt);
    if (!DEBUG.freezeAI) {
      this.updateBots(dt);
      if (!this.isTdm && !this.isRange) { this.updateZombies(dt); this.updateWaves(dt); this.updateMounds(dt); }
    }
    if (this.shop) this.shop.update(dt);
    this.updateGrenades(dt);
    this.updateEffects(dt);
    this.updateHud(dt);
  }

  updatePlayer(dt) {
    const p = this.p, cam = this.camera;
    const id = this.curWeapon(), w = WEAPONS[id];
    const baseFov = this.settings.fov;
    const sens = 0.0021 * this.settings.sens * (cam.fov / baseFov);
    this.look.vdx = this.look.dx; this.look.vdy = this.look.dy;
    if (p.alive) { p.yaw -= this.look.dx * sens; p.pitch -= this.look.dy * sens; }
    this.look.dx = this.look.dy = 0;
    if (p.recoilBack > 0) { const r = Math.min(p.recoilBack, dt * 0.25); p.pitch -= r; p.recoilBack -= r; }
    p.pitch = Math.max(-1.52, Math.min(1.52, p.pitch));
    p.bloom = Math.max(0, p.bloom - dt * 0.12);
    p.kick = Math.max(0, p.kick - dt * 9);
    if (p.spawnProt > 0) p.spawnProt -= dt;

    if (!p.alive) {
      p.deathT += dt;
      const k = Math.min(1, p.deathT / 0.6);
      cam.position.set(p.pos.x, p.pos.y + PLAYER.eye - k * 1.3, p.pos.z);
      cam.rotation.set(p.pitch - k * 0.4, p.yaw, k * 0.5);
      const left = Math.max(0, 4 - p.deathT);
      const kb = p.killedBy;
      const title = this.isTdm && kb && kb.name ? `KILLED BY ${kb.name.toUpperCase()}` : 'YOU WERE TAKEN DOWN';
      this.hud.center(title, left > 0 ? `Respawning in ${Math.ceil(left)} · press L to change loadout` : '');
      this.vm.holder.visible = false;
      if (p.deathT >= 4) this.respawnPlayer(false);
      return;
    }

    const k = this.keys;
    const crouching = k.has('ControlLeft') || k.has('KeyC');
    p.crouch += ((crouching ? 1 : 0) - p.crouch) * Math.min(1, dt * 10);
    let fx = 0, fz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) fz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
    const fl = Math.hypot(fx, fz); if (fl > 0) { fx /= fl; fz /= fl; }
    const sprint = (k.has('ShiftLeft') || k.has('ShiftRight')) && fz < 0 && !this.mouse.ads && !crouching && !this.mouse.fire && p.melee < 0;
    let speed = sprint ? PLAYER.sprint : crouching ? PLAYER.crouch : PLAYER.walk;
    speed *= w.speedMul * (1 - p.adsT * 0.4);
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    const wx = (fx * cy + fz * sy) * speed, wz = (-fx * sy + fz * cy) * speed;
    const acc = p.onGround ? 14 : 3;
    p.vel.x += (wx - p.vel.x) * Math.min(1, dt * acc);
    p.vel.z += (wz - p.vel.z) * Math.min(1, dt * acc);
    if (k.has('Space') && p.onGround) { p.vel.y = PLAYER.jump; p.onGround = false; }
    const h = PLAYER.height - p.crouch * 0.6;
    this.moveBody(p.pos, p.vel, dt, PLAYER.radius, h, 0.5, p);
    if (this.time - p.lastHurt > PLAYER.regenDelay && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + PLAYER.regenRate * dt);

    p.fireCd -= dt;
    if (p.throwCd > 0) p.throwCd = Math.max(0, p.throwCd - dt);
    if (p.throwT !== undefined && p.throwT >= 0) { p.throwT += dt / 0.45; if (p.throwT >= 1) p.throwT = -1; }
    if (p.swap) {
      p.swap.t += dt;
      if (!p.swap.changed && p.swap.t >= p.swap.dur / 2) {
        p.last = p.cur; p.cur = p.swap.to; p.swap.changed = true;
        const nid = this.curWeapon();
        this.vm.setWeapon(nid, getWeaponSkin(nid), this.sleeveColor);
      }
      if (p.swap.t >= p.swap.dur) p.swap = null;
    }
    if (p.reload) {
      p.reload.t += dt;
      if (p.reload.t >= p.reload.dur) {
        const a = p.ammo[id], take = Math.min(w.mag - a.mag, a.reserve);
        a.mag += take; a.reserve -= take; p.reload = null;
        if (this.isRange) a.reserve = w.reserve; // unlimited spare ammo on the range
      }
    }
    if (p.melee >= 0) {
      const mw = WEAPONS[p.meleeId] || WEAPONS.knife;
      p.melee += dt / (mw.swing || 0.5);
      if (!p.meleeHit && p.melee > (mw.hitAt || 0.35)) { p.meleeHit = true; this.meleeHit(); }
      if (p.melee >= 1) p.melee = -1;
    }
    const wantAds = this.mouse.ads && !sprint && !p.reload && !p.swap && p.melee < 0;
    p.adsT += ((wantAds ? 1 : 0) - p.adsT) * Math.min(1, dt * (w.scope ? 9 : 14));
    if (this.mouse.fire && !sprint) this.playerFire();
    const curId = this.curWeapon(), cw = WEAPONS[curId];
    if (p.ammo[curId] && p.ammo[curId].mag === 0 && p.ammo[curId].reserve > 0 && !p.reload && p.fireCd <= 0 && !this.mouse.fire) this.startReload();

    const eye = PLAYER.eye - p.crouch * (PLAYER.eye - PLAYER.crouchEye);
    const hs = Math.hypot(p.vel.x, p.vel.z);
    if (p.onGround && hs > 0.5) p.bob += dt * hs * 1.6;
    cam.position.set(p.pos.x, p.pos.y + eye + (p.onGround ? Math.abs(Math.sin(p.bob)) * 0.03 * (1 - p.adsT) : 0), p.pos.z);
    cam.rotation.set(p.pitch, p.yaw, 0);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      const s = this.shake * this.shake * 0.05;
      cam.rotation.x += (Math.random() - 0.5) * s; cam.rotation.y += (Math.random() - 0.5) * s;
    }
    const targetFov = baseFov + (cw.adsFov - baseFov) * p.adsT + (sprint ? 6 : 0);
    if (Math.abs(cam.fov - targetFov) > 0.01) { cam.fov = targetFov; cam.updateProjectionMatrix(); }
    const scoped = !!cw.scope && p.adsT > 0.88;
    this.hud.scope(scoped);
    this.vm.update(dt, {
      ads: p.adsT, bob: p.bob, moving: hs > 0.5 && p.onGround, sprint, kick: p.kick,
      reload: p.reload ? p.reload.t / p.reload.dur : -1,
      swap: Math.max(p.swap ? 1 - Math.abs(p.swap.t / p.swap.dur * 2 - 1) : 0, p.throwT >= 0 ? Math.sin(p.throwT * Math.PI) * 0.8 : 0),
      melee: p.melee, lookDX: this.look.vdx, lookDY: this.look.vdy, scoped,
    });
    this.mLight.position.copy(cam.position);
  }

  // Melee: every hostile inside the weapon's reach and arc, closest first, up to its cleave count
  meleeHit() {
    const p = this.p, cam = this.camera, w = WEAPONS[p.meleeId] || WEAPONS.knife;
    const fwd = _v3.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const fl = Math.hypot(fwd.x, fwd.z) || 1;
    const arc = w.style === 'thrust' ? 0.82 : w.style === 'swing' ? 0.3 : 0.45;
    const hits = [];
    for (const t of this.shootables()) {
      if (t.rise > 0.4) continue; // still mostly underground
      const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      const reach = (w.range || 2) + (t.def && t.def.scale > 1.1 ? 0.3 : 0);
      if (d < reach && (dx * fwd.x + dz * fwd.z) / ((d || 1) * fl) > arc && Math.abs(t.pos.y - p.pos.y) < 1.6) hits.push({ t, d });
    }
    hits.sort((a, b) => a.d - b.d);
    let any = false, kills = 0;
    for (const { t } of hits.slice(0, w.cleave || 1)) {
      const pt = V().set(t.pos.x, (t.pos.y || 0) + 1.3 * (t.def ? t.def.scale : 1), t.pos.z);
      this.blood(pt, fwd, w.heavy, t.def ? t.def.scale : 1);
      if (t.kind === 'zombie' && w.heavy) { t.flinch = 0.5; t.vel.x += fwd.x * 3; t.vel.z += fwd.z * 3; }
      if (this.damage(t, w.dmg, false, p, w.id, pt)) kills++;
      any = true;
    }
    if (any) {
      this.hud.hitmarker(kills ? 'kill' : 'hit');
      if (w.id === 'guitar') SFX.sfxStrum();
      if (w.heavy) SFX.sfxThud(); else SFX.sfxHit(false);
      if (kills) SFX.sfxKill();
      if (w.heavy) this.shake = Math.max(this.shake, 0.12);
    }
  }

  updateHud(dt) {
    const p = this.p, id = this.curWeapon(), a = p.ammo[id] || { mag: 0, reserve: 0 };
    this.hud.health(p.hp, p.maxHp);
    this.hud.ammo(id, a.mag, a.reserve, !!p.reload);
    if (p.nades) this.hud.nades(p.nades.frag, p.nades.flash, this.isRange || DEBUG.ammo);
    if (this.isRange) this.hud.range(this.range, this.targets);
    else if (this.isTdm) this.hud.tdm(this.teamScore[this.teamId], this.teamScore[this.enemyId], this.clock, this.modeDef.scoreLimit, p.score);
    else this.hud.wave(this.wave.n, this.zombiesLeft(), this.tickets, p.score);
    this.hud.streaks(p.streak, p.ready, p.used);
    const spreadPx = this.currentSpread() * (innerHeight / 2) / Math.tan((this.camera.fov * Math.PI / 180) / 2);
    this.hud.crosshair(spreadPx, p.adsT > 0.6 || !p.alive || (WEAPONS[id].scope && p.adsT > 0.3));
    this.hud.update(dt);
    // enemies on the minimap: everyone during a UAV; in TDM also anyone firing right now (like CoD)
    let foes = [];
    if (this.isTdm) foes = this.bots.filter((b) => b.alive && b.team !== this.teamId && (this.uav > 0 || this.time - b.lastShotT < 1.2)).map((b) => ({ x: b.pos.x, z: b.pos.z }));
    else if (this.uav > 0) foes = this.zombies.filter((z) => !z.dead).map((z) => ({ x: z.pos.x, z: z.pos.z, big: z.type === 'brute' }));
    this.hud.minimap({
      x: p.pos.x, z: p.pos.z, yaw: p.yaw, bounds: this.map.bounds, colliders: this.map.colliders, uav: this.uav, teamCss: this.team.css,
      foes, squad: this.bots.filter((b) => b.team === this.teamId && (b.alive || b.deathT < 3)).map((b) => ({ x: b.pos.x, z: b.pos.z, h: b.h, dead: !b.alive })),
      marks: this.shop ? this.shop.marks() : null,
    });
    if (this.showBoard) {
      const row = (s) => ({ name: s.isPlayer ? s.name + ' (you)' : s.name, team: s.team, kills: s.kills, deaths: s.deaths, score: s.score, me: !!s.isPlayer, dead: !s.alive });
      const mine = this.soldiers().filter((s) => s.team === this.teamId).map(row).sort((x, y) => y.score - x.score);
      const theirs = this.soldiers().filter((s) => s.team !== this.teamId).map(row).sort((x, y) => y.score - x.score);
      this.hud.scoreboard(true, { mode: this.mode, wave: this.wave.n, mine, theirs, myTeam: this.teamId, enemyTeam: this.enemyId, score: this.teamScore });
    } else this.hud.scoreboard(false);
  }

  render() {
    const r = this.renderer;
    r.autoClear = true;
    r.render(this.scene, this.camera);
    if (this.p.alive) {
      r.autoClear = false;
      r.clearDepth();
      r.render(this.vm.scene, this.vm.camera);
      r.autoClear = true;
    }
  }

  resize(w, h) {
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.vm.resize(w / h);
  }

  endGame() {
    if (this.ended) return;
    this.ended = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.profile.stats.games = (this.profile.stats.games || 0) + 1;
    let result = null, tb = 0, tbPlace = -1, tbSize = 0;
    if (this.isTdm) {
      const me = this.teamScore[this.teamId], them = this.teamScore[this.enemyId];
      result = me > them ? 'win' : me < them ? 'loss' : 'draw';
      if (result === 'win') this.reward(addStat('pvpWins'));
      this.grantXP(XP[result], result === 'win' ? 'Victory' : result === 'loss' ? 'Match complete' : 'Draw');
      // T-Bucks: your place on your own team by score (only the winning team gets paid)
      const team = this.soldiers().filter((s) => s.team === this.teamId).sort((a, b) => b.score - a.score || b.kills - a.kills || a.deaths - b.deaths);
      tbPlace = team.indexOf(this.p); tbSize = team.length;
      tb = tbucksFor(result, tbPlace);
      if (tb) addTbucks(tb);
    }
    saveProfile(true);
    this.hud.center('');
    this.cb.onEnd && this.cb.onEnd({
      mode: this.mode, result, teamScore: { ...this.teamScore }, myTeam: this.teamId, enemyTeam: this.enemyId,
      wave: this.wave.n, kills: this.p.kills, deaths: this.p.deaths, headshots: this.session.headshots, score: this.p.score,
      bestStreak: this.session.bestStreak, challenges: this.session.challenges,
      xp: this.session.xp, levelUps: this.session.levelUps,
      map: MAPS[this.mapId].name, team: this.teamId,
      tbucks: tb, place: tbPlace, teamSize: tbSize, points: this.p.points,
    });
  }

  quit() {
    this.ended = true;
    if (document.pointerLockElement) document.exitPointerLock();
    saveProfile(true);
  }

  dispose() {
    const cv = this.renderer.domElement, h = this.h;
    if (this.shop) this.shop.dispose();
    this.hud.usePrompt('');
    removeEventListener('keydown', h.kd); removeEventListener('keyup', h.ku);
    cv.removeEventListener('mousedown', h.md); removeEventListener('mouseup', h.mu);
    removeEventListener('mousemove', h.mm); cv.removeEventListener('wheel', h.wh);
    removeEventListener('contextmenu', h.cm);
    document.removeEventListener('pointerlockchange', h.plc);
    document.removeEventListener('pointerlockerror', h.ple);
    removeEventListener('blur', h.blur);
    this.map.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
    if (this.map.sun.shadow.map) this.map.sun.shadow.map.dispose();
    for (const z of this.zombies) z.c.mixer.stopAllAction();
    document.getElementById('flashOv').style.opacity = 0;
    for (const b of this.bots) if (b.tag) { b.tag.material.map.dispose(); b.tag.material.dispose(); }
    this.hud.show(false);
    this.hud.scope(false);
    this.hud.center('');
    document.getElementById('pause').classList.remove('on');
    document.getElementById('hint').classList.remove('on');
  }
}

function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function turnTo(a, b, k) { return a + angDiff(a, b) * Math.min(1, k); }

// Paper silhouette like a real range target: cream body, red rings, black centre
function targetPaperTexture() {
  return canvasTex(264, 392, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#efe4cf';
    g.beginPath(); g.arc(132, 48, 34, 0, Math.PI * 2); g.fill();     // head
    g.fillRect(114, 72, 36, 30);                                     // neck
    g.beginPath();                                                   // shoulders + body
    g.moveTo(12, 392); g.lineTo(12, 140); g.quadraticCurveTo(14, 100, 60, 96); g.lineTo(204, 96);
    g.quadraticCurveTo(250, 100, 252, 140); g.lineTo(252, 392); g.closePath(); g.fill();
    // paper grain
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(120,95,60,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.globalCompositeOperation = 'source-atop';
    const cx = 132, cy = 216;
    g.strokeStyle = '#c0282a'; g.lineWidth = 11;
    for (const r of [64, 40]) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#c0282a'; g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-over';
  });
}

function rangeSignTexture(text) {
  const t = canvasTex(256, 100, (g, w, h) => {
    g.fillStyle = '#20262d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffd34d'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#ffd34d'; g.font = '600 64px Teko, Rajdhani, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
