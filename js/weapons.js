// Low-poly gun models (built from primitives so every skin fits every gun) + first-person viewmodel
import * as THREE from 'three';
import { WEAPONS } from './config.js';
import { weaponSkinMaterial, flashTexture, TEX } from './textures.js';
import { buildRealGun, hasGunModel, buildApocGun, buildMeleeModel } from './guns.js';

const MAT = {
  metal: new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: 0.65, roughness: 0.42 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x0f1011, metalness: 0.3, roughness: 0.7 }),
  red: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
  lens: new THREE.MeshStandardMaterial({ color: 0x1a3d5a, metalness: 0.9, roughness: 0.1, emissive: 0x0a2233 }),
  black: new THREE.MeshBasicMaterial({ color: 0x050505 }),
  blade: new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 1, roughness: 0.25 }),
};

const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (r, l, seg = 12) => { const g = new THREE.CylinderGeometry(r, r, l, seg); g.rotateX(Math.PI / 2); return g; };

// [geometry, material key ('S' = skin, else MAT key), x, y, z, rotX]
const RECIPES = {
  bullpup: {
    parts: [[B(0.07, 0.12, 0.52), 'S', 0, 0, 0.06], [B(0.03, 0.015, 0.36), 'metal', 0, 0.068, -0.02], [B(0.04, 0.045, 0.08), 'metal', 0, 0.095, -0.02],
      [B(0.03, 0.025, 0.004), 'red', 0, 0.1, -0.061], [C(0.012, 0.22), 'metal', 0, 0.02, -0.31], [C(0.017, 0.05), 'metal', 0, 0.02, -0.43],
      [B(0.035, 0.1, 0.045), 'S', 0, -0.09, -0.06, 0.25], [B(0.012, 0.012, 0.08), 'metal', 0, -0.06, -0.08], [B(0.035, 0.16, 0.07), 'metal', 0, -0.12, 0.14, -0.15],
      [B(0.072, 0.13, 0.02), 'dark', 0, -0.005, 0.33], [B(0.075, 0.05, 0.12), 'S', 0, -0.045, -0.16]],
    muzzle: [0, 0.02, -0.46], left: [0, -0.07, -0.17],
  },
  ak: {
    parts: [[B(0.06, 0.085, 0.34), 'metal', 0, 0, -0.02], [B(0.055, 0.02, 0.28), 'metal', 0, 0.05, -0.02], [B(0.065, 0.07, 0.2), 'S', 0, 0, -0.3],
      [C(0.012, 0.2), 'S', 0, 0.045, -0.3], [C(0.011, 0.3), 'metal', 0, 0.012, -0.43], [B(0.01, 0.04, 0.015), 'metal', 0, 0.045, -0.55],
      [B(0.03, 0.02, 0.03), 'metal', 0, 0.062, -0.17], [B(0.04, 0.18, 0.075), 'metal', 0, -0.12, -0.1, 0.3], [B(0.04, 0.08, 0.07), 'metal', 0, -0.2, -0.04, 0.55],
      [B(0.035, 0.1, 0.045), 'S', 0, -0.08, 0.08, 0.3], [B(0.05, 0.09, 0.26), 'S', 0, -0.02, 0.28], [B(0.052, 0.1, 0.02), 'dark', 0, -0.025, 0.42]],
    muzzle: [0, 0.012, -0.59], left: [0, -0.03, -0.3],
  },
  uzi: {
    parts: [[B(0.06, 0.09, 0.28), 'S', 0, 0, -0.03], [B(0.05, 0.02, 0.24), 'metal', 0, 0.05, -0.03], [C(0.012, 0.08), 'metal', 0, 0, -0.21],
      [B(0.035, 0.2, 0.05), 'metal', 0, -0.12, 0, 0.1], [B(0.04, 0.11, 0.055), 'S', 0, -0.08, 0], [B(0.01, 0.025, 0.01), 'metal', 0, 0.07, -0.15],
      [B(0.01, 0.025, 0.01), 'metal', 0, 0.07, 0.08], [B(0.01, 0.01, 0.22), 'metal', 0.025, -0.01, 0.22], [B(0.01, 0.01, 0.22), 'metal', -0.025, -0.01, 0.22]],
    muzzle: [0, 0, -0.26], left: [0, -0.05, -0.12],
  },
  lmg: {
    parts: [[B(0.08, 0.11, 0.42), 'S', 0, 0, 0], [B(0.075, 0.025, 0.3), 'metal', 0, 0.065, -0.02], [B(0.02, 0.04, 0.12), 'metal', 0, 0.1, -0.08],
      [C(0.014, 0.42), 'metal', 0, 0.01, -0.42], [B(0.07, 0.07, 0.18), 'S', 0, 0, -0.3], [B(0.012, 0.012, 0.25), 'metal', 0.02, -0.045, -0.45],
      [B(0.012, 0.012, 0.25), 'metal', -0.02, -0.045, -0.45], [B(0.09, 0.12, 0.13), 'metal', 0.02, -0.11, -0.03], [B(0.035, 0.1, 0.045), 'S', 0, -0.09, 0.12, 0.25],
      [B(0.05, 0.1, 0.25), 'S', 0, -0.02, 0.33], [B(0.01, 0.03, 0.01), 'metal', 0, 0.09, -0.5]],
    muzzle: [0, 0.01, -0.64], left: [0, -0.05, -0.3],
  },
  sniper: {
    parts: [[B(0.06, 0.08, 0.75), 'S', 0, -0.02, 0.05], [B(0.04, 0.03, 0.2), 'S', 0, 0.035, 0.26], [C(0.02, 0.25), 'metal', 0, 0.035, -0.05],
      [C(0.013, 0.5), 'metal', 0, 0.035, -0.45], [C(0.022, 0.32), 'dark', 0, 0.095, -0.05], [C(0.03, 0.06), 'dark', 0, 0.095, -0.21],
      [C(0.027, 0.05), 'dark', 0, 0.095, 0.11], [B(0.02, 0.03, 0.02), 'metal', 0, 0.065, -0.12], [B(0.02, 0.03, 0.02), 'metal', 0, 0.065, 0.04],
      [C(0.028, 0.004), 'lens', 0, 0.095, -0.241], [B(0.05, 0.01, 0.01), 'metal', 0.04, 0.04, 0.05], [B(0.04, 0.09, 0.06), 'S', 0, -0.08, 0.1, 0.3],
      [B(0.035, 0.05, 0.07), 'metal', 0, -0.07, -0.06]],
    muzzle: [0, 0.035, -0.71], left: [0, -0.05, -0.25],
  },
  shotgun: {
    parts: [[B(0.06, 0.09, 0.3), 'metal', 0, 0, -0.02], [C(0.014, 0.45), 'metal', 0, 0.03, -0.38], [C(0.014, 0.36), 'metal', 0, -0.01, -0.33],
      [B(0.06, 0.06, 0.18), 'S', 0, -0.005, -0.3], [B(0.035, 0.1, 0.045), 'S', 0, -0.08, 0.11, 0.3], [B(0.05, 0.1, 0.28), 'S', 0, -0.03, 0.3],
      [B(0.008, 0.008, 0.008), 'metal', 0, 0.05, -0.6]],
    muzzle: [0, 0.03, -0.61], left: [0, -0.045, -0.3],
  },
  pistol: {
    parts: [[B(0.032, 0.04, 0.19), 'S', 0, 0.02, -0.04], [B(0.03, 0.025, 0.16), 'metal', 0, -0.01, -0.04], [C(0.008, 0.012), 'black', 0, 0.02, -0.136],
      [B(0.03, 0.1, 0.045), 'metal', 0, -0.07, 0.03, 0.2], [B(0.008, 0.02, 0.04), 'metal', 0, -0.03, -0.03],
      [B(0.006, 0.012, 0.006), 'metal', 0, 0.046, -0.12], [B(0.012, 0.012, 0.006), 'metal', 0, 0.046, 0.04]],
    muzzle: [0, 0.02, -0.15], left: [-0.01, -0.075, 0.035],
  },
  deagle: {
    parts: [[B(0.04, 0.05, 0.26), 'S', 0, 0.025, -0.06], [B(0.02, 0.012, 0.24), 'S', 0, 0.055, -0.06], [B(0.036, 0.03, 0.2), 'S', 0, -0.012, -0.05],
      [B(0.036, 0.11, 0.05), 'S', 0, -0.075, 0.035, 0.2], [C(0.009, 0.012), 'black', 0, 0.02, -0.186], [B(0.01, 0.025, 0.045), 'S', 0, -0.035, -0.03]],
    muzzle: [0, 0.02, -0.2], left: [-0.01, -0.08, 0.04],
  },
};

