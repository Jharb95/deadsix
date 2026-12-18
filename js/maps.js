// Map definitions + builder. Every map is plain data/code so new maps are easy to add.
// Coordinates: X = east, Z = south (north is -Z). Units are metres.
// Heading convention (same as the camera): forward = (-sin h, 0, -cos h).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX } from './textures.js';

const E = -Math.PI / 2, W = Math.PI / 2, N = 0, S = Math.PI; // headings facing east/west/north/south

function lineSpawns(x0, z0, dx, dz, n, h) {
  const a = []; for (let i = 0; i < n; i++) a.push({ x: x0 + dx * (i - (n - 1) / 2), z: z0 + dz * (i - (n - 1) / 2), h }); return a;
}

export const MAPS = {
  outpost: {
    id: 'outpost', name: 'Outpost', desc: 'Walled desert base with four gates, a sandbag ring and containers.',
    half: 48, bounds: 53, ground: 'sand', groundTile: 14,
    sky: { top: '#3f83d6', bottom: '#f3dcae' }, fog: { color: '#e9d6ad', near: 40, far: 150 },
    sun: { color: '#fff1d6', intensity: 2.6, dir: [-0.5, 1, 0.35] }, hemi: { sky: '#bcd8ff', ground: '#b89a68', intensity: 1.05 },
    teamSpawns: { IDF: lineSpawns(-42, 0, 0, 2.2, 6, E), PLO: lineSpawns(42, 0, 0, 2.2, 6, W) },
    zombieSpawns: [[0, -51], [0, 51], [-51, 0], [51, 0], [-51, -25], [51, 25], [-25, 51], [25, -51], [-51, 30], [51, -30], [30, 51], [-30, -51]],
    build(b) {
      const H = 48;
      b.wallX(-H, -H, H, 3.6, 1, 'concrete', [[0, 7]]);
      b.wallX(H, -H, H, 3.6, 1, 'concrete', [[0, 7]]);
      b.wallZ(-H, -H, H, 3.6, 1, 'concrete', [[0, 7]]);
      b.wallZ(H, -H, H, 3.6, 1, 'concrete', [[0, 7]]);
      b.building(-15, -15, 11, 8, 3.4, 'brick', { s: 1, e: 1 });
      b.building(15, 15, 11, 8, 3.4, 'brick', { n: 1, w: 1 });
      b.building(16, -16, 8, 8, 3.4, 'concrete', { s: 1, w: 1 });
      b.building(-16, 16, 8, 10, 3.4, 'concrete', { n: 1, e: 1 });
      // central sandbag ring
      b.box(0, -5, 6, 0.9, 1.1, 'sandbag'); b.box(0, 5, 6, 0.9, 1.1, 'sandbag');
      b.box(-5, 0, 0.9, 4, 1.1, 'sandbag'); b.box(5, 0, 0.9, 4, 1.1, 'sandbag');
      // crates
      [[-27, -8, 2], [27, 8, 2], [-6, -30, 1], [6, 30, 1], [-32, 12, 2], [32, -12, 2], [-3, 18, 1], [3, -18, 1], [-36, -20, 1], [36, 20, 1], [20, 0, 1], [-20, 0, 1], [-38, 38, 2], [38, -38, 2]]
        .forEach(([x, z, s]) => { b.crate(x, z, 1.3, s); b.crate(x + 1.35, z + 0.2, 1.3, 1); });
      b.container(-30, -36, true, 0x3a6ea5); b.container(30, 36, true, 0xa5473a);
      b.container(-36, 30, false, 0x4f7a3a); b.container(36, -30, false, 0xb08a2a);
      [[-10, -33], [10, 33], [-28, 24], [28, -24], [0, -40], [0, 40], [-40, -8], [40, 8]].forEach(([x, z], i) => b.box(x, z, i % 2 ? 0.7 : 3.2, i % 2 ? 3.2 : 0.7, 1.05, 'concrete'));
      b.rocksRing(H + 9, 26, '#b2976a');
    },
  },

  village: {
    id: 'village', name: 'Village', desc: 'Quiet farm village at dusk. Houses, fences and an orchard.',
    half: 44, bounds: 49, ground: 'grass', groundTile: 18,
    sky: { top: '#2a2f5e', bottom: '#f08a4b' }, fog: { color: '#a8685a', near: 30, far: 120 },
    sun: { color: '#ffb27a', intensity: 1.9, dir: [0.8, 0.45, -0.3] }, hemi: { sky: '#8f8fd0', ground: '#4b3b2a', intensity: 0.9 },
    teamSpawns: { IDF: lineSpawns(0, -38, 2.2, 0, 6, S), PLO: lineSpawns(0, 38, 2.2, 0, 6, N) },
    zombieSpawns: [[0, -47], [0, 47], [-47, 0], [47, 0], [-47, -20], [47, 20], [-20, 47], [20, -47], [-47, 25], [47, -25]],
    lamps: [[-6, -6, '#ffcf8a'], [6, 6, '#ffcf8a']],
    build(b) {
      const H = 44;
      b.wallX(-H, -H, H, 2.4, 1, 'hedge', [[0, 6]]);
      b.wallX(H, -H, H, 2.4, 1, 'hedge', [[0, 6]]);
      b.wallZ(-H, -H, H, 2.4, 1, 'hedge', [[0, 6]]);
      b.wallZ(H, -H, H, 2.4, 1, 'hedge', [[0, 6]]);
      b.building(-20, -20, 9, 8, 3.2, 'brick', { s: 1, e: 1 }, '#7a3b2a');
      b.building(1, -24, 8, 7, 3.2, 'brick', { s: 1 }, '#5a4a3a');
      b.building(21, -19, 9, 8, 3.2, 'brick', { s: 1, w: 1 }, '#7a3b2a');
      b.building(-23, 5, 8, 9, 3.2, 'brick', { e: 1, n: 1 }, '#4f5a6a');
      b.building(23, 6, 8, 9, 3.2, 'brick', { w: 1 }, '#7a3b2a');
      b.building(-6, 23, 10, 8, 3.2, 'brick', { n: 1, e: 1 }, '#5a4a3a');
      b.building(17, 25, 8, 7, 3.2, 'brick', { n: 1, w: 1 }, '#4f5a6a');
      b.box(0, 0, 2, 2, 1.0, 'concrete'); // well
      b.fenceX(-8, -2, -6, 'wood'); b.fenceX(2, 8, 6, 'wood'); b.fenceZ(-8, 2, 8, 'wood'); b.fenceZ(8, -8, -2, 'wood');
      b.fenceX(-36, -28, 18, 'wood'); b.fenceX(28, 36, -8, 'wood');
      [[-34, -32], [-30, -36], [34, -34], [30, 32], [36, 36], [-32, 34], [-36, 28], [-10, -10], [12, -6], [-12, 10], [32, -4], [-30, -6], [8, 14], [-16, -35], [-38, -12], [38, 16]]
        .forEach(([x, z], i) => b.tree(x, z, 0.9 + (i % 3) * 0.2));
      [[-12, -32], [12, 34], [30, -30], [-30, 30], [6, -10], [-4, 12]].forEach(([x, z]) => b.crate(x, z, 1.2, 1));
      b.box(-14, 34, 3, 1.4, 1.2, 'wood'); b.box(28, -2, 1.4, 3, 1.2, 'wood'); // hay carts / benches
      b.rocksRing(H + 8, 30, '#3f5a2c', true);
    },
  },

  warehouse: {
    id: 'warehouse', name: 'Warehouse', desc: 'Night shift in a gutted warehouse. Tight aisles, four loading doors.',
    half: 30, bounds: 35, ground: 'floor', groundTile: 3,
    sky: { top: '#05070f', bottom: '#1c2540' }, fog: { color: '#0d1220', near: 18, far: 75 },
    sun: { color: '#8aa6ff', intensity: 0.7, dir: [0.3, 1, 0.5] }, hemi: { sky: '#3a4a7a', ground: '#1a1a22', intensity: 0.55 },
    teamSpawns: { IDF: lineSpawns(-26, 0, 0, 2.2, 6, E), PLO: lineSpawns(26, 0, 0, 2.2, 6, W) },
    zombieSpawns: [[0, -33], [0, 33], [-33, 0], [33, 0], [-33, -20], [33, 20], [-20, 33], [20, -33]],
    lamps: [[-12, -12, '#ffd59a'], [12, 12, '#ffd59a'], [12, -12, '#a8c8ff'], [-12, 12, '#a8c8ff']],
    build(b) {
      const H = 30;
      b.wallX(-H, -H, H, 7, 1, 'metal', [[0, 4.5]], 0x6b7280);
      b.wallX(H, -H, H, 7, 1, 'metal', [[0, 4.5]], 0x6b7280);
      b.wallZ(-H, -H, H, 7, 1, 'metal', [[0, 4.5]], 0x6b7280);
      b.wallZ(H, -H, H, 7, 1, 'metal', [[0, 4.5]], 0x6b7280);
      for (const z of [-17, -8, 8, 17]) { b.box(-11, z, 11, 1.4, 3.2, 'wood'); b.box(11, z, 11, 1.4, 3.2, 'wood'); }
      b.building(-22, -22, 8, 7, 3.2, 'brick', { e: 1 });
      b.building(22, 22, 8, 7, 3.2, 'brick', { w: 1 });
      b.container(22, -23, true, 0x9a3b2a); b.container(-22, 23, true, 0x2a5a9a);
      [[0, -3, 2], [0, 3, 1], [-4, 0, 1], [4, 0, 2], [-20, -12, 1], [20, 12, 1], [-6, -24, 2], [6, 24, 2], [-25, 10, 1], [25, -10, 1], [14, -3, 1], [-14, 3, 1]]
        .forEach(([x, z, s]) => b.crate(x, z, 1.3, s));
    },
  },
};

