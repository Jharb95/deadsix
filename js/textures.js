// Textures: real image files from /assets plus procedural canvas textures
import * as THREE from 'three';
import { WEAPON_SKINS } from './config.js';

export const TEX = {};
const IMAGE_TEXTURES = {
  brick: 'assets/textures/brick.jpg',
  wood: 'assets/textures/wood.jpg',
  grass: 'assets/textures/grass.jpg',
  floor: 'assets/textures/floor.jpg',
  crate: 'assets/textures/crate.gif',
  redbrick: 'assets/textures/redbrick.jpg', // Quaternius Downtown City MegaKit (CC0)
};

function prep(t) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function loadImageTextures(onItem) {
  const loader = new THREE.TextureLoader();
  return Promise.all(Object.entries(IMAGE_TEXTURES).map(([k, url]) => new Promise((res) => {
    loader.load(url, (t) => { TEX[k] = prep(t); onItem && onItem(); res(); }, undefined, () => {
      // Missing file? fall back to a flat grey texture so the game still runs
      TEX[k] = canvasTex(8, 8, (g) => { g.fillStyle = '#888'; g.fillRect(0, 0, 8, 8); });
      onItem && onItem(); res();
    });
  })));
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  return prep(new THREE.CanvasTexture(c));
}

// Seeded random so procedural textures look the same every load
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function speckle(g, w, h, n, colors, r, rnd) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(rnd() * colors.length) | 0];
    g.globalAlpha = 0.15 + rnd() * 0.35;
    const s = 1 + rnd() * r;
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
  g.globalAlpha = 1;
}

export function makeProceduralTextures() {
  TEX.sand = canvasTex(512, 512, (g, w, h) => {
    const r = rng(7);
    g.fillStyle = '#d7bd88'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const grd = g.createRadialGradient(0, 0, 0, 0, 0, 60 + r() * 90);
      grd.addColorStop(0, r() > 0.5 ? 'rgba(170,135,85,0.25)' : 'rgba(240,220,170,0.25)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.translate(r() * w, r() * h); g.fillStyle = grd; g.fillRect(-150, -150, 300, 300); g.restore();
    }
    speckle(g, w, h, 9000, ['#b39461', '#efdcae', '#9c7f50', '#c7aa74'], 2, r);
  });
  TEX.concrete = canvasTex(512, 512, (g, w, h) => {
    const r = rng(11);
    g.fillStyle = '#9a9a96'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 12000, ['#7d7d79', '#b4b4ae', '#8b8a85', '#6c6c68'], 2.5, r);
    g.strokeStyle = 'rgba(60,60,58,0.55)'; g.lineWidth = 3;
    g.strokeRect(1, 1, w - 2, h - 2);
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(70,60,50,0.12)'; g.beginPath(); g.ellipse(r() * w, r() * h, 10 + r() * 40, 6 + r() * 20, r() * 3, 0, 7); g.fill(); }
  });
  TEX.sandbag = canvasTex(256, 256, (g, w, h) => {
    const r = rng(5);
    g.fillStyle = '#6b5a3d'; g.fillRect(0, 0, w, h);
    const rows = 4, bw = 128;
    for (let y = 0; y < rows; y++) {
      for (let x = -1; x < 3; x++) {
        const ox = x * bw + (y % 2) * 64, oy = y * 64;
        const grd = g.createLinearGradient(0, oy, 0, oy + 60);
        grd.addColorStop(0, '#c9b07f'); grd.addColorStop(0.6, '#a68d5d'); grd.addColorStop(1, '#7d6943');
        g.fillStyle = grd;
        g.beginPath(); g.roundRect(ox + 3, oy + 3, bw - 6, 58, 22); g.fill();
      }
    }
    speckle(g, w, h, 3000, ['#5c4c33', '#d8c194'], 1.5, r);
  });
  TEX.metal = canvasTex(256, 256, (g, w, h) => {
    const r = rng(3);
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      const grd = g.createLinearGradient(x, 0, x + 16, 0);
      grd.addColorStop(0, '#9a9a9a'); grd.addColorStop(0.5, '#e6e6e6'); grd.addColorStop(1, '#8c8c8c');
      g.fillStyle = grd; g.fillRect(x, 0, 16, h);
    }
    speckle(g, w, h, 1500, ['#6a4a30', '#8a5a35', '#555'], 3, r);
  });
  TEX.hedge = canvasTex(256, 256, (g, w, h) => {
    const r = rng(9);
    g.fillStyle = '#2f4a22'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = ['#3d6a2a', '#24391a', '#4f7f34', '#365a26'][(r() * 4) | 0];
      g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 5, 1 + r() * 3, r() * 3, 0, 7); g.fill();
    }
  });
  TEX.dirt = canvasTex(512, 512, (g, w, h) => {
    const r = rng(21);
    g.fillStyle = '#5d4a35'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 14000, ['#4a3a29', '#76603f', '#3b2e21', '#8a7350'], 3, r);
  });
}