const gunCache = new Map();

// Returns a fresh Group (cloned from cache) facing -Z, with userData.muzzle / userData.left points
export function buildGunModel(weaponId, skinId) {
  const def = WEAPONS[weaponId];
  const skin = def.oneShot ? 'gold' : skinId || 'factory';
  if (def.slot === 'melee') return buildMeleeShowcase(weaponId);
  if (def.apoc) {
    const g = buildApocGun(def.apoc, def.apocScale || 0.5);
    if (g) { if (def.cls !== 'Pistol') addRedDot(g, def.dotRaise || 0); return g; }
  }
  if (def.gun && hasGunModel(def.gun)) {
    const g = buildRealGun(def.gun, skin, weaponSkinMaterial(skin), def.gunScale || 1);
    if (def.scope) addScope(g);
    else if (def.cls !== 'Pistol' && def.cls !== 'Streak') addRedDot(g, def.dotRaise || 0);
    return g;
  }
  return buildBlockGun(weaponId, skin);
}

// Melee weapon as a menu / third-person item: pointing -Z with the grip at the usual hand spot
function buildMeleeShowcase(id) {
  const def = WEAPONS[id];
  const g = new THREE.Group();
  const m = buildMeleeModel(def.apoc, def.apocScale || 0.5);
  if (m) { m.position.set(0, -0.07, 0.03); g.add(m); g.userData.len = m.userData.len; }
  else { const k = knifeMesh(); k.position.set(0, -0.07, 0.03); g.add(k); g.userData.len = 0.3; }
  g.userData.muzzle = new THREE.Vector3(0, -0.07, -0.3);
  g.userData.left = new THREE.Vector3(-0.02, -0.09, 0.1);
  g.userData.melee = true;
  return g;
}

