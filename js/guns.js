// Real gun models: Pichuliru's "CC0 Flat Guns West" and "CC0 Flat Guns East" packs (CC0).
// Converted from .glb to glTF JSON with embedded buffers so any static host can serve them.
// Each model is normalised so the pistol grip sits at the origin and the muzzle points -Z,
// which is what the first-person viewmodel and the third-person hold expect.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const GUN_FILES = {
  Rifle_Assault_West: 606211, Rifle_Assault_East: 400169, Rifle_Battle_West: 442961, Rifle_Battle_East: 389128,
  SMG_Compact_East: 207997, SMG_Full_West: 286637, Sniper_Material_West: 494284, Sniper_Rifle_East: 357400,
  Shotgun_Auto_East: 238819, Shotgun_Auto_West: 222672, Shotgun_Pump_East: 190607,
  Pistol_Full_West: 207886, Pistol_Compact_West: 185427, Pistol_Full_East: 150498,
};

const GRIP = new THREE.Vector3(0, -0.07, 0.03); // where the right hand holds every gun
const templates = {};

export function loadGunModels(onBytes) {
  const loader = new GLTFLoader();
  const loaded = {};
  const total = Object.values(GUN_FILES).reduce((a, b) => a + b, 0);
  const report = () => onBytes && onBytes(Object.values(loaded).reduce((a, b) => a + b, 0), total);
  return Promise.all(Object.keys(GUN_FILES).map((name) => new Promise((res) => {
    loader.load(`assets/guns/${name}.gltf.json`, (g) => {
      try { templates[name] = makeTemplate(g.scene); } catch (e) { console.warn('gun model failed', name, e); }
      loaded[name] = GUN_FILES[name]; report(); res();
    }, (e) => { loaded[name] = e.loaded; report(); }, () => { loaded[name] = GUN_FILES[name]; report(); res(); });
  })));
}

function makeTemplate(scene) {
  scene.updateMatrixWorld(true);
  const find = (re) => { let f = null; scene.traverse((o) => { if (!f && re.test(o.name)) f = o; }); return f ? f.getWorldPosition(new THREE.Vector3()) : null; };
  const trigger = find(/^Trigger$/);
  const muzzle = find(/^Attach_Muzzle$/);
  const scope = find(/^Attach_Scope$/);
  const box = new THREE.Box3();
  const meshes = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    // bake the rest pose into a plain (non-skinned) mesh
    const geo = o.geometry.clone();
    geo.deleteAttribute('skinIndex'); geo.deleteAttribute('skinWeight');
    geo.applyMatrix4(o.matrixWorld);
    geo.computeBoundingBox(); box.union(geo.boundingBox);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    meshes.push({ geo, mats });
  });
  // pistol grip: a little behind and below the trigger
  const grip = trigger ? new THREE.Vector3(0, trigger.y - 0.035, trigger.z + 0.045) : new THREE.Vector3(0, box.min.y * 0.4, box.max.z * 0.3);
  const offset = GRIP.clone().sub(grip);
  for (const m of meshes) m.geo.translate(offset.x, offset.y, offset.z);
  box.translate(offset);
  const mz = muzzle ? muzzle.clone().add(offset) : new THREE.Vector3(0, GRIP.y + 0.08, box.min.z);
  const top = scope ? scope.clone().add(offset) : new THREE.Vector3(0, box.max.y, (box.min.z + box.max.z) / 2);
  const len = box.max.z - box.min.z;
  const pistol = len < 0.3, compact = !pistol && len < 0.62; // compact = SMGs like the Uzi and MP5
  // left = where the support palm sits (first person); leftWrist = where the wrist bone goes (third person),
  // a bit behind the palm because the character's fingers stick forward past the wrist
  const left = pistol
    ? new THREE.Vector3(-0.012, GRIP.y - 0.01, GRIP.z + 0.01)
    : compact
      ? new THREE.Vector3(0, top.y - 0.065, GRIP.z + (mz.z - GRIP.z) * 0.5)
      : new THREE.Vector3(0, top.y - 0.07, top.z + (mz.z - top.z) * 0.55);
  // tallest bits in front of / behind the sight rail (iron sight posts) so a red dot can sit above them
  let frontTop = -1, rearTop = -1;
  for (const m of meshes) {
    const pa = m.geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const z = pa.getZ(i), y = pa.getY(i), x = pa.getX(i);
      if (Math.abs(x) > 0.03) continue;
      if (z < top.z - 0.05 && y > frontTop) frontTop = y;
      if (z > top.z + 0.05 && z < top.z + 0.2 && y > rearTop) rearTop = y;
    }
  }
  const leftWrist = pistol ? left.clone().add(new THREE.Vector3(-0.03, -0.03, 0.06)) : left.clone().add(new THREE.Vector3(-0.015, -0.035, compact ? 0.1 : 0.08));
  return { meshes, muzzle: mz, left, leftWrist, frontTop, rearTop, sightY: top.y + (pistol ? 0.012 : 0.032), top, box, pistol, compact };
}

