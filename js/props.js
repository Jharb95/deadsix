// Environment props: Quaternius "Zombie Apocalypse Kit" (CC0) — barrels, cars-free street bits,
// containers, traffic lights, street lamps, couches, trash bags, blood decals...
// Each model is drawn with InstancedMesh (one draw call per prop type per map).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const PROP_FILES = {
  Barrel: 56129, Blood_1: 12850, Blood_2: 10993, Blood_3: 11267, Chest: 198970, CinderBlock: 25604,
  Container_Green: 129355, Container_Red: 102263, Couch: 160821, FireHydrant: 56888, Pallet: 30122,
  Pallet_Broken: 27888, Pipes: 75935, PlasticBarrier: 57948, StreetLights: 27783, Street_4Way: 24913,
  Street_Straight: 24813, Street_Straight_Crack1: 41322, Street_T: 23441, TownSign: 88201,
  TrafficBarrier_1: 55234, TrafficBarrier_2: 31123, TrafficCone_1: 14983, TrafficCone_2: 30615,
  TrafficLight_1: 55749, TrafficLight_2: 81030, TrashBag_1: 53887, TrashBag_2: 102650, WaterTower: 81166, Wheels_Stack: 89018,
};
export const PROP_BYTES = Object.values(PROP_FILES).reduce((a, b) => a + b, 0);

// How each prop collides. Default: a box around the whole model.
//  none  -> walk through it (flat stuff)
//  pole  -> only a thin post at the origin (lamps, traffic lights, sign gantry)
const COLLIDE = {
  Blood_1: 'none', Blood_2: 'none', Blood_3: 'none', Pallet: 'none', Pallet_Broken: 'none', CinderBlock: 'none',
  Street_4Way: 'none', Street_Straight: 'none', Street_Straight_Crack1: 'none', Street_T: 'none',
  StreetLights: 'pole', TrafficLight_1: 'pole', TrafficLight_2: 'pole', TownSign: 'pole',
};
const NO_SHADOW = /^(Blood|Street_)/;

const templates = {};

export function loadProps(onBytes) {
  const loader = new GLTFLoader();
  const loaded = {};
  const report = () => onBytes && onBytes(Object.values(loaded).reduce((a, b) => a + b, 0), PROP_BYTES);
  return Promise.all(Object.keys(PROP_FILES).map((name) => new Promise((res) => {
    const done = () => { loaded[name] = PROP_FILES[name]; report(); res(); };
    loader.load(`assets/props/${name}.gltf.json`, (g) => {
      try { templates[name] = makeTemplate(name, g.scene); } catch (e) { console.warn('prop failed', name, e); }
      done();
    }, (e) => { loaded[name] = Math.min(e.loaded, PROP_FILES[name]); report(); }, () => { console.warn('prop missing', name); done(); });
  })));
}

function makeTemplate(name, scene) {
  scene.updateMatrixWorld(true);
  const parts = [];
  const box = new THREE.Box3();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    geo.computeBoundingBox(); box.union(geo.boundingBox);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.side = THREE.FrontSide;
      if (/^Blood/.test(name)) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.roughness = 0.35; }
      if (/Light/i.test(m.name) && m.emissive) { m.emissive.set(0xffe2a8); m.emissiveIntensity = 2.2; }
    }
    parts.push({ geo, mat: o.material });
  });
  return { parts, box, collide: COLLIDE[name] || 'box' };
}

export function hasProp(name) { return !!templates[name]; }
export function propBox(name) { return templates[name] ? templates[name].box : null; }

// Collider boxes (axis aligned) for one placement. rot is a Y rotation in radians.
export function propColliders(p) {
  const t = templates[p.name];
  if (!t || t.collide === 'none' || p.solid === false) return [];
  const s = p.scale || 1, y = p.y || 0;
  if (t.collide === 'pole') {
    const r = p.name === 'TownSign' ? 0.45 : 0.18;
    return [{ minX: p.x - r, maxX: p.x + r, minZ: p.z - r, maxZ: p.z + r, minY: y, maxY: y + t.box.max.y * s * 0.8 }];
  }
  // rotate the 4 footprint corners and take the bounds
  const c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0), b = t.box;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [lx, lz] of [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z]]) {
    const x = (lx * c + lz * sn) * s, z = (-lx * sn + lz * c) * s;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  const shrink = 0.06; // a little slack so you don't snag on the model's outline
  return [{ minX: p.x + minX + shrink, maxX: p.x + maxX - shrink, minZ: p.z + minZ + shrink, maxZ: p.z + maxZ - shrink, minY: y + Math.max(0, b.min.y) * s, maxY: y + b.max.y * s }];
}

// Build one Group with an InstancedMesh per prop part for every placement
export function buildPropMeshes(placements, shadows = true) {
  const group = new THREE.Group();
  const byName = {};
  for (const p of placements) if (templates[p.name]) (byName[p.name] = byName[p.name] || []).push(p);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [name, list] of Object.entries(byName)) {
    const t = templates[name];
    for (const part of t.parts) {
      const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      list.forEach((p, i) => {
        q.setFromAxisAngle(up, p.rot || 0); pos.set(p.x, p.y || 0, p.z); sc.setScalar(p.scale || 1);
        im.setMatrixAt(i, m.compose(pos, q, sc));
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      const flat = NO_SHADOW.test(name);
      im.castShadow = shadows && !flat; im.receiveShadow = true;
      group.add(im);
    }
  }
  return group;
}