function knifeMesh() {
  const k = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.035, 0.2), MAT.blade); blade.position.z = -0.12;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 4), MAT.blade); tip.rotation.x = -Math.PI / 2; tip.position.z = -0.245; tip.scale.set(0.6, 1, 1);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.035, 0.11), MAT.dark); handle.position.z = 0.03;
  k.add(blade, tip, handle);
  return k;
}

// Simple scope for sniper rifles, sitting on the model's top rail
function addScope(g) {
  const t = g.userData.top, y = t.y + 0.045;
  const parts = [[C(0.021, 0.3), 'dark', 0, y, t.z], [C(0.03, 0.07), 'dark', 0, y, t.z - 0.17], [C(0.026, 0.06), 'dark', 0, y, t.z + 0.15],
    [C(0.028, 0.004), 'lens', 0, y, t.z - 0.206], [B(0.02, 0.04, 0.025), 'metal', 0, t.y + 0.015, t.z - 0.08], [B(0.02, 0.04, 0.025), 'metal', 0, t.y + 0.015, t.z + 0.08]];
  for (const [geo, mk, x, yy, z] of parts) { const m = new THREE.Mesh(geo, MAT[mk]); m.position.set(x, yy, z); g.add(m); }
  g.userData.sightY = y;
}

// Red dot sight on the top rail (every gun except snipers and pistols).
// A short open tube with a tinted lens and a glowing dot in the middle; ADS lines the dot up with the screen centre.
const DOT = {
  tube: new THREE.MeshStandardMaterial({ color: 0x1a1c1f, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }),
  glass: new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.12, depthWrite: false }),
  dot: new THREE.MeshBasicMaterial({ color: 0xff2020 }),
};
function addRedDot(g, raise) {
  const t = g.userData.top; if (!t) return;
  const u = g.userData;
  // centre the dot above the front post and the rear sight so neither blocks it
  const r = 0.021, depth = 0.055, cz = t.z + 0.01;
  const cy = Math.max(t.y + 0.034, (u.frontTop ?? -1) + 0.022, (u.rearTop ?? -1) + 0.016) + raise;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, 24, 1, true), DOT.tube);
  tube.rotation.x = Math.PI / 2; tube.position.set(0, cy, cz);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0035, 6, 24), DOT.tube); lip.position.set(0, cy, cz - depth / 2);
  const lip2 = lip.clone(); lip2.position.z = cz + depth / 2;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r * 0.98, 24), DOT.glass); glass.position.set(0, cy, cz - depth / 2 + 0.004);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0024, 12), DOT.dot); dot.position.set(0, cy, cz - depth / 2 + 0.006);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.026, cy - r - t.y + 0.004, 0.05), DOT.tube);
  base.position.set(0, t.y + (cy - r - t.y) / 2, cz);
  for (const m of [tube, lip, lip2, glass, dot, base]) g.add(m);
  g.userData.sightY = cy;
}

