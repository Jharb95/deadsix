// Maps built from the Quaternius MegaKits (CC0):
//  * Downtown — city intersection ringed by tall brick buildings (Downtown City MegaKit)
//  * Lab Zeta — indoor sci-fi research lab on a 4 m grid (Modular Sci-Fi MegaKit)
// Their models load only when you deploy on them (see loadKit in props.js).
import { propBox } from './props.js';

const E = -Math.PI / 2, W = Math.PI / 2, N = 0, S = Math.PI;
function lineSpawns(x0, z0, dx, dz, n, h) {
  const a = []; for (let i = 0; i < n; i++) a.push({ x: x0 + dx * (i - (n - 1) / 2), z: z0 + dz * (i - (n - 1) / 2), h }); return a;
}

// ------------------------------------------------------------------ Downtown
const SY = 0.15; // sidewalks / blocks sit 15 cm above the road
const P = 35;    // inside face of the ring of tall buildings

// Put a big facade building against one edge of the map so its front faces inward.
// side: 'n' | 's' | 'e' | 'w'; a0 = where along that edge the building starts
function facade(b, piece, side, a0) {
  const name = 'downtown/' + piece, bx = propBox(name);
  if (!bx) return 0;
  const minX = bx.min.x, maxX = bx.max.x, w = maxX - minX;
  if (side === 'n') b.prop(name, a0 - minX, -P, 0, { y: SY, solid: true });
  else if (side === 's') b.prop(name, a0 + maxX, P, Math.PI, { y: SY, solid: true });
  else if (side === 'e') b.prop(name, P, a0 - minX, -Math.PI / 2, { y: SY, solid: true });
  else b.prop(name, -P, a0 + maxX, Math.PI / 2, { y: SY, solid: true });
  return w;
}

