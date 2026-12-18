// Character models: Soldier.glb (operators / squad) and Xbot.glb (zombies)
// Both are free models shipped with the three.js examples.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { OPERATOR_SKINS, TEAMS, ZOMBIES } from './config.js';

// Converted from the original .glb files to glTF JSON (buffers embedded) so any static host can serve them
const SRC = { soldier: 'assets/models/Soldier.gltf.json', xbot: 'assets/models/Xbot.gltf.json' };
const SIZES = { soldier: 2763285, xbot: 3797340 }; // used for the loading bar if the server hides sizes
// Model facing fix so every character faces -Z at rotation 0 (same as the camera)
const FACING = { soldier: 0, xbot: Math.PI };

const store = {};

export function loadCharacters(onBytes) {
  const loader = new GLTFLoader();
  const loaded = { soldier: 0, xbot: 0 };
  const report = () => onBytes && onBytes(loaded.soldier + loaded.xbot, SIZES.soldier + SIZES.xbot);
  return Promise.all(Object.entries(SRC).map(([k, url]) => new Promise((res, rej) => {
    loader.load(url, (g) => { store[k] = g; loaded[k] = SIZES[k]; report(); res(); },
      (e) => { loaded[k] = e.loaded; report(); },
      (err) => rej(err));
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

// Operator arms aiming at gun grip points (world positions)
export function poseOperatorArms(c, rTarget, lTarget) {
  c.root.updateMatrixWorld(true);
  const pairs = [[c.bones.rArm, c.bones.rFore, c.bones.rHand, rTarget], [c.bones.lArm, c.bones.lFore, c.bones.lHand, lTarget]];
  for (const [arm, fore, hand, target] of pairs) {
    if (!arm || !target) continue;
    // simple 2-bone IK: elbow drops slightly below the shoulder->target line
    arm.getWorldPosition(_a);
    const toT = _b.subVectors(target, _a);
    const len = toT.length();
    const upper = fore ? _cur.copy(fore.getWorldPosition(new THREE.Vector3())).sub(_a).length() : 0.28;
    const lower = hand && fore ? hand.getWorldPosition(new THREE.Vector3()).sub(fore.getWorldPosition(new THREE.Vector3())).length() : 0.26;
    const dir = toT.clone().normalize();
    // elbow bend amount from triangle
    const reach = Math.min(len, upper + lower - 0.001);
    const cosA = (upper * upper + reach * reach - lower * lower) / (2 * upper * reach);
    const ang = Math.acos(Math.max(-1, Math.min(1, cosA)));
    const down = new THREE.Vector3(0, -1, 0);
    const axis = new THREE.Vector3().crossVectors(dir, down).normalize();
    const upperDir = dir.clone().applyAxisAngle(axis, ang);
    aimBone(arm, fore, upperDir, 1);
    if (fore && hand) { fore.getWorldPosition(_a); const ld = target.clone().sub(_a).normalize(); aimBone(fore, hand, ld, 1); }
  }
}

// Death "ragdoll": tip over
export function updateDeath(c, t) {
  const k = Math.min(1, t / 0.55);
  c.model.rotation.x = -k * k * 1.45 * (c.fallDir || 1);
  if (t > 2.5) c.root.position.y = -(t - 2.5) * 0.5;
}