// Training range (only used by the Training Range mode — not in the map picker)
MAPS.range = {
  id: 'range', name: 'Training Range', desc: 'Outdoor firing range with three targets.',
  half: 12, bounds: 64, ground: 'concrete', groundTile: 4,
  sky: { top: '#3f83d6', bottom: '#dfe8ee' }, fog: { color: '#d6e2ea', near: 70, far: 220 },
  sun: { color: '#fff4e0', intensity: 2.4, dir: [-0.4, 1, 0.6] }, hemi: { sky: '#cfe2ff', ground: '#8a8170', intensity: 1.1 },
  teamSpawns: { IDF: [{ x: 0, z: 2.5, h: N }], PLO: [{ x: 0, z: 2.5, h: N }] },
  zombieSpawns: [],
  // distance = metres from the firing line (z = 0) to the target
  targets: [{ x: -3.2, dist: 10 }, { x: 0.4, dist: 25 }, { x: 3.6, dist: 50 }],
  build(b) {
    b.wallZ(-11, -62, 9, 3.2, 0.6, 'concrete');
    b.wallZ(11, -62, 9, 3.2, 0.6, 'concrete');
    b.wallX(9, -11, 11, 3.2, 0.6, 'concrete');
    b.box(0, -60, 22, 3, 4.2, 'sandbag');          // backstop berm
    b.box(0, -0.9, 9, 0.5, 0.8, 'wood');           // firing-line bench
    b.box(-7.5, -0.9, 4, 0.5, 0.8, 'wood');
    b.box(7.5, -0.9, 4, 0.5, 0.8, 'wood');
    b.box(-10.2, -5, 0.6, 0.6, 2.6, 'wood'); b.box(10.2, -5, 0.6, 0.6, 2.6, 'wood');
    b.rocksRing(80, 22, '#9a8f7a');
  },
};