function buildDowntown(b) {
  const D = 'downtown/';
  // streets: a 4-lane crossroads; roads run out to the edges
  b.prop(D + 'Street_4WayIntersection', 0, 0, 0, { y: SY });
  for (let k = 0; k < 5; k++) {
    const c = 12.33 + 3 + 6 * k;
    for (const sg of [-1, 1]) {
      b.prop(D + 'Street_4Lane', sg * c, 0, 0, { y: SY });
      b.prop(D + 'Street_4Lane', 0, sg * c, Math.PI / 2, { y: SY });
    }
  }
  // raised blocks: sidewalk tiles you can stand on
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.solid(sx * 25.5, sz * 25.5, 39, 39, SY);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
      const x = 10.5 + i * 3, z = 10.5 + j * 3;
      if (x < 12.33 + 1.5 && z < 12.33 + 1.5) continue; // inside the intersection piece
      b.prop(D + 'Sidewalk_NoCurb_3m', sx * x, sz * z, 0, { y: SY - 0.01, back: true });
    }
  }
  // the ring of tall buildings (they are also the map's walls)
  // north
  let a = -36.5; a += facade(b, 'Building_Medium_2_001', 'n', a); facade(b, 'Building_Small_1', 'n', a);
  facade(b, 'Building_Large_2', 'n', 14.36);
  // south
  a = 36.5; facade(b, 'Building_Small_1', 's', a - 12.46); facade(b, 'Building_Medium_2_001', 's', a - 12.46 - 15.06);
  facade(b, 'Building_Large_2', 's', -35);
  // east
  facade(b, 'Building_Large_2', 'e', -35);
  a = 9.2; a += facade(b, 'Building_Small_1', 'e', a); facade(b, 'Building_Medium_2_001', 'e', a);
  // west
  a = -36.5; a += facade(b, 'Building_Medium_2_001', 'w', a); facade(b, 'Building_Small_1', 'w', a);
  facade(b, 'Building_Large_2', 'w', 14.36);
  // dead-end alleys behind the gaps, closed off with a brick wall
  b.box(11.7, -P - 2.5, 5.4, 0.6, 6, 'redbrick');
  b.box(-11.7, P + 2.5, 5.4, 0.6, 6, 'redbrick');
  b.box(P + 2.5, -11.7, 0.6, 5.4, 6, 'redbrick');
  b.box(-P - 2.5, 11.7, 0.6, 5.4, 6, 'redbrick');

  // shops you can go into (broken windows for the zombies)
  b.building(21, -21.5, 12, 10, 4.2, 'redbrick', { s: 1, w: 1 });
  b.building(-21.5, -21, 10, 12, 4.2, 'redbrick', { e: 1, s: 1 });
  b.building(-21, 21.5, 12, 10, 4.2, 'redbrick', { n: 1, e: 1 });
  b.building(21.5, 21, 10, 12, 4.2, 'redbrick', { n: 1, w: 1 });

  const y = (x, z) => (Math.abs(x) > 6 && Math.abs(z) > 6 ? SY : 0);
  const put = (list) => { for (const [n, x, z, r, o] of list) b.prop(n, x, z, r || 0, Object.assign({ y: y(x, z) }, o || {})); };
  // intersection: traffic lights, bollards, planters
  put([['TrafficLight_2', 7.6, 7.6, 0], ['TrafficLight_2', 7.6, -7.6, Math.PI / 2], ['TrafficLight_2', -7.6, -7.6, Math.PI], ['TrafficLight_2', -7.6, 7.6, -Math.PI / 2]]);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    put([[D + 'Prop_Bollard', sx * 10.6, sz * 7.2], [D + 'Prop_Bollard', sx * 12, sz * 7.2], [D + 'Prop_Bollard', sx * 7.2, sz * 10.6], [D + 'Prop_Bollard', sx * 7.2, sz * 12]]);
    put([[D + 'Prop_Planter_Single', sx * 16, sz * 11, 0, { solid: true }], [D + 'Prop_Planter_Single', sx * 11, sz * 16, 0, { solid: true }]]);
  }
  // street lights along the sidewalks (4 of them really light up, see lamps)
  put([['StreetLights', -18, -7.6, 0], ['StreetLights', 30, -7.6, 0], ['StreetLights', 18, 7.6, Math.PI], ['StreetLights', -30, 7.6, Math.PI],
    ['StreetLights', 7.6, -18, -Math.PI / 2], ['StreetLights', 7.6, 30, -Math.PI / 2], ['StreetLights', -7.6, 18, Math.PI / 2], ['StreetLights', -7.6, -30, Math.PI / 2]]);
  // wrecks and cover in the roads
  put([['Container_Red', -20, 2.4, 0.22], ['Container_Green', 2.2, 21, Math.PI / 2 - 0.16], ['Container_Green', 21, -2.6, -0.12], ['Container_Red', -2.4, -20.5, Math.PI / 2 + 0.2],
    ['TrafficBarrier_1', 4, 3.6, 0.5], ['TrafficBarrier_2', -3.8, -3.4, 0.4], ['PlasticBarrier', 10.5, 3.2, Math.PI / 2], ['PlasticBarrier', -10.5, -3.2, Math.PI / 2],
    ['PlasticBarrier', 3, -10.5, 0], ['PlasticBarrier', -3, 10.5, 0],
    ['TrafficCone_1', 6.5, -1.5], ['TrafficCone_2', 7, 0.6], ['TrafficCone_1', -6.6, 1.4], ['TrafficCone_2', 1, 6.8], ['TrafficCone_1', -1.2, -6.7],
    [D + 'Prop_ManholeCover', 16, 2.5], [D + 'Prop_ManholeCover', -2.5, 26], [D + 'Prop_ManholeCover', -27, -2], [D + 'Prop_ManholeCover', 3, -29],
    [D + 'Prop_Drain', 20, 5.6], [D + 'Prop_Drain', -24, -5.6], [D + 'Prop_Drain', 5.6, -24], [D + 'Prop_Drain', -5.6, 24]]);
  // barricades where the roads leave the map (gaps let the dead through)
  put([['Container_Green', -33.5, -3.2, Math.PI / 2], ['TrafficBarrier_1', -33, 4.6, Math.PI / 2], ['Container_Red', 33.5, 3.2, Math.PI / 2], ['TrafficBarrier_2', 33, -4.6, -Math.PI / 2],
    ['Container_Red', 3.2, -33.5, 0], ['TrafficBarrier_1', -4.6, -33, 0], ['Container_Green', -3.2, 33.5, 0], ['TrafficBarrier_2', 4.6, 33, Math.PI]]);
  // sidewalk clutter
  put([['FireHydrant', -14, -7.4, Math.PI], ['FireHydrant', 14, 7.4], ['FireHydrant', 7.4, -14, -Math.PI / 2], ['FireHydrant', -7.4, 14, Math.PI / 2],
    ['Couch', 12.8, -14.6, 0.4], ['Couch', -13.5, 13.4, -2.6], [D + 'Sidewalk_Planter', -27, -10.2], [D + 'Sidewalk_Planter', 27, 10.2], [D + 'Sidewalk_Planter', 10.2, 27, Math.PI / 2], [D + 'Sidewalk_Planter', -10.2, -27, Math.PI / 2],
    ['TrashBag_1', 12.6, -32.5], ['TrashBag_2', 11, -33.4, 1], ['TrashBag_1', -12.3, 32.6], ['TrashBag_2', 32.6, 12.2, 2], ['TrashBag_1', -32.5, -11.4],
    ['Barrel', 10.4, -31.6], ['Barrel', -10.6, 31.5], ['Barrel', 31.4, 10.5], ['Barrel', -31.5, -10.4],
    ['Barrel', 27.4, -14.6], ['Barrel', 28.1, -14, 1], ['Wheels_Stack', -27.6, 14.8], ['Pallet', 14.4, 28, 0.3], ['Pallet_Broken', -14.6, -28.2, 1.4],
    ['Chest', 23.5, -24.2, 0.3], ['Chest', -23.5, 24.4, 2.2], ['CinderBlock', 15.2, -16.1], ['CinderBlock', -15.8, 16.3, 1],
    ['Blood_1', 2, 4, 0.5], ['Blood_2', -16, -1.5, 1.4], ['Blood_3', 1.5, -15], ['Blood_2', 24, 1.6, 2.5], ['Blood_1', -1.6, 27, 3.1], ['Blood_3', 19, 15, 0.9]]);
}

