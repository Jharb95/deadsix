// Zombies economy: points, chalk wall-buys and the Mystery Box.
//  * Points: +10 per hit, +60 kill, +100 headshot kill, +130 melee kill. You start with 500.
//  * Wall-buys: walk up to the chalk drawing and press E. Owning the gun already = ammo for half price.
//  * Mystery Box: 950 points, shuffles through guns to a random one. Sometimes a teddy bear
//    shows up instead: you get refunded and the box moves somewhere else on the map.
import * as THREE from 'three';
import { WEAPONS, PRIMARIES, SECONDARIES, WALL_BUYS, ZOMBIE_ECON } from './config.js';
import { buildGunModel } from './weapons.js';
import { buildPropModel } from './props.js';
import { getWeaponSkin } from './save.js';
import * as SFX from './audio.js';

const BOX_POOL = PRIMARIES.concat(SECONDARIES);
const USE_DIST = 1.9;

export class ZombieShop {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.buys = [];
    this.gunCache = {};
    const spots = this.pickSpots();
    const list = WALL_BUYS[game.mapId] || WALL_BUYS.default;
    // the box gets the spots farthest apart; the wall-buys share the rest
    this.boxSpots = this.spread(spots, 3, 14);
    const left = spots.filter((s) => !this.boxSpots.includes(s) && this.boxSpots.every((b) => Math.hypot(b.x - s.x, b.z - s.z) > 4));
    const wallSpots = this.spread(left, list.length, 9);
    wallSpots.forEach((s, i) => this.addWallBuy(s, list[i][0], list[i][1]));
    this.box = null;
    if (this.boxSpots.length) this.buildBox();
    this.prompt = null;
  }

  // bare outside walls with open ground in front of them
  pickSpots() {
    const g = this.g, nav = g.nav;
    return (g.map.wallSpots || []).filter((s) => {
      for (const d of [0.7, 1.4]) {
        const x = s.x + s.nx * d, z = s.z + s.nz * d;
        const tx = -s.nz, tz = s.nx; // along the wall
        if (!nav.isOpen(x, z) || !nav.isOpen(x + tx * 0.7, z + tz * 0.7) || !nav.isOpen(x - tx * 0.7, z - tz * 0.7)) return false;
      }
      return Math.abs(s.x) < g.map.def.half - 2 && Math.abs(s.z) < g.map.def.half - 2;
    });
  }

  // greedy pick of n spots that are at least minD apart, spread around the map
  spread(spots, n, minD) {
    const out = [];
    const pool = spots.slice().sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
    for (let d = minD; d >= 3 && out.length < n; d -= 2) {
      for (let i = 0; i < pool.length && out.length < n; i++) {
        // walk round the map in steps so picks don't bunch up on one side
        const s = pool[(i * 7 + out.length * 3) % pool.length];
        if (out.includes(s)) continue;
        if (out.every((o) => Math.hypot(o.x - s.x, o.z - s.z) >= d)) out.push(s);
      }
    }
    return out;
  }

  // --------------------------------------------------------------- wall-buys
  addWallBuy(s, id, cost) {
    const w = WEAPONS[id];
    const holder = new THREE.Group();
    holder.position.set(s.x + s.nx * 0.012, 0, s.z + s.nz * 0.012);
    holder.rotation.y = Math.atan2(s.nx, s.nz);
    // chalk outline + name + price
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.06), new THREE.MeshBasicMaterial({ map: chalkTexture(w.name, cost), transparent: true, depthWrite: false }));
    panel.position.set(0, 1.5, 0);
    holder.add(panel);
    // the gun itself, hung sideways on the wall
    const gun = buildGunModel(id, 'factory');
    const bb = new THREE.Box3().setFromObject(gun), len = bb.max.z - bb.min.z;
    const sc = Math.min(1.5, 1.15 / Math.max(0.2, len));
    gun.position.z = -(bb.min.z + bb.max.z) / 2;
    const mount = new THREE.Group();
    mount.add(gun); mount.scale.setScalar(sc);
    mount.rotation.y = -Math.PI / 2; // barrel points to the right as you face the wall
    mount.position.set(0, 1.56, 0.07);
    holder.add(mount);
    this.group.add(holder);
    this.buys.push({ kind: 'wall', id, cost, x: s.x + s.nx * 0.9, z: s.z + s.nz * 0.9, fx: s.x, fz: s.z, nx: s.nx, nz: s.nz });
  }

  // --------------------------------------------------------------- mystery box
  buildBox() {
    const root = new THREE.Group();
    // the chest is one model: cut it at the seam into a body and a lid that swings open on a back hinge
    const S = 1.5, SEAM = 0.272, HINGE_Z = -0.235;
    const lid = new THREE.Group();
    lid.position.set(0, SEAM * S, HINGE_Z * S);
    const model = buildPropModel('Chest_Special');
    if (model) {
      for (const m of model.children) {
        const [body, top] = splitAtY(m.geometry, SEAM);
        const bm = new THREE.Mesh(body, m.material); bm.scale.setScalar(S); bm.castShadow = true; root.add(bm);
        top.translate(0, -SEAM, -HINGE_Z);
        const tm = new THREE.Mesh(top, m.material); tm.scale.setScalar(S); tm.castShadow = true; lid.add(tm);
      }
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.4, 0.7), new THREE.MeshStandardMaterial({ color: 0x5a3b20, roughness: 0.8 }));
      m.position.y = 0.2; root.add(m);
      const l = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.2, 0.7), m.material); l.position.set(0, 0.1, 0.35); lid.add(l);
    }
    root.add(lid);
    // light spilling out of the open box
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.6), glowMat);
    glow.rotation.x = -Math.PI / 2; glow.position.y = SEAM * S - 0.02;
    root.add(glow);
    const rays = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.35, 1.6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    rays.position.y = SEAM * S + 0.8;
    root.add(rays);
    // glowing question marks on both long sides
    const qTex = questionTexture();
    for (const sgn of [1, -1]) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: qTex, transparent: true, depthWrite: false }));
      q.position.set(0, 0.33, sgn * 0.38); q.rotation.y = sgn > 0 ? 0 : Math.PI;
      root.add(q);
    }
    // blue beam you can see from across the map
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 46, 18, 1, true), beamMat);
    beam.position.y = 23.5;
    root.add(beam);
    const light = new THREE.PointLight(0x7fd4ff, 7, 7, 1.6);
    light.position.y = 1.1;
    root.add(light);
    const show = new THREE.Group(); // the gun that floats up out of the box
    show.position.y = 0.55;
    root.add(show);
    this.group.add(root);
    this.box = { root, beam, light, show, lid, glow, rays, open: 0, state: 'idle', t: 0, spot: 0, uses: 0, gunId: null, shown: null, nextSwap: 0, cost: ZOMBIE_ECON.boxCost, x: 0, z: 0 };
    this.placeBox(0);
  }

  placeBox(i) {
    const b = this.box, s = this.boxSpots[i];
    b.spot = i;
    b.x = s.x + s.nx * 0.75; b.z = s.z + s.nz * 0.75;
    b.root.position.set(b.x, 0, b.z);
    b.root.rotation.y = Math.atan2(s.nx, s.nz);
    b.nx = s.nx; b.nz = s.nz;
    // something solid so you can't walk through it
    const c = { minX: b.x - (s.nz ? 0.68 : 0.42), maxX: b.x + (s.nz ? 0.68 : 0.42), minZ: b.z - (s.nx ? 0.68 : 0.42), maxZ: b.z + (s.nx ? 0.68 : 0.42), minY: 0, maxY: 0.62 };
    if (b.collider) Object.assign(b.collider, c); else { b.collider = c; this.g.map.colliders.push(c); }
    // the nav grids were built before the box existed: mark its cells so nothing tries to walk through it
    for (const nav of new Set([this.g.nav, this.g.znav])) {
      if (b.navCells && b.navCells.get(nav)) for (const i of b.navCells.get(nav)) nav.blocked[i] = 0;
      (b.navCells = b.navCells || new Map()).set(nav, nav.blockBox(c));
    }
  }

  showGun(id) {
    const b = this.box;
    if (b.shown) b.show.remove(b.shown);
    if (id === 'teddy') b.shown = teddy();
    else {
      if (!this.gunCache[id]) {
        const gun = buildGunModel(id, 'factory');
        const bb = new THREE.Box3().setFromObject(gun);
        gun.position.z = -(bb.min.z + bb.max.z) / 2;
        const m = new THREE.Group(); m.add(gun);
        m.scale.setScalar(Math.min(1.4, 1.0 / Math.max(0.2, bb.max.z - bb.min.z)));
        m.rotation.y = -Math.PI / 2;
        this.gunCache[id] = m;
      }
      b.shown = this.gunCache[id];
    }
    b.show.add(b.shown);
  }

  rollBox() {
    const p = this.g.p;
    const have = new Set(p.slots.filter(Boolean));
    const pool = BOX_POOL.filter((id) => !have.has(id));
    return pool[(Math.random() * pool.length) | 0] || 'ak47';
  }

  useBox() {
    const b = this.box, g = this.g, p = g.p;
    if (b.state === 'idle') {
      if (!this.spend(b.cost)) return;
      b.state = 'spin'; b.t = 0; b.nextSwap = 0; b.uses++;
      // after a few uses there's a chance the bear shows up and the box leaves
      b.teddy = b.uses >= 4 && this.boxSpots.length > 1 && Math.random() < 0.17;
      b.gunId = b.teddy ? 'teddy' : this.rollBox();
      SFX.sfxBoxOpen(0.8);
    } else if (b.state === 'ready' && b.gunId !== 'teddy') {
      this.giveWeapon(b.gunId, true);
      b.state = 'close'; b.t = 0;
    }
  }

  // --------------------------------------------------------------- buying
  spend(cost) {
    const p = this.g.p;
    if (p.points < cost) { SFX.sfxDeny(); this.g.hud.usePrompt(this.promptText(this.prompt), true); return false; }
    p.points -= cost;
    this.g.hud.points(p.points, -cost);
    SFX.sfxBuy();
    return true;
  }

  giveWeapon(id, free) {
    const g = this.g, p = g.p, w = WEAPONS[id];
    const owned = p.slots[0] === id ? 0 : p.slots[1] === id ? 1 : -1;
    if (owned >= 0) {
      p.ammo[id] = { mag: w.mag, reserve: w.reserve };
      g.hud.notify('AMMO', w.name + ' restocked', '#ffd34d', 1.4);
      return;
    }
    const slot = p.cur === 1 ? 1 : 0; // replaces whatever you're holding (Golden Deagle -> primary)
    p.slots[slot] = id;
    p.ammo[id] = { mag: w.mag, reserve: w.reserve };
    p.cur = slot; p.reload = null; p.swap = null; p.fireCd = 0.35;
    g.vm.setWeapon(id, getWeaponSkin(id), g.sleeveColor);
    g.hud.notify(free ? 'MYSTERY BOX' : 'WALL-BUY', w.name, '#ffd34d', 1.6);
    if (free) SFX.sfxBuy();
  }

  buyWall(b) {
    const p = this.g.p;
    const owned = p.slots[0] === b.id || p.slots[1] === b.id;
    const cost = owned ? Math.round(b.cost * ZOMBIE_ECON.ammoMul) : b.cost;
    if (owned) { const a = p.ammo[b.id], w = WEAPONS[b.id]; if (a && a.mag >= w.mag && a.reserve >= w.reserve) return; }
    if (!this.spend(cost)) return;
    this.giveWeapon(b.id, false);
  }

  // minimap icons: chalk wall-buys and the Mystery Box
  marks() {
    const out = this.buys.map((b) => ({ x: b.fx, z: b.fz, kind: 'wall' }));
    const bx = this.box;
    if (bx && bx.state !== 'away' && bx.state !== 'leave') out.push({ x: bx.x, z: bx.z, kind: 'box' });
    return out;
  }

  // --------------------------------------------------------------- per frame
  promptText(t) {
    if (!t) return '';
    const p = this.g.p;
    if (t.kind === 'box') {
      const b = this.box;
      if (b.state === 'idle') return { text: `Press <b>E</b> for the Mystery Box`, cost: b.cost, can: p.points >= b.cost };
      if (b.state === 'ready' && b.gunId !== 'teddy') return { text: `Press <b>E</b> to take the ${WEAPONS[b.gunId].name}`, cost: 0, can: true };
      return null;
    }
    const owned = p.slots[0] === t.id || p.slots[1] === t.id;
    const cost = owned ? Math.round(t.cost * ZOMBIE_ECON.ammoMul) : t.cost;
    return { text: owned ? `Press <b>E</b> for ${WEAPONS[t.id].name} ammo` : `Press <b>E</b> to buy the ${WEAPONS[t.id].name}`, cost, can: p.points >= cost };
  }

  nearest() {
    const g = this.g, p = g.p;
    if (!p.alive) return null;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let best = null, bd = USE_DIST;
    const cands = this.buys.slice();
    if (this.box && this.box.state !== 'gone' && this.box.state !== 'away') cands.push({ kind: 'box', x: this.box.x + this.box.nx * 0.6, z: this.box.z + this.box.nz * 0.6, fx: this.box.x, fz: this.box.z });
    for (const t of cands) {
      const d = Math.hypot(t.x - p.pos.x, t.z - p.pos.z);
      if (d > bd) continue;
      const lx = t.fx - p.pos.x, lz = t.fz - p.pos.z, l = Math.hypot(lx, lz) || 1;
      if ((lx * fx + lz * fz) / l < 0.3) continue; // has to be roughly in front of you
      best = t; bd = d;
    }
    return best;
  }

  use() {
    const t = this.prompt;
    if (!t) return;
    if (t.kind === 'box') this.useBox(); else this.buyWall(t);
  }

  update(dt) {
    const g = this.g;
    this.prompt = this.nearest();
    const pt = this.promptText(this.prompt);
    g.hud.usePrompt(pt || '');
    const b = this.box;
    if (!b) return;
    b.t += dt;
    b.beam.material.opacity = 0.13 + Math.sin(g.time * 2.2) * 0.04;
    const dist = Math.hypot(g.camera.position.x - b.x, g.camera.position.z - b.z);
    const vol = 1 / (1 + dist * 0.12);
    if (b.state === 'spin') {
      // shuffle through guns, slowing down, rising out of the box
      const T = 4.2, k = Math.min(1, b.t / T);
      b.show.position.y = 0.55 + k * 0.95;
      b.show.rotation.y = 0;
      if (b.t >= b.nextSwap && b.t < T) {
        this.showGun(BOX_POOL[(Math.random() * BOX_POOL.length) | 0]);
        SFX.sfxBoxTick(vol);
        b.nextSwap = b.t + 0.07 + k * k * 0.32;
      }
      if (b.t >= T) {
        this.showGun(b.gunId);
        b.state = 'ready'; b.t = 0;
        if (b.gunId === 'teddy') {
          SFX.say('Bye bye');
          g.p.points += b.cost; g.hud.points(g.p.points, b.cost);
          g.hud.notify('BYE BYE', 'The Mystery Box is moving · points refunded', '#7fd4ff', 2.6);
        } else SFX.sfxBoxLand(vol);
      }
    } else if (b.state === 'ready') {
      b.show.position.y = 1.5 + Math.sin(b.t * 3) * 0.04;
      if (b.gunId === 'teddy') {
        if (b.t > 2.2) { b.state = 'leave'; b.t = 0; }
      } else {
        // you have a few seconds to grab it, then it sinks back in
        const left = 9 - b.t;
        b.show.position.y -= Math.max(0, 1.8 - left) * 0.5;
        if (left <= 0) { b.state = 'close'; b.t = 0; }
      }
    } else if (b.state === 'close') {
      b.show.position.y = Math.max(0.55, b.show.position.y - dt * 2.5);
      if (b.show.position.y <= 0.56) { if (b.shown) b.show.remove(b.shown); b.shown = null; b.state = 'idle'; b.t = 0; }
    } else if (b.state === 'leave') {
      // box floats up and vanishes
      b.root.position.y = b.t * b.t * 3;
      b.root.scale.setScalar(Math.max(0.01, 1 - b.t / 1.6));
      if (b.t > 1.6) { b.state = 'away'; b.t = 0; b.root.visible = false; if (b.shown) b.show.remove(b.shown); b.shown = null; b.collider.maxY = -1; }
    } else if (b.state === 'away') {
      if (b.t > 6) {
        let i = b.spot; while (i === b.spot) i = (Math.random() * this.boxSpots.length) | 0;
        this.placeBox(i);
        b.root.visible = true; b.root.position.y = 0; b.root.scale.setScalar(1);
        b.state = 'idle'; b.t = 0; b.uses = 0;
        g.hud.notify('MYSTERY BOX', 'The box has moved · follow the blue light', '#7fd4ff', 2.6);
        SFX.sfxBoxLand(0.6);
      }
    }
    b.light.intensity = b.state === 'spin' ? 10 + Math.sin(g.time * 20) * 3 : 7;
    // lid: pops open when you buy, stays open while the gun is up, eases shut afterwards
    const want = b.state === 'spin' || b.state === 'ready' || b.state === 'leave' ? 1 : 0;
    b.open += (want - b.open) * Math.min(1, dt * (want ? 9 : 4));
    const wob = b.state === 'spin' ? Math.sin(g.time * 26) * 0.04 * (1 - Math.min(1, b.t / 4.2)) : 0;
    b.lid.rotation.x = -b.open * 1.95 + wob;
    b.glow.material.opacity = b.open * 0.9;
    b.rays.material.opacity = b.open * (0.16 + Math.sin(g.time * 7) * 0.05);
    b.rays.rotation.y += dt * 0.8;
    // shake a little as it opens
    b.root.children[0] && (b.root.position.y = b.state === 'spin' && b.t < 0.35 ? Math.sin(b.t * 60) * 0.02 : b.state === 'leave' ? b.root.position.y : 0);
  }

  dispose() {
    this.group.traverse((o) => { if (o.material && o.material.map) o.material.map.dispose(); });
    this.g.scene.remove(this.group);
  }
}

