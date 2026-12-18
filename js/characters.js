// Character models:
//  - Soldier.glb (operators / squad): free model from the three.js examples (Mixamo "Vanguard")
//  - Zombies: Quaternius "Zombie Apocalypse Kit" (free, CC0) — Basic, Arm and Chubby zombies
//  - Xbot.glb is kept as a fallback zombie if those files are missing
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { OPERATOR_SKINS, TEAMS, ZOMBIES } from './config.js';

// Converted from the original .glb files to glTF JSON (buffers embedded) so any static host can serve them
const SRC = {
  soldier: 'assets/models/Soldier.gltf.json',
  zBasic: 'assets/models/zombies/Zombie_Basic.gltf.json',
  zArm: 'assets/models/zombies/Zombie_Arm.gltf.json', zChubby: 'assets/models/zombies/Zombie_Chubby.gltf.json',
};
const SIZES = { soldier: 2763285, zBasic: 1703033, zArm: 1313936, zChubby: 1671276 }; // for the loading bar
// Model facing fix so every character faces -Z at rotation 0 (same as the camera)
const FACING = { soldier: 0, xbot: Math.PI, zBasic: Math.PI, zArm: Math.PI, zChubby: Math.PI };
// which zombie models each zombie type can use
const ZMODELS = { walker: ['zBasic'], runner: ['zArm'], brute: ['zChubby'] };
export const CHAR_BYTES = Object.values(SIZES).reduce((a, b) => a + b, 0);

const store = {};

export function loadCharacters(onBytes) {
  const loader = new GLTFLoader();
  const loaded = {};
  const report = () => onBytes && onBytes(Object.values(loaded).reduce((a, b) => a + b, 0), CHAR_BYTES);
  return Promise.all(Object.entries(SRC).map(([k, url]) => new Promise((res, rej) => {
    loader.load(url, (g) => { store[k] = g; loaded[k] = SIZES[k]; report(); res(); },
      (e) => { loaded[k] = e.loaded; report(); },
      (err) => {
        if (k === 'soldier') { rej(err); return; }
        // a zombie model failed: fall back to the old robot zombie
        loaded[k] = SIZES[k]; report();
        if (store.xbot) { res(); return; }
        loader.load('assets/models/Xbot.gltf.json', (g) => { store.xbot = g; res(); }, undefined, () => res());
      });
  })));
}

function findBone(root, suffix) {
  let b = null;
  root.traverse((o) => { if (!b && o.isBone && o.name.endsWith(suffix)) b = o; });
  return b;
}

function instance(kind, height) {
  const src = store[kind];
  const model = SkeletonUtils.clone(src.scene);
  model.updateMatrixWorld(true);
  model.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
  const box = new THREE.Box3().setFromObject(model);
  const h = box.max.y - box.min.y || 1.8;
  const s = height / h;
  model.scale.multiplyScalar(s);
  model.position.y = -box.min.y * s;
  model.rotation.y = FACING[kind];
  const root = new THREE.Group();
  root.add(model);
  const meshes = [];
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; meshes.push(o); } });
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of src.animations) actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
  return { root, model, meshes, mixer, actions };
}

export function playAction(c, name, fade = 0.25, timeScale = 1) {
  const a = c.actions[name];
  if (!a) return;
  a.timeScale = timeScale;
  if (c.current === a) return;
  a.reset().setEffectiveWeight(1).fadeIn(fade).play();
  if (c.current) c.current.fadeOut(fade);
  c.current = a;
}

// ---------------- Operators ----------------
export function createOperator(teamId, skinId) {
  const c = instance('soldier', 1.8);
  c.kind = 'operator';
  c.bones = {
    head: findBone(c.model, 'Head'),
    rArm: findBone(c.model, 'RightArm'), rFore: findBone(c.model, 'RightForeArm'), rHand: findBone(c.model, 'RightHand'),
    lArm: findBone(c.model, 'LeftArm'), lFore: findBone(c.model, 'LeftForeArm'), lHand: findBone(c.model, 'LeftHand'),
  };
  c.mats = c.meshes.map((m) => { m.material = m.material.clone(); return m.material; });
  // team armband
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 10), new THREE.MeshStandardMaterial({ color: TEAMS[teamId].color, emissive: TEAMS[teamId].color, emissiveIntensity: 0.4 }));
  if (c.bones.lArm) { const g = new THREE.Group(); g.add(band); attachWorldScaled(c.bones.lArm, g, 0.12); }
  c.band = band;
  applyOperatorSkin(c, teamId, skinId);
  playAction(c, 'idle', 0);
  return c;
}