export const DOWNTOWN = {
  id: 'downtown', name: 'Downtown', desc: 'Four-lane crossroads between tall brick buildings. Long sightlines, shops to fight in.',
  kits: ['downtown'],
  half: 35, bounds: 40, ground: 'concrete', groundTile: 5, groundY: -0.03,
  sky: { top: '#3a4766', bottom: '#f0a46a' }, fog: { color: '#c79a7c', near: 45, far: 170 },
  sun: { color: '#ffc28a', intensity: 2.3, dir: [0.75, 0.55, 0.3] }, hemi: { sky: '#aab9d8', ground: '#5a4a3c', intensity: 0.95 },
  teamSpawns: { IDF: lineSpawns(-30, 0, 0, 2.2, 6, E), PLO: lineSpawns(30, 0, 0, 2.2, 6, W) },
  zombieSpawns: [[0, -38.5], [0, 38.5], [-38.5, 0], [38.5, 0], [11.7, -36], [-11.7, 36], [36, -11.7], [-36, 11.7]],
  lamps: [[-18, -5.1, '#ffcf8a', 6.2, true], [18, 5.1, '#ffcf8a', 6.2, true], [5.1, -18, '#ffcf8a', 6.2, true], [-5.1, 18, '#ffcf8a', 6.2, true]],
  envIntensity: 0.35,
  build: buildDowntown,
};

// ------------------------------------------------------------------ Lab Zeta
// '#' = solid rock, '.' = lab floor, 'c' = sealed side room (zombies crawl out through the vent windows)
const LAB = `
#################
#cc#.........#cc#
#cc#.##.#.##.#cc#
##.#.##...##.#.##
#......#.#......#
#.###..#.#..###.#
#.#c#.......#c#.#
#.....##.##.....#
##.##.#...#.##.##
#.....##.##.....#
#.#c#.......#c#.#
#.###..#.#..###.#
#......#.#......#
##.#.##...##.#.##
#cc#.##.#.##.#cc#
#cc#.........#cc#
#################`.trim().split('\n');
const CELL = 4, LN = LAB.length, HALF_LAB = (LN * CELL) / 2;
const cx = (c) => c * CELL - HALF_LAB + CELL / 2;
const at = (r, c) => (r < 0 || c < 0 || r >= LN || c >= LN ? '#' : LAB[r][c]);
const hash = (r, c) => ((r * 73856093) ^ (c * 19349663)) >>> 0;