// ---------- Weapon skins ----------
const skinCache = new Map();

function drawSkin(skin) {
  const r = rng(skin.id.length * 977 + skin.id.charCodeAt(0));
  return canvasTex(256, 256, (g, w, h) => {
    const c = skin.colors || ['#333'];
    g.fillStyle = c[0]; g.fillRect(0, 0, w, h);
    if (skin.type === 'camo') {
      for (let layer = 1; layer < c.length; layer++) {
        g.fillStyle = c[layer];
        for (let i = 0; i < 22; i++) {
          const x = r() * w, y = r() * h;
          g.beginPath();
          const pts = 7 + ((r() * 5) | 0), rad = 14 + r() * 30;
          for (let p = 0; p < pts; p++) {
            const a = (p / pts) * Math.PI * 2, rr = rad * (0.55 + r() * 0.7);
            const px = x + Math.cos(a) * rr * 1.4, py = y + Math.sin(a) * rr;
            p ? g.lineTo(px, py) : g.moveTo(px, py);
          }
          g.closePath(); g.fill();
        }
      }
    } else if (skin.type === 'digital') {
      const s = 8;
      for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
        if (r() < 0.55) continue;
        g.fillStyle = c[1 + ((r() * (c.length - 1)) | 0)];
        g.fillRect(x, y, s * (1 + ((r() * 2) | 0)), s);
      }
    } else if (skin.type === 'tiger') {
      g.fillStyle = c[1];
      for (let i = 0; i < 16; i++) {
        const y = r() * h, th = 4 + r() * 9;
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 10 + (r() - 0.5) * 6);
        for (let x = w; x >= 0; x -= 16) g.lineTo(x, y + th + Math.sin(x * 0.05 + i) * 10);
        g.closePath(); g.fill();
      }
    } else if (skin.type === 'toxic') {
      g.strokeStyle = c[1]; g.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        g.lineWidth = 1 + r() * 3; g.beginPath();
        let x = r() * w, y = r() * h; g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); }
        g.stroke();
      }
    } else if (skin.type === 'gold') {
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#fff0a8'); grd.addColorStop(0.35, '#e0a82e'); grd.addColorStop(0.6, '#ffe17a'); grd.addColorStop(1, '#b07a12');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, r() * h, w, 1 + r() * 3); }
    } else if (skin.type === 'diamond') {
      g.fillStyle = '#1b6f8f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const cols = ['#8ff3ff', '#4dd6ff', '#e8ffff', '#2aa4d6', '#b5f7ff'];
        g.fillStyle = cols[(r() * cols.length) | 0];
        g.globalAlpha = 0.5 + r() * 0.5;
        const x = r() * w, y = r() * h, s = 10 + r() * 26;
        g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.7, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.7, y); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    }
    if (skin.type !== 'gold' && skin.type !== 'diamond') speckle(g, w, h, 1200, ['#000', '#fff'], 1.2, r);
  });
}