export function hasGunModel(name) { return !!templates[name]; }

// ---------- Zombie Apocalypse Kit weapons (Quaternius, CC0) ----------
// These come with the hand grip at the origin and the business end pointing +Z.
export const APOC_FILES = {
  Pistol: 90255, SMG: 174144, Rifle: 140144, Shotgun: 98960,
  Knife: 54165, Axe: 54156, Spear: 199312, WoodenBat_Barbed: 150135, WoodenBat_Saw: 103078, Guitar: 172385,
};
export const APOC_BYTES = Object.values(APOC_FILES).reduce((a, b) => a + b, 0);
// muzzle + top of the receiver, in the kit's own units (measured from the models)
const APOC_GUNS = {
  Pistol: { muzzle: [0, 0.15, 0.51], top: [0, 0.22, 0.2], pistol: true },
  SMG: { muzzle: [0, 0.2, 0.79], top: [0, 0.28, 0.05], compact: true },
  Rifle: { muzzle: [0, 0.21, 1.02], top: [0, 0.28, 0.2] },
  Shotgun: { muzzle: [0, 0.16, 0.97], top: [0, 0.22, 0.55] },
};
const apocRaw = {};
const melee = {};

export function loadApocModels(onBytes) {
  const loader = new GLTFLoader();
  const loaded = {};
  const report = () => onBytes && onBytes(Object.values(loaded).reduce((a, b) => a + b, 0), APOC_BYTES);
  return Promise.all(Object.keys(APOC_FILES).map((name) => new Promise((res) => {
    const done = () => { loaded[name] = APOC_FILES[name]; report(); res(); };
    loader.load(`assets/apoc/${name}.gltf.json`, (g) => {
      g.scene.updateMatrixWorld(true);
      const parts = [];
      g.scene.traverse((o) => { if (o.isMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); parts.push({ geo, mat: o.material }); } });
      apocRaw[name] = parts;
      done();
    }, (e) => { loaded[name] = Math.min(e.loaded, APOC_FILES[name]); report(); }, () => { console.warn('apoc weapon missing', name); done(); });
  })));
}

// Turn a kit gun into the same template format the Flat Guns use (grip at GRIP, muzzle -Z)
function apocGunTemplate(name, scale) {
  const key = 'apoc:' + name + ':' + scale;
  if (templates[key]) return key;
  const raw = apocRaw[name], spec = APOC_GUNS[name];
  if (!raw || !spec) return null;
  const xf = new THREE.Matrix4().makeTranslation(GRIP.x, GRIP.y, GRIP.z)
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  const box = new THREE.Box3(), meshes = [];
  for (const p of raw) {
    const geo = p.geo.clone().applyMatrix4(xf);
    geo.computeBoundingBox(); box.union(geo.boundingBox);
    meshes.push({ geo, mats: [p.mat] });
  }
  const pt = (a) => new THREE.Vector3(...a).applyMatrix4(xf);
  const mz = pt(spec.muzzle), top = pt(spec.top);
  const left = spec.pistol ? new THREE.Vector3(-0.012, GRIP.y - 0.01, GRIP.z + 0.01)
    : new THREE.Vector3(0, top.y - (spec.compact ? 0.065 : 0.075), GRIP.z + (mz.z - GRIP.z) * (spec.compact ? 0.5 : 0.52));
  let frontTop = -1, rearTop = -1;
  for (const m of meshes) {
    const pa = m.geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const z = pa.getZ(i), y = pa.getY(i), x = pa.getX(i);
      if (Math.abs(x) > 0.03) continue;
      if (z < top.z - 0.05 && z > top.z - 0.25 && y > frontTop) frontTop = y;
      if (z > top.z + 0.05 && z < top.z + 0.2 && y > rearTop) rearTop = y;
    }
  }
  const leftWrist = spec.pistol ? left.clone().add(new THREE.Vector3(-0.03, -0.03, 0.06)) : left.clone().add(new THREE.Vector3(-0.015, -0.035, spec.compact ? 0.1 : 0.08));
  templates[key] = { meshes, muzzle: mz, left, leftWrist, frontTop, rearTop, sightY: top.y + (spec.pistol ? 0.012 : 0.032), top, box, pistol: !!spec.pistol, compact: !!spec.compact, noCamo: true };
  return key;
}