function buildLab(b) {
  const K = 'scifi/';
  const WH = 5; // wall height
  // side: dir from the cell to its neighbour; rot turns the kit's -X wall to face that way
  const SIDES = [[0, -1, 0, -1, 0], [0, 1, Math.PI, 1, 0], [-1, 0, -Math.PI / 2, 0, -1], [1, 0, Math.PI / 2, 0, 1]];
  // SIDES entries: [dr, dc, rot, nx(dir x), nz(dir z)] with dc -> x, dr -> z
  const sides = [
    { dr: 0, dc: -1, rot: 0 },            // west
    { dr: 0, dc: 1, rot: Math.PI },       // east
    { dr: -1, dc: 0, rot: -Math.PI / 2 }, // north
    { dr: 1, dc: 0, rot: Math.PI / 2 },   // south
  ];
  void SIDES;
  for (let r = 0; r < LN; r++) for (let c = 0; c < LN; c++) {
    const t = at(r, c);
    if (t === '#') continue;
    const x = cx(c), z = cx(r), h = hash(r, c);
    const closet = t === 'c';
    const roomy = sides.filter((s) => at(r + s.dr, c + s.dc) !== '#').length >= 3;
    // floor + ceiling
    const floors = closet ? ['Platform_Simple'] : roomy ? ['Platform_Squares', 'Platform_DarkPlates', 'Platform_Squares'] : ['Platform_Metal2', 'Platform_CenterPlate'];
    b.prop(K + floors[h % floors.length], x, z, (h % 4) * Math.PI / 2);
    b.prop(K + 'Platform_Simple', x, z, 0, { y: WH, flip: true, noShadow: true });
    for (const s of sides) {
      const n = at(r + s.dr, c + s.dc);
      const ex = x + s.dc * CELL / 2, ez = z + s.dr * CELL / 2; // middle of this edge
      const nx = -s.dc, nz = -s.dr; // wall faces back into this cell
      const alongX = s.dr !== 0;
      if (n === '#') {
        // solid wall: a few looks, all 5 m tall
        const k = (h >> (s.dr + 2 * s.dc + 3)) % 6;
        const look = k < 2 ? 'WallBand_Straight' : k < 4 ? 'WallAstra_Straight' : k < 5 ? 'WallWindow_Straight' : 'WallAstra_Straight_Window';
        b.prop(K + look, x, z, s.rot);
        b.prop(K + (k % 3 === 0 ? 'TopCables_Straight' : k % 3 === 1 ? 'TopPlastic_Straight' : 'TopSimple_Straight'), x, z, s.rot, { noShadow: true });
        const inset = look.startsWith('WallAstra') ? 0.5 : 0.25;
        // collision from just behind the edge to the face of the wall
        const t0 = 0.3, th = t0 + inset, mid = -t0 / 2 + inset / 2;
        b.solid(ex + nx * mid, ez + nz * mid, alongX ? CELL + 0.6 : th, alongX ? th : CELL + 0.6, WH);
        if (look === 'WallBand_Straight') b.wallSpots.push({ x: ex + nx * 0.02, z: ez + nz * 0.02, nx, nz });
      } else if ((n === 'c') !== closet) {
        // vent window between a sealed room and the lab: low sill the dead climb over
        if (!closet) {
          b.prop(K + 'ShortWall_MetalPlates_Straight', x, z, s.rot);
          b.prop(K + 'ShortWall_MetalPlates_Straight', x + s.dc * CELL, z + s.dr * CELL, s.rot + Math.PI);
          b.prop(K + 'TopSimple_Straight', x, z, s.rot, { noShadow: true });
          b.prop(K + 'TopSimple_Straight', x + s.dc * CELL, z + s.dr * CELL, s.rot + Math.PI, { noShadow: true });
          b.solid(ex, ez, alongX ? CELL + 0.6 : 0.4, alongX ? 0.4 : CELL + 0.6, 1.0, 0, { vault: 1.0 });
          b.solid(ex, ez, alongX ? CELL + 0.6 : 0.4, alongX ? 0.4 : CELL + 0.6, WH - 3, 3);
          b.windows.push({ x: ex, z: ez, alongX, sill: 1.0 });
        }
      }
    }
    if (closet) {
      b.prop(K + 'Prop_Vent_Big', x, z, (h % 2) * Math.PI / 2, { y: 0.01 });
    }
  }
  // sealed rooms are where the dead come from
  for (let r = 0; r < LN; r++) for (let c = 0; c < LN; c++) {
    if (at(r, c) !== 'c' || at(r - 1, c) === 'c' || at(r, c - 1) === 'c') continue;
    let w = 1, d = 1; while (at(r, c + w) === 'c') w++; while (at(r + d, c) === 'c') d++;
    // shrunk well inside the wall trim so nobody spawns half inside a wall
    b.interiors.push({ x: cx(c) + (w - 1) * CELL / 2, z: cx(r) + (d - 1) * CELL / 2, w: w * CELL - 2.2, d: d * CELL - 2.2 });
  }
  // columns hide the seams where walls meet
  for (let r = 0; r <= LN; r++) for (let c = 0; c <= LN; c++) {
    const q = [at(r - 1, c - 1), at(r - 1, c), at(r, c - 1), at(r, c)].map((v) => v === '#');
    const solid = q.filter(Boolean).length;
    if (!solid || solid === 4) continue;
    if (solid === 2 && ((q[0] && q[1]) || (q[2] && q[3]) || (q[0] && q[2]) || (q[1] && q[3]))) continue; // straight wall
    const x = c * CELL - HALF_LAB, z = r * CELL - HALF_LAB;
    b.prop(K + 'Column_Simple', x, z, 0);
    b.solid(x, z, 0.6, 0.6, WH);
  }
  // the hub
  b.prop(K + 'Platform_Round1', 0, 0, 0, { y: 0.01 });
  b.prop(K + 'Decal_Logo', 0, 0, 0, { y: 0.16 });
  // lab clutter, placed by grid cell (row, col) + offset
  const put = (n, r, c, ox, oz, rot = 0, y = 0, solid = true) => {
    if (at(r, c) === '#') return;
    b.prop(K + n, cx(c) + ox, cx(r) + oz, rot, { y, solid });
  };
  put('Prop_Crate4', 4, 1, -1.1, -1.1, 0.3, 0.56); put('Prop_Crate3', 4, 1, 0.2, -1.3, 0.8, 0.5);
  put('Prop_Crate4', 12, 15, 1.1, 1.1, -0.3, 0.56); put('Prop_Crate3', 12, 15, -0.2, 1.3, 0.4, 0.5);
  put('Prop_Crate4', 4, 15, 1.1, -1.1, 1.1, 0.56); put('Prop_Crate4', 12, 1, -1.1, 1.1, 0.6, 0.56);
  put('Prop_Barrel_Large', 1, 4, -1.3, -1.3); put('Prop_Barrel_Large', 1, 4, -0.6, -1.4); put('Prop_Barrel_Large', 15, 12, 1.3, 1.3); put('Prop_Barrel_Large', 15, 12, 0.6, 1.4);
  put('Prop_Chest', 7, 1, -1.2, 0, Math.PI / 2); put('Prop_Chest', 9, 15, 1.2, 0, -Math.PI / 2);
  put('Prop_Computer', 1, 8, 0, -1.4, 0); put('Prop_Computer', 15, 8, 0, 1.4, Math.PI);
  put('Prop_Computer', 4, 8, 0, -1.4, 0); put('Prop_Computer', 12, 8, 0, 1.4, Math.PI);
  put('Prop_Fan_Small', 5, 5, 0.6, 0.6, 0, 0, false); put('Prop_Fan_Small', 11, 11, -0.6, -0.6, 0, 0, false);
  put('Prop_Crate4', 6, 6, 1.2, -1.2, 0.2, 0.56); put('Prop_Crate4', 10, 10, -1.2, 1.2, 0.9, 0.56);
  for (const [r, c] of [[4, 4], [4, 12], [12, 4], [12, 12], [1, 6], [1, 10], [15, 6], [15, 10], [7, 3], [9, 13]]) put('Prop_Light_Floor', r, c, 0, 0, (r + c) % 2 ? 0 : Math.PI / 2, 0, false);
}