// Attach an object to a bone while keeping real-world size (bones inherit the model scale)
function attachWorldScaled(bone, obj, offsetAlongBone = 0) {
  bone.add(obj);
  const ws = new THREE.Vector3(); bone.updateWorldMatrix(true, false); bone.getWorldScale(ws);
  obj.scale.setScalar(1 / (ws.x || 1));
  obj.position.y = offsetAlongBone / (ws.x || 1);
}

export function applyOperatorSkin(c, teamId, skinId) {
  const skin = OPERATOR_SKINS.find((s) => s.id === skinId) || OPERATOR_SKINS[0];
  const team = TEAMS[teamId];
  for (const m of c.mats) {
    const isVisor = /visor/i.test(m.name);
    const col = skin.tint ? new THREE.Color(skin.tint) : new THREE.Color(team.color).lerp(new THREE.Color(0xffffff), 0.06);
    if (!isVisor) m.color.copy(col);
    else m.color.set(skin.id === 'commander' ? 0xffd36a : 0xdddddd);
    m.metalness = skin.metal || 0;
    m.roughness = skin.metal ? 0.35 : 0.75;
    m.emissive = new THREE.Color(skin.emissive || 0x000000);
  }
  if (c.band) { c.band.material.color.set(team.color); c.band.material.emissive.set(team.color); }
  c.team = teamId; c.skin = skin.id;
}

// ---------------- Zombies ----------------
const zombieMats = {};
function zombieMaterial(type, which) {
  const key = type + which;
  if (zombieMats[key]) return zombieMats[key];
  const z = ZOMBIES[type];
  const m = new THREE.MeshStandardMaterial({ color: which === 'joint' ? z.joints : z.color, roughness: 0.95, metalness: 0 });
  zombieMats[key] = m;
  return m;
}
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
const eyeGeo = new THREE.SphereGeometry(0.028, 8, 6);

export function createZombie(type) {
  const z = ZOMBIES[type];
  const options = ZMODELS[type].filter((k) => store[k]);
  if (!options.length) return createRobotZombie(type);
  const kind = options[(Math.random() * options.length) | 0];
  const c = instance(kind, 1.82 * z.scale);
  c.kind = 'zombie';
  c.quaternius = true;
  c.bones = { head: findBone(c.model, 'Head') || findBone(c.model, 'Neck') || findBone(c.model, 'Torso') };
  // these cartoon zombies have big heads: centre sits higher above the head bone
  c.headOffset = 0.15; c.headR = 0.2;
  // loop clips we use while moving; Death plays once and holds the last frame
  const death = c.actions.death;
  if (death) { death.setLoop(THREE.LoopOnce, 1); death.clampWhenFinished = true; }
  c.moveAnim = type === 'runner' ? (c.actions.run_arms ? 'run_arms' : 'run') : 'walk';
  c.attackAnim = c.actions.punch ? 'punch' : c.actions.idle_attack ? 'idle_attack' : 'idle';
  playAction(c, c.moveAnim, 0, 1);
  if (c.current) c.current.time = Math.random() * 2;
  return c;
}

// Put a pooled zombie back to its walking pose
export function resetZombieAnim(c) {
  if (!c.quaternius) { if (c.current) { c.current.paused = false; c.current.play(); } return; }
  c.mixer.stopAllAction();
  c.current = null;
  playAction(c, c.moveAnim, 0, 1);
  if (c.current) c.current.time = Math.random() * 2;
}

export function playZombieDeath(c) {
  if (c.quaternius && c.actions.death) { playAction(c, 'death', 0.12, 1); return; }
  if (c.current) c.current.paused = true;
}

function createRobotZombie(type) {
  const z = ZOMBIES[type];
  const c = instance('xbot', 1.78 * z.scale);
  c.kind = 'zombie';
  for (const m of c.meshes) {
    const joint = /joint/i.test(m.material.name);
    m.material = zombieMaterial(type, joint ? 'joint' : 'body');
  }
  c.bones = {
    head: findBone(c.model, 'Head'),
    rArm: findBone(c.model, 'RightArm'), rFore: findBone(c.model, 'RightForeArm'), rHand: findBone(c.model, 'RightHand'),
    lArm: findBone(c.model, 'LeftArm'), lFore: findBone(c.model, 'LeftForeArm'), lHand: findBone(c.model, 'LeftHand'),
    spine: findBone(c.model, 'Spine1'),
  };
  for (const n of ['LeftEye', 'RightEye']) {
    const b = findBone(c.model, n);
    if (b) { const e = new THREE.Mesh(eyeGeo, eyeMat); attachWorldScaled(b, e, 0); e.position.z = 0.02 / (b.getWorldScale(new THREE.Vector3()).x || 1); }
  }
  playAction(c, z.anim, 0, type === 'runner' ? 1.15 : 0.75);
  if (c.current) c.current.time = Math.random() * 2;
  return c;
}