export const MAP_LIST = ['outpost', 'village', 'warehouse'];

// ------------------------------------------------------------------
function uvBox(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (!tile) return g;
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
  }
  return g;
}

const MAT_DEF = {
  brick: { tex: 'brick', tile: 2.6, rough: 0.9 },
  concrete: { tex: 'concrete', tile: 4, rough: 0.95 },
  sandbag: { tex: 'sandbag', tile: 1.6, rough: 1 },
  wood: { tex: 'wood', tile: 2, rough: 0.8 },
  crate: { tex: 'crate', tile: 0, rough: 0.85 },
  metal: { tex: 'metal', tile: 3, rough: 0.55, metal: 0.4 },
  hedge: { tex: 'hedge', tile: 2, rough: 1 },
};

export function buildMap(id, scene) {
  const def = MAPS[id];
  const group = new THREE.Group();
  const colliders = [];
  const geoByMat = {};
  const tinted = []; // separate meshes for tinted boxes (containers, walls with colour)

  const add = (mat, geo, x, y, z) => { geo.translate(x, y, z); (geoByMat[mat] = geoByMat[mat] || []).push(geo); };
  const collide = (x, y, z, w, h, d) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h, minZ: z - d / 2, maxZ: z + d / 2 });

  const b = {
    box(x, z, w, d, h, mat, y = 0, tint) {
      const m = MAT_DEF[mat];
      const g = uvBox(w, h, d, m.tile);
      if (tint) { g.translate(x, y + h / 2, z); tinted.push({ g, mat, tint }); }
      else add(mat, g, x, y + h / 2, z);
      collide(x, y, z, w, h, d);
    },
    wallX(z, x1, x2, h, t, mat, gaps = [], tint) {
      const segs = splitSegments(x1, x2, gaps);
      for (const [a, c] of segs) b.box((a + c) / 2, z, c - a + (a === x1 || c === x2 ? t : 0), t, h, mat, 0, tint);
    },
    wallZ(x, z1, z2, h, t, mat, gaps = [], tint) {
      const segs = splitSegments(z1, z2, gaps);
      for (const [a, c] of segs) b.box(x, (a + c) / 2, t, c - a, h, mat, 0, tint);
    },
    building(cx, cz, w, d, h, mat, doors = {}, roofColor) {
      const t = 0.35, door = 1.8;
      const x1 = cx - w / 2, x2 = cx + w / 2, z1 = cz - d / 2, z2 = cz + d / 2;
      b.wallX(z1, x1, x2, h, t, mat, doors.n ? [[cx, door]] : []);
      b.wallX(z2, x1, x2, h, t, mat, doors.s ? [[cx, door]] : []);
      b.wallZ(x1, z1 + t / 2, z2 - t / 2, h, t, mat, doors.w ? [[cz, door]] : []);
      b.wallZ(x2, z1 + t / 2, z2 - t / 2, h, t, mat, doors.e ? [[cz, door]] : []);
      // window ledges for flavour
      b.decor(new THREE.BoxGeometry(w + 0.2, 0.18, d + 0.2), 0x6d6a66, cx, h + 0.09, cz);
      if (roofColor) {
        const roof = new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.2, 4, 1);
        roof.rotateY(Math.PI / 4); roof.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
        b.decor(roof, roofColor, cx, h + 1.25, cz, true);
        collide(cx, h, cz, w, 0.3, d); // ceiling
      }
    },
    crate(x, z, s = 1.2, stack = 1) { for (let i = 0; i < stack; i++) b.box(x, z, s, s, s, 'crate', i * s); },
    container(x, z, alongX, color) { const L = 6.1, Wd = 2.45; b.box(x, z, alongX ? L : Wd, alongX ? Wd : L, 2.6, 'metal', 0, color); },
    fenceX(x1, x2, z, mat) { b.box((x1 + x2) / 2, z, x2 - x1, 0.18, 1.05, mat); },
    fenceZ(x, z1, z2, mat) { b.box(x, (z1 + z2) / 2, 0.18, z2 - z1, 1.05, mat); },
    tree(x, z, s = 1) {
      b.box(x, z, 0.45 * s, 0.45 * s, 2.6 * s, 'wood');
      const f = new THREE.IcosahedronGeometry(1.7 * s, 0);
      b.decor(f, 0x3f6e2b, x, 3.4 * s, z, true);
      const f2 = new THREE.IcosahedronGeometry(1.2 * s, 0);
      b.decor(f2, 0x4f8a34, x + 0.4, 4.4 * s, z - 0.3, true);
    },
    decorGeo: [],
    decor(geo, color, x, y, z, flat) { geo.translate(x, y, z); b.decorGeo.push({ geo, color, flat }); },
    rocksRing(r, n, color, trees) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.sin(i * 7.3) * 0.1;
        const rr = r + (Math.sin(i * 3.7) * 0.5 + 0.5) * 10;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        if (trees && i % 2) { const f = new THREE.ConeGeometry(2.2, 7, 6); b.decor(f, 0x2c4a22, x, 3.5, z, true); continue; }
        const g = new THREE.DodecahedronGeometry(2 + (i % 4), 0); g.scale(1.4, 0.7 + (i % 3) * 0.25, 1.2);
        b.decor(g, color, x, 0.6, z, true);
      }
    },
  };

  def.build(b);

  // Merge static geometry per material
  for (const [mat, geos] of Object.entries(geoByMat)) {
    const md = MAT_DEF[mat];
    const m = new THREE.MeshStandardMaterial({ map: TEX[md.tex], roughness: md.rough, metalness: md.metal || 0 });
    const mesh = new THREE.Mesh(mergeGeometries(geos), m);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const t of tinted) {
    const md = MAT_DEF[t.mat];
    const mesh = new THREE.Mesh(t.g, new THREE.MeshStandardMaterial({ map: TEX[md.tex], color: t.tint, roughness: md.rough, metalness: md.metal || 0 }));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  // Decorations (no collision): merge by colour
  const byColor = {};
  for (const d of b.decorGeo) {
    const key = d.color + (d.flat ? 'f' : '');
    const g = d.geo.index ? d.geo.toNonIndexed() : d.geo;
    g.deleteAttribute('uv');
    (byColor[key] = byColor[key] || { color: d.color, flat: d.flat, geos: [] }).geos.push(g);
  }
  for (const v of Object.values(byColor)) {
    const mesh = new THREE.Mesh(mergeGeometries(v.geos), new THREE.MeshStandardMaterial({ color: v.color, flatShading: !!v.flat, roughness: 0.95 }));
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Ground
  const gsize = def.bounds * 2 + 160;
  const gtex = TEX[def.ground].clone();
  gtex.needsUpdate = true;
  gtex.repeat.set(gsize / def.groundTile, gsize / def.groundTile);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(gsize, gsize), new THREE.MeshStandardMaterial({ map: gtex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Sky dome (gradient shader)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(def.sky.top) }, bottom: { value: new THREE.Color(def.sky.bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.08,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(h,0.8)),1.0); }',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(350, 24, 12), skyMat);
  sky.renderOrder = -1;
  group.add(sky);

  // Lights
  const hemi = new THREE.HemisphereLight(def.hemi.sky, def.hemi.ground, def.hemi.intensity);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(def.sun.color, def.sun.intensity);
  const sd = new THREE.Vector3(...def.sun.dir).normalize();
  sun.position.copy(sd).multiplyScalar(80);
  sun.castShadow = true;
  const sc = sun.shadow.camera; const R = def.bounds + 4;
  sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = 220;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  group.add(sun); group.add(sun.target);
  for (const [x, z, c] of def.lamps || []) {
    const pl = new THREE.PointLight(c, 40, 26, 1.6);
    pl.position.set(x, 5.5, z);
    group.add(pl);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: c }));
    bulb.position.copy(pl.position); group.add(bulb);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5.5, 6), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    pole.position.set(x, 2.75, z); group.add(pole);
  }

  scene.add(group);
  scene.fog = new THREE.Fog(def.fog.color, def.fog.near, def.fog.far);

  return {
    def, group, colliders, sun,
    bounds: def.bounds,
    setShadowQuality(q) {
      const s = q === 'low' ? 0 : q === 'medium' ? 1024 : 2048;
      sun.castShadow = s > 0;
      if (s) { sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    },
  };
}