function buildBlockGun(weaponId, skin) {
  const def = WEAPONS[weaponId];
  const key = weaponId + '|' + skin;
  if (!gunCache.has(key)) {
    const r = RECIPES[def.model] || RECIPES.ak;
    const g = new THREE.Group();
    const S = weaponSkinMaterial(skin);
    for (const [geo, mk, x, y, z, rx] of r.parts) {
      const m = new THREE.Mesh(geo, mk === 'S' ? S : (def.oneShot && mk === 'metal' ? S : MAT[mk]));
      m.position.set(x, y, z); if (rx) m.rotation.x = rx;
      m.castShadow = true;
      g.add(m);
    }
    g.userData.muzzle = new THREE.Vector3(...r.muzzle);
    g.userData.left = new THREE.Vector3(...r.left);
    gunCache.set(key, g);
  }
  const src = gunCache.get(key);
  const c = src.clone();
  c.userData.muzzle = src.userData.muzzle.clone();
  c.userData.left = src.userData.left.clone();
  return c;
}

function makeArm(hand, elbow, sleeve, glove) {
  const g = new THREE.Group();
  const len = hand.distanceTo(elbow);
  const fore = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, len), sleeve);
  fore.position.copy(hand).add(elbow).multiplyScalar(0.5);
  fore.lookAt(hand);
  g.add(fore);
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.082, 0.04), MAT.dark);
  cuff.position.copy(hand).lerp(elbow, 0.12); cuff.lookAt(hand); g.add(cuff);
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.1), glove);
  h.position.copy(hand); h.lookAt(elbow.clone().multiplyScalar(-1).add(hand.clone().multiplyScalar(2)));
  g.add(h);
  return g;
}

// Melee animation keyframes: [t, x, y, z, rotX, rotY, rotZ] in view space (hand position + weapon angle)
const MELEE_KEYS = {
  stab: [[0, 0.26, -0.2, -0.36, -0.2, 0.9, -0.6], [0.5, 0.06, -0.12, -0.5, -0.15, 0.1, -0.4], [1, -0.14, -0.2, -0.38, -0.2, -0.7, -0.2]],
  thrust: [[0, 0.24, -0.34, -0.14, 0.08, 0.05, 0], [0.32, 0.24, -0.27, -0.02, 0.12, 0.06, 0], [0.5, 0.1, -0.2, -0.62, -0.02, 0.03, 0], [0.75, 0.12, -0.22, -0.5, 0, 0.03, 0], [1, 0.24, -0.45, -0.14, 0.1, 0.05, 0]],
  swing: [[0, 0.3, -0.5, -0.42, 0.1, 0, -0.5], [0.32, 0.36, -0.12, -0.5, 0.15, 0, -0.75], [0.52, 0.05, -0.28, -0.56, -0.5, 0.15, 0.6], [0.75, -0.28, -0.38, -0.52, -0.9, 0.1, 1.5], [1, -0.1, -0.82, -0.42, -1.0, 0, 1.3]],
  chop: [[0, 0.24, -0.58, -0.45, 0.15, 0, -0.2], [0.35, 0.2, -0.04, -0.5, 0.35, 0, -0.25], [0.56, 0.08, -0.3, -0.62, -1.15, 0, -0.1], [0.8, 0.06, -0.5, -0.58, -1.5, 0, -0.05], [1, 0.15, -0.88, -0.45, -1.4, 0, 0]],
};
const _elbow = new THREE.Vector3();