// ---------------- Arm posing (axis-agnostic) ----------------
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _cur = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _id = new THREE.Quaternion();

// Rotate `bone` so that the direction bone->child points along dirWorld (blended by w)
function aimBone(bone, child, dirWorld, w) {
  if (!bone || !child) return;
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  _cur.subVectors(_b, _a).normalize();
  _q.setFromUnitVectors(_cur, dirWorld);
  if (w < 1) _q.slerp(_id.identity(), 1 - w);
  bone.getWorldQuaternion(_qw);
  _qw.premultiply(_q);
  bone.parent.getWorldQuaternion(_qp).invert();
  bone.quaternion.copy(_qp.multiply(_qw));
  bone.updateMatrixWorld(true);
}

// Zombie arms reaching forward
export function poseZombieArms(c, w, sway) {
  const h = c.root.rotation.y;
  _d.set(-Math.sin(h), -0.12 + sway * 0.1, -Math.cos(h)).normalize();
  c.root.updateMatrixWorld(true);
  const side = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h));
  for (const [arm, fore, hand, s] of [[c.bones.lArm, c.bones.lFore, c.bones.lHand, -1], [c.bones.rArm, c.bones.rFore, c.bones.rHand, 1]]) {
    const dir = _d.clone().addScaledVector(side, s * 0.08).normalize();
    aimBone(arm, fore, dir, w);
    aimBone(fore, hand, dir, w);
  }
}

// Operator arms reaching for the gun grip points (world positions).
// Two-bone IK with a pole that keeps elbows down and slightly out, like holding a rifle.
const _sh = new THREE.Vector3(), _el = new THREE.Vector3(), _hd = new THREE.Vector3(), _t = new THREE.Vector3();
const _pole = new THREE.Vector3(), _side = new THREE.Vector3(), _ax = new THREE.Vector3(), _rq = new THREE.Quaternion();
export function poseOperatorArms(c, rTarget, lTarget) {
  c.root.updateMatrixWorld(true);
  c.root.getWorldQuaternion(_rq);
  const pairs = [[c.bones.rArm, c.bones.rFore, c.bones.rHand, rTarget, 1], [c.bones.lArm, c.bones.lFore, c.bones.lHand, lTarget, -1]];
  for (const [arm, fore, hand, target, sideSign] of pairs) {
    if (!arm || !fore || !hand || !target) continue;
    arm.getWorldPosition(_sh); fore.getWorldPosition(_el); hand.getWorldPosition(_hd);
    const upper = _sh.distanceTo(_el), lower = _el.distanceTo(_hd);
    _t.subVectors(target, _sh);
    let reach = _t.length();
    const dir = _t.normalize();
    reach = Math.min(reach, (upper + lower) * 0.999);
    // pole: down and to the outside of the body
    _side.set(sideSign, 0, 0).applyQuaternion(_rq);
    _pole.set(0, -1, 0).addScaledVector(_side, 0.55);
    _pole.addScaledVector(dir, -_pole.dot(dir)).normalize();
    const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
    const h = Math.sqrt(Math.max(0, upper * upper - along * along));
    const elbow = _el.copy(_sh).addScaledVector(dir, along).addScaledVector(_pole, h);
    aimBone(arm, fore, _ax.subVectors(elbow, _sh).normalize(), 1);
    fore.getWorldPosition(_el);
    aimBone(fore, hand, _ax.subVectors(target, _el).normalize(), 1);
  }
}

// Where a third-person gun sits relative to the operator (root space, facing -Z).
// The stock rests on the right shoulder; pistols are held out in front with both hands.
export function gunHoldOffset(cls) {
  if (cls === 'Pistol' || cls === 'Streak') return new THREE.Vector3(0.04, 1.3, -0.5);
  if (cls === 'Sniper') return new THREE.Vector3(0.14, 1.42, -0.42);
  if (cls === 'LMG') return new THREE.Vector3(0.15, 1.32, -0.42);
  if (cls === 'SMG') return new THREE.Vector3(0.14, 1.34, -0.4);
  return new THREE.Vector3(0.15, 1.38, -0.42);
}

// Death "ragdoll": tip over
export function updateDeath(c, t, dt) {
  if (c.quaternius && c.actions.death) c.mixer.update(dt || 0); // real death animation
  else { const k = Math.min(1, t / 0.55); c.model.rotation.x = -k * k * 1.45 * (c.fallDir || 1); }
  if (t > 2.5) c.root.position.y = -(t - 2.5) * 0.5;
}