// Real-model build for a kit gun (null if the file didn't load)
export function buildApocGun(name, scale) {
  const key = apocGunTemplate(name, scale);
  return key ? buildRealGun(key, null, null, 1) : null;
}

// Melee weapon: a Group with the grip at the origin and the business end pointing -Z.
// userData.len = length of the weapon in metres
export function buildMeleeModel(name, scale) {
  const raw = apocRaw[name];
  if (!raw) return null;
  const key = name + ':' + scale;
  if (!melee[key]) {
    const xf = new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
    const box = new THREE.Box3();
    const parts = raw.map((p) => { const geo = p.geo.clone().applyMatrix4(xf); geo.computeBoundingBox(); box.union(geo.boundingBox); return { geo, mat: p.mat }; });
    melee[key] = { parts, box };
  }
  const t = melee[key];
  const g = new THREE.Group();
  for (const p of t.parts) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; g.add(m); }
  g.userData.len = t.box.max.z - t.box.min.z;
  g.userData.box = t.box;
  return g;
}

// ---------- skins on real models ----------
// Materials named Flat_Black (fine details), White and Brass keep their colour; everything else gets the camo.
const KEEP = /Flat_Black$|White|Brass/i;
const triCache = new Map();

// Triplanar camo: the packs have no texture coordinates on some guns, so the camo is
// projected from three sides in model space instead.
function triplanar(skinId, skinMat) {
  if (triCache.has(skinId)) return triCache.get(skinId);
  const m = new THREE.MeshStandardMaterial({
    metalness: skinMat.metalness, roughness: skinMat.roughness,
    emissive: skinMat.emissive.clone(), emissiveIntensity: skinId === 'toxic' ? 0.18 : skinMat.emissiveIntensity,
  });
  const tex = skinMat.map;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.camoMap = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTriPos = position;\nvTriN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D camoMap;\nvarying vec3 vTriPos;\nvarying vec3 vTriN;')
      .replace('#include <map_fragment>', `
        vec3 tw = pow(abs(normalize(vTriN)), vec3(4.0)); tw /= (tw.x + tw.y + tw.z + 1e-5);
        vec3 tp = vTriPos * 5.0;
        vec4 camo = texture2D(camoMap, tp.zy) * tw.x + texture2D(camoMap, tp.xz) * tw.y + texture2D(camoMap, tp.xy) * tw.z;
        diffuseColor.rgb *= camo.rgb;`);
  };
  m.customProgramCacheKey = () => 'triplanar-camo';
  triCache.set(skinId, m);
  return m;
}

// Returns a Group facing -Z with userData { muzzle, left, sightY } or null if the model isn't loaded
export function buildRealGun(name, skinId, skinMat, scale = 1) {
  const t = templates[name];
  if (!t) return null;
  const outer = new THREE.Group();
  const g = new THREE.Group();
  outer.add(g);
  const camo = !t.noCamo && skinId && skinId !== 'factory' ? triplanar(skinId, skinMat) : null;
  const gold = skinId === 'gold';
  for (const { geo, mats } of t.meshes) {
    const list = mats.map((m) => {
      if (!camo) return m;
      if (gold) return /Flat_Black$/i.test(m.name) ? m : camo;
      return KEEP.test(m.name) ? m : camo;
    });
    const mesh = new THREE.Mesh(geo, list.length === 1 ? list[0] : list);
    mesh.castShadow = true;
    g.add(mesh);
  }
  g.scale.setScalar(scale);
  g.position.copy(GRIP).multiplyScalar(1 - scale); // keep the grip in place when scaling
  const fix = (v) => v.clone().sub(GRIP).multiplyScalar(scale).add(GRIP);
  outer.userData.muzzle = fix(t.muzzle);
  outer.userData.left = fix(t.left);
  outer.userData.leftWrist = fix(t.leftWrist);
  outer.userData.compact = t.compact;
  outer.userData.frontTop = fix(new THREE.Vector3(0, t.frontTop, 0)).y;
  outer.userData.rearTop = fix(new THREE.Vector3(0, t.rearTop, 0)).y;
  outer.userData.sightY = fix(new THREE.Vector3(0, t.sightY, 0)).y;
  outer.userData.top = fix(t.top);
  return outer;
}