// ------------------------------------------------------------------ textures
function chalkTexture(name, cost) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320;
  const g = c.getContext('2d');
  // smudged dark board
  g.fillStyle = 'rgba(20,20,22,0.55)';
  g.beginPath(); g.roundRect(14, 14, 484, 292, 18); g.fill();
  // wobbly chalk rectangle
  g.strokeStyle = 'rgba(245,245,235,0.9)'; g.lineWidth = 5; g.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath();
    const pts = [[30, 34], [482, 30], [486, 214], [26, 218]];
    pts.forEach(([x, y], i) => { const j = () => (Math.random() - 0.5) * 6; if (!i) g.moveTo(x + j(), y + j()); else g.lineTo(x + j(), y + j()); });
    g.closePath(); g.stroke();
  }
  g.fillStyle = 'rgba(245,245,235,0.95)';
  g.textAlign = 'center';
  g.font = 'bold 44px Impact, "Arial Black", sans-serif';
  g.fillText(name.toUpperCase(), 256, 266);
  g.font = 'bold 34px Impact, "Arial Black", sans-serif';
  g.fillStyle = '#ffd34d';
  g.fillText(cost.toLocaleString() + ' pts', 256, 306);
  // chalk dust
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; g.fillRect(Math.random() * 512, Math.random() * 320, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function questionTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 62); grd.addColorStop(0, 'rgba(120,220,255,0.9)'); grd.addColorStop(1, 'rgba(120,220,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffffff'; g.font = 'bold 96px Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('?', 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// split a mesh into the part below a height and the part above it (by triangle centre)
function splitAtY(geo, y) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position, n = pos.count / 3;
  const lo = [], hi = [];
  for (let t = 0; t < n; t++) ((pos.getY(t * 3) + pos.getY(t * 3 + 1) + pos.getY(t * 3 + 2)) / 3 > y ? hi : lo).push(t);
  const pick = (tris) => {
    const out = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const arr = new Float32Array(tris.length * 3 * a.itemSize);
      tris.forEach((t, k) => { for (let v = 0; v < 3; v++) for (let c = 0; c < a.itemSize; c++) arr[(k * 3 + v) * a.itemSize + c] = a.getComponent(t * 3 + v, c); });
      out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
    }
    return out;
  };
  return [pick(lo), pick(hi)];
}