export class ViewModel {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.environment = TEX.env || null; this.scene.environmentIntensity = 0.7;
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
    this.key = new THREE.DirectionalLight(0xffffff, 1.6);
    this.key.position.set(1, 2, 1.5);
    this.scene.add(this.key);
    this.holder = new THREE.Group();
    this.scene.add(this.holder);
    this.gunRoot = new THREE.Group();
    this.holder.add(this.gunRoot);
    this.sleeve = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.9 });
    this.glove = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
    // muzzle flash
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.scale.setScalar(0.22);
    this.flash.visible = false;
    this.flashT = 0;
    // melee weapon (knife, axe, spear, bats, guitar) — swung from a pivot at the right hand
    this.meleeRoot = new THREE.Group();
    this.meleeRoot.visible = false;
    this.scene.add(this.meleeRoot);
    this.setMelee('knife');
    this.state = { x: 0.19, y: -0.2, z: -0.58, rx: 0, ry: 0, rz: 0 };
    this.sway = { x: 0, y: 0 };
    this.weaponId = null;
  }

  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  setWeapon(weaponId, skinId, sleeveColor) {
    this.weaponId = weaponId;
    this.def = WEAPONS[weaponId];
    while (this.gunRoot.children.length) this.gunRoot.remove(this.gunRoot.children[0]);
    if (sleeveColor !== undefined) this.sleeve.color.set(sleeveColor);
    const gun = buildGunModel(weaponId, skinId);
    this.gunRoot.add(gun);
    const isPistol = this.def.cls === 'Pistol' || this.def.oneShot;
    const grip = new THREE.Vector3(0, -0.075, 0.02);
    this.gunRoot.add(makeArm(grip, new THREE.Vector3(0.09, -0.24, 0.42), this.sleeve, this.glove));
    const left = gun.userData.left;
    const lElbow = isPistol ? new THREE.Vector3(-0.14, -0.26, 0.38) : new THREE.Vector3(-0.2, -0.22, left.z + 0.36);
    this.gunRoot.add(makeArm(left, lElbow, this.sleeve, this.glove));
    gun.add(this.flash);
    this.flash.position.copy(gun.userData.muzzle).add(new THREE.Vector3(0, 0, -0.06));
    this.gun = gun;
    this.sightY = gun.userData.sightY ?? this.def.sightY ?? 0.06;
    this.compact = !!gun.userData.compact;
  }

  setMelee(id) {
    const def = WEAPONS[id] || WEAPONS.knife;
    this.meleeDef = def;
    while (this.meleeRoot.children.length) this.meleeRoot.remove(this.meleeRoot.children[0]);
    const m = buildMeleeModel(def.apoc, def.apocScale || 0.5) || knifeMesh();
    const inner = new THREE.Group();
    inner.add(m);
    // stab / thrust: point forward; swing / chop: point up out of the fist
    if (def.style === 'swing' || def.style === 'chop') inner.rotation.x = Math.PI / 2;
    this.meleeRoot.add(inner);
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.075), this.glove);
    this.meleeRoot.add(fist);
    if (!this.meleeArm) {
      // forearm from the fist back to an elbow just off the bottom-right of the screen
      this.meleeArm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1), this.sleeve);
      this.meleeArm.visible = false;
      this.scene.add(this.meleeArm);
    }
  }

  muzzleFlash() { this.flashT = 0.05; this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar(0.16 + Math.random() * 0.12); }

  // p: { ads 0..1, bob, moving, sprint, kick, reload 0..1|-1, swap 0..1, melee 0..1|-1, lookDX, lookDY, scoped }
  update(dt, p) {
    const def = this.def || {};
    const pistol = def.cls === 'Pistol' || def.oneShot;
    const hip = pistol ? { x: 0.17, y: -0.17, z: -0.5 } : this.compact ? { x: 0.16, y: -0.165, z: -0.46 } : { x: 0.19, y: -0.2, z: -0.58 };
    const ads = { x: 0, y: -(this.sightY || 0.06), z: def.adsZ ?? (pistol ? -0.55 : this.compact ? -0.4 : -0.46) };
    const a = p.ads;
    let tx = hip.x + (ads.x - hip.x) * a, ty = hip.y + (ads.y - hip.y) * a, tz = hip.z + (ads.z - hip.z) * a;
    let rx = 0, ry = 0, rz = 0;
    const bobAmt = (p.moving ? (p.sprint ? 0.028 : 0.014) : 0.003) * (1 - a * 0.85);
    tx += Math.sin(p.bob) * bobAmt; ty += Math.abs(Math.cos(p.bob)) * bobAmt * 0.8;
    if (p.sprint && a < 0.1) { rx += -0.35; ry += 0.55; tx += 0.04; ty -= 0.04; }
    tz += p.kick * 0.05; rx += p.kick * 0.12;
    if (p.reload >= 0) { const r = Math.sin(Math.min(1, p.reload) * Math.PI); rz += r * 0.6; rx += r * 0.3; ty -= r * 0.08; }
    if (p.swap > 0) { ty -= p.swap * 0.35; rx -= p.swap * 0.6; }
    if (p.melee >= 0) ty -= Math.sin(Math.min(1, p.melee) * Math.PI) * (this.meleeDef && this.meleeDef.heavy ? 0.5 : 0.3);
    this.sway.x += ((-p.lookDX * 0.0006) - this.sway.x) * Math.min(1, dt * 10);
    this.sway.y += ((p.lookDY * 0.0006) - this.sway.y) * Math.min(1, dt * 10);
    ry += this.sway.x * (1 - a * 0.7); rx += this.sway.y * (1 - a * 0.7);
    const k = Math.min(1, dt * 14), s = this.state;
    s.x += (tx - s.x) * k; s.y += (ty - s.y) * k; s.z += (tz - s.z) * k;
    s.rx += (rx - s.rx) * k; s.ry += (ry - s.ry) * k; s.rz += (rz - s.rz) * k;
    this.holder.position.set(s.x, s.y, s.z);
    this.holder.rotation.set(s.rx, s.ry, s.rz);
    this.holder.visible = !p.scoped;
    // melee swing
    if (p.melee >= 0) {
      this.meleeRoot.visible = true;
      const keys = MELEE_KEYS[(this.meleeDef && this.meleeDef.style) || 'stab'];
      const m = Math.min(1, p.melee);
      let i = 0; while (i < keys.length - 2 && m > keys[i + 1][0]) i++;
      const a = keys[i], b = keys[i + 1], f = (m - a[0]) / (b[0] - a[0]), e = f * f * (3 - 2 * f);
      const L = (k) => a[k] + (b[k] - a[k]) * e;
      this.meleeRoot.position.set(L(1), L(2), L(3));
      this.meleeRoot.rotation.set(L(4), L(5), L(6), 'YXZ');
      const hand = this.meleeRoot.position, elbow = _elbow.set(0.4, -0.62, 0.02);
      const arm = this.meleeArm;
      arm.visible = true;
      arm.position.copy(hand).add(elbow).multiplyScalar(0.5);
      arm.scale.z = Math.max(0.05, hand.distanceTo(elbow));
      arm.lookAt(hand);
    } else { this.meleeRoot.visible = false; if (this.meleeArm) this.meleeArm.visible = false; }
    // big melee weapons: put the gun away for the middle of the swing
    this.gunRoot.visible = !(p.melee >= 0.12 && p.melee <= 0.88 && this.meleeDef && this.meleeDef.style !== 'stab');
    if (this.flashT > 0) { this.flashT -= dt; this.flash.visible = true; } else this.flash.visible = false;
  }
}