export function weaponSkinMaterial(skinId) {
  if (skinCache.has(skinId)) return skinCache.get(skinId);
  const skin = WEAPON_SKINS.find((s) => s.id === skinId) || WEAPON_SKINS[0];
  const map = drawSkin(skin);
  let mat;
  if (skin.type === 'gold') mat = new THREE.MeshStandardMaterial({ map, metalness: 0.85, roughness: 0.28, color: 0xffffff, emissive: 0x4a3000, emissiveIntensity: 0.6 });
  else if (skin.type === 'diamond') mat = new THREE.MeshStandardMaterial({ map, metalness: 0.6, roughness: 0.08, emissive: 0x0c3a4a });
  else if (skin.type === 'toxic') mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: skin.glow ? new THREE.Color(skin.glow) : 0x55ff22, emissiveIntensity: 0.45, metalness: 0.2, roughness: 0.6 });
  else mat = new THREE.MeshStandardMaterial({ map, metalness: 0.25, roughness: 0.62 });
  skinCache.set(skinId, mat);
  return mat;
}

// Small swatch image (data URL) for menus
const swatchCache = new Map();
export function skinSwatch(skinId) {
  if (swatchCache.has(skinId)) return swatchCache.get(skinId);
  const mat = weaponSkinMaterial(skinId);
  const url = mat.map.image.toDataURL('image/png');
  swatchCache.set(skinId, url);
  return url;
}

// Additive glow / flash sprite texture
export function flashTexture() {
  if (TEX.flash) return TEX.flash;
  TEX.flash = canvasTex(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,230,1)'); grd.addColorStop(0.25, 'rgba(255,210,120,0.9)'); grd.addColorStop(1, 'rgba(255,120,20,0)');
    g.fillStyle = grd;
    g.translate(64, 64);
    for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, -6); g.lineTo(64, 0); g.lineTo(0, 6); g.fill(); }
    g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill();
  });
  TEX.flash.wrapS = TEX.flash.wrapT = THREE.ClampToEdgeWrapping;
  return TEX.flash;
}

export function decalTexture() {
  if (TEX.decal) return TEX.decal;
  TEX.decal = canvasTex(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grd.addColorStop(0, 'rgba(10,10,10,1)'); grd.addColorStop(0.35, 'rgba(25,22,20,0.9)'); grd.addColorStop(1, 'rgba(30,25,20,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  });
  TEX.decal.wrapS = TEX.decal.wrapT = THREE.ClampToEdgeWrapping;
  return TEX.decal;
}

// Blood splat decals: a few random splatter shapes in one 4x1 strip (pick one by UV offset)
export function bloodTexture() {
  if (TEX.blood) return TEX.blood;
  TEX.blood = canvasTex(512, 128, (g) => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 4; k++) {
      const cx = k * 128 + 64, cy = 64;
      const blob = (x, y, r, a) => { const grd = g.createRadialGradient(x, y, 0, x, y, r); grd.addColorStop(0, `rgba(105,6,8,${a})`); grd.addColorStop(0.65, `rgba(80,4,6,${a * 0.9})`); grd.addColorStop(1, 'rgba(60,2,4,0)'); g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      blob(cx, cy, 26 + rnd() * 10, 0.95);
      for (let i = 0; i < 10; i++) blob(cx + (rnd() - 0.5) * 50, cy + (rnd() - 0.5) * 50, 6 + rnd() * 12, 0.9);
      // droplets and streaks flung out
      for (let i = 0; i < 22; i++) {
        const a = rnd() * 6.28, d = 26 + rnd() * 34, r = 1.5 + rnd() * 4;
        blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0.85);
      }
    }
  });
  TEX.blood.wrapS = TEX.blood.wrapT = THREE.ClampToEdgeWrapping;
  return TEX.blood;
}