function teddy() {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 1 });
  const light = new THREE.MeshStandardMaterial({ color: 0xc89a6a, roughness: 1 });
  const add = (geo, mat, x, y, z, s = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.setScalar(s); g.add(m); return m; };
  const sph = new THREE.SphereGeometry(1, 14, 10);
  add(sph, fur, 0, 0, 0, 0.2);            // body
  add(sph, light, 0, -0.01, 0.12, 0.11);  // tummy
  add(sph, fur, 0, 0.25, 0, 0.14);        // head
  add(sph, light, 0, 0.22, 0.12, 0.06);   // snout
  add(sph, fur, -0.11, 0.36, 0, 0.055); add(sph, fur, 0.11, 0.36, 0, 0.055); // ears
  add(sph, fur, -0.2, 0.03, 0.04, 0.07); add(sph, fur, 0.2, 0.03, 0.04, 0.07); // arms
  add(sph, fur, -0.1, -0.2, 0.06, 0.08); add(sph, fur, 0.1, -0.2, 0.06, 0.08); // legs
  const eye = new THREE.MeshBasicMaterial({ color: 0x111111 });
  add(sph, eye, -0.05, 0.29, 0.12, 0.018); add(sph, eye, 0.05, 0.29, 0.12, 0.018);
  g.position.y = 0.05;
  return g;
}