export const LAB_ZETA = {
  id: 'lab', name: 'Lab Zeta', desc: 'Sealed sci-fi research lab. Tight corridors, a central hub, and vents the dead crawl out of.',
  kits: ['scifi'],
  half: HALF_LAB - 2, bounds: HALF_LAB + 2, ground: 'metal', groundTile: 4, groundY: -0.03,
  sky: { top: '#03050b', bottom: '#0c1626' }, fog: { color: '#0b1018', near: 22, far: 75 },
  sun: { color: '#cfe0ff', intensity: 0.9, dir: [0.3, 1, 0.2] }, hemi: { sky: '#a9c4ff', ground: '#262a36', intensity: 0.85 },
  noSunShadow: true,
  // corridors either side of the west and east wings
  teamSpawns: { IDF: [-28, -24, -20].flatMap((x) => [{ x, z: -4, h: E }, { x, z: 4, h: E }]), PLO: [28, 24, 20].flatMap((x) => [{ x, z: -4, h: W }, { x, z: 4, h: W }]) },
  zombieSpawns: [[-26, -26], [26, -26], [-26, 26], [26, 26], [-20, -8], [20, -8], [-20, 8], [20, 8]],
  lamps: [[0, 0, '#8fd8ff', 4.3, true], [-22, -18, '#7fb0ff', 4.3, true], [18, 18, '#7fb0ff', 4.3, true], [18, -18, '#ff8a6a', 4.3, true], [-22, 18, '#ff8a6a', 4.3, true], [0, -30, '#8fd8ff', 4.3, true], [0, 30, '#8fd8ff', 4.3, true]],
  envIntensity: 0.45,
  build: buildLab,
};