function splitSegments(a, c, gaps) {
  let segs = [[a, c]];
  for (const [gc, gw] of gaps) {
    const g1 = gc - gw / 2, g2 = gc + gw / 2, next = [];
    for (const [s, e] of segs) {
      if (g2 <= s || g1 >= e) { next.push([s, e]); continue; }
      if (g1 > s) next.push([s, g1]);
      if (g2 < e) next.push([g2, e]);
    }
    segs = next;
  }
  return segs.filter(([s, e]) => e - s > 0.05);
}

// ------------------------------------------------------------------
// Navigation grid + flow field (used by zombies and squad bots)
export class NavGrid {
  constructor(bounds, colliders, cell = 1) {
    this.cell = cell; this.b = bounds;
    this.n = Math.ceil((bounds * 2) / cell);
    const n = this.n;
    this.blocked = new Uint8Array(n * n);
    this.dist = new Float32Array(n * n).fill(Infinity);
    this.queue = new Int32Array(n * n);
    const pad = 0.3;
    for (const c of colliders) {
      if (c.maxY < 0.55 || c.minY > 1.6) continue;
      const i1 = this.ix(c.minX - pad), i2 = this.ix(c.maxX + pad), j1 = this.ix(c.minZ - pad), j2 = this.ix(c.maxZ + pad);
      for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) {
        const cx = this.cx(i), cz = this.cx(j);
        if (cx + cell / 2 > c.minX - pad && cx - cell / 2 < c.maxX + pad && cz + cell / 2 > c.minZ - pad && cz - cell / 2 < c.maxZ + pad) {
          // only block if collider covers most of the cell centre area
          if (cx > c.minX - pad && cx < c.maxX + pad && cz > c.minZ - pad && cz < c.maxZ + pad) this.blocked[j * n + i] = 1;
        }
      }
    }
  }
  ix(x) { return Math.max(0, Math.min(this.n - 1, Math.floor((x + this.b) / this.cell))); }
  cx(i) { return -this.b + (i + 0.5) * this.cell; }

  // Breadth-first flow field towards (tx,tz). Pass your own Float32Array to keep several fields.
  compute(tx, tz, dist = this.dist) {
    const n = this.n, q = this.queue, bl = this.blocked;
    dist.fill(Infinity);
    let start = this.ix(tz) * n + this.ix(tx);
    if (bl[start]) { // find nearest open cell
      let best = -1, bd = 1e9;
      const si = start % n, sj = (start / n) | 0;
      for (let r = 1; r < 6 && best < 0; r++) for (let j = sj - r; j <= sj + r; j++) for (let i = si - r; i <= si + r; i++) {
        if (i < 0 || j < 0 || i >= n || j >= n || bl[j * n + i]) continue;
        const d = (i - si) ** 2 + (j - sj) ** 2; if (d < bd) { bd = d; best = j * n + i; }
      }
      if (best >= 0) start = best;
    }
    let head = 0, tail = 0;
    dist[start] = 0; q[tail++] = start;
    while (head < tail) {
      const c = q[head++], i = c % n, j = (c / n) | 0, d = dist[c] + 1;
      if (i > 0 && !bl[c - 1] && dist[c - 1] > d) { dist[c - 1] = d; q[tail++] = c - 1; }
      if (i < n - 1 && !bl[c + 1] && dist[c + 1] > d) { dist[c + 1] = d; q[tail++] = c + 1; }
      if (j > 0 && !bl[c - n] && dist[c - n] > d) { dist[c - n] = d; q[tail++] = c - n; }
      if (j < n - 1 && !bl[c + n] && dist[c + n] > d) { dist[c + n] = d; q[tail++] = c + n; }
    }
  }

  // Writes a unit direction into out (x,z). Returns false when no path.
  dirAt(x, z, out, dist = this.dist) {
    const n = this.n, i = this.ix(x), j = this.ix(z);
    let best = dist[j * n + i], bi = -1, bj = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
      if (di && dj && (this.blocked[j * n + ii] || this.blocked[jj * n + i])) continue; // no corner cutting
      const d = dist[jj * n + ii] + (di && dj ? 0.41 : 0);
      if (d < best) { best = d; bi = ii; bj = jj; }
    }
    if (bi < 0) return false;
    const dx = this.cx(bi) - x, dz = this.cx(bj) - z, l = Math.hypot(dx, dz) || 1;
    out.x = dx / l; out.z = dz / l;
    return true;
  }

  isOpen(x, z) { return !this.blocked[this.ix(z) * this.n + this.ix(x)]; }

  // Patrol points for PvP bots: an even spread over the playable area plus both spawns,
  // each with its own pre-computed flow field.
  buildWaypoints(def) {
    const H = def.half * 0.82, pts = [];
    const steps = def.half > 40 ? 4 : 3;
    for (let a = 0; a <= steps; a++) for (let b = 0; b <= steps; b++) {
      let x = -H + (2 * H * a) / steps, z = -H + (2 * H * b) / steps;
      for (let r = 0; r < 6 && !this.isOpen(x, z); r++) { x += (Math.random() - 0.5) * 4; z += (Math.random() - 0.5) * 4; }
      if (this.isOpen(x, z)) pts.push({ x, z });
    }
    for (const t of Object.values(def.teamSpawns)) { const s = t[(t.length / 2) | 0]; pts.push({ x: s.x, z: s.z, spawn: true }); }
    for (const p of pts) { p.field = new Float32Array(this.n * this.n); this.compute(p.x, p.z, p.field); }
    this.waypoints = pts;
    return pts;
  }
}
