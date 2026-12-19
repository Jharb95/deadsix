// All sound is synthesized with Web Audio — no audio files needed.
let ctx = null, master = null, noiseBuf = null, comp = null;
let volume = 0.7, voiceOn = true;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 6;
    master = ctx.createGain(); master.gain.value = volume;
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}

export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
export function setVoice(on) { voiceOn = on; }

function noise(t, dur, { type = 'lowpass', freq = 2000, q = 0.7, gain = 1, attack = 0.002, decay = dur, sweepTo = null }) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}

function tone(t, dur, { type = 'sine', freq = 100, to = null, gain = 0.5, attack = 0.003 }) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

const GUNS = {
  rifle: { n: 2600, d: 0.16, g: 0.75, b: 140, bd: 0.09, bg: 0.6 },
  rifle2: { n: 1900, d: 0.2, g: 0.85, b: 110, bd: 0.11, bg: 0.75 },
  smg: { n: 3200, d: 0.11, g: 0.55, b: 170, bd: 0.06, bg: 0.45 },
  lmg: { n: 2100, d: 0.18, g: 0.8, b: 115, bd: 0.1, bg: 0.7 },
  sniper: { n: 1500, d: 0.55, g: 1, b: 70, bd: 0.25, bg: 0.95, tail: 0.9 },
  shotgun: { n: 1200, d: 0.35, g: 1, b: 80, bd: 0.18, bg: 0.95 },
  pistol: { n: 3000, d: 0.12, g: 0.6, b: 180, bd: 0.07, bg: 0.5 },
  deagle: { n: 1400, d: 0.38, g: 1, b: 75, bd: 0.2, bg: 1, tail: 0.5 },
};

export function sfxShot(kind, vol = 1) {
  if (!ctx || vol < 0.02) return;
  const p = GUNS[kind] || GUNS.rifle, t = ctx.currentTime;
  noise(t, p.d, { freq: p.n, gain: p.g * vol, decay: p.d });
  noise(t, 0.04, { type: 'highpass', freq: 4000, gain: 0.35 * vol, decay: 0.04 });
  tone(t, p.bd, { freq: p.b, to: p.b * 0.45, gain: p.bg * vol });
  if (p.tail) noise(t + 0.03, p.tail, { freq: 600, gain: 0.18 * vol, attack: 0.05, decay: p.tail, sweepTo: 200 });
}

export function sfxClick(vol = 0.4) { if (!ctx) return; const t = ctx.currentTime; tone(t, 0.03, { type: 'square', freq: 1800, gain: vol * 0.3 }); }

export function sfxReload(dur = 2) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const clack = (at, f) => { noise(at, 0.05, { type: 'bandpass', freq: f, q: 4, gain: 0.5, decay: 0.05 }); tone(at, 0.03, { type: 'square', freq: f / 2, gain: 0.12 }); };
  clack(t + 0.1, 2400);
  clack(t + dur * 0.45, 1500);
  clack(t + dur * 0.8, 2800);
}

export function sfxBolt() { if (!ctx) return; const t = ctx.currentTime; noise(t + 0.25, 0.06, { type: 'bandpass', freq: 2200, q: 5, gain: 0.45 }); noise(t + 0.55, 0.06, { type: 'bandpass', freq: 1700, q: 5, gain: 0.45 }); }
export function sfxPump() { if (!ctx) return; const t = ctx.currentTime; noise(t + 0.18, 0.08, { type: 'bandpass', freq: 1200, q: 3, gain: 0.55 }); noise(t + 0.38, 0.08, { type: 'bandpass', freq: 1600, q: 3, gain: 0.55 }); }

export function sfxHit(head) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (head) { tone(t, 0.25, { freq: 1550, gain: 0.25 }); tone(t, 0.18, { freq: 2320, gain: 0.12 }); }
  else tone(t, 0.06, { type: 'triangle', freq: 900, gain: 0.25 });
}

export function sfxKill() { if (!ctx) return; const t = ctx.currentTime; tone(t, 0.12, { type: 'triangle', freq: 520, to: 260, gain: 0.35 }); noise(t, 0.12, { freq: 900, gain: 0.3 }); }

export function sfxGroan(vol = 0.5, pitch = 1) {
  if (!ctx || vol < 0.03) return;
  const t = ctx.currentTime, dur = 0.7 + Math.random() * 0.8;
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  const base = (70 + Math.random() * 50) * pitch;
  o.frequency.setValueAtTime(base, t);
  o.frequency.linearRampToValueAtTime(base * (0.7 + Math.random() * 0.5), t + dur);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 6 + Math.random() * 8;
  const lg = ctx.createGain(); lg.gain.value = base * 0.08; lfo.connect(lg); lg.connect(o.frequency);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 400; f.Q.value = 2.5;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f); f.connect(g); g.connect(master);
  o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}

export function sfxBite(vol = 0.6) { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.18, { type: 'bandpass', freq: 700, q: 2, gain: vol }); tone(t, 0.15, { type: 'sawtooth', freq: 90, to: 60, gain: vol * 0.4 }); }
export function sfxHurt() { if (!ctx) return; const t = ctx.currentTime; tone(t, 0.25, { freq: 90, to: 45, gain: 0.7 }); noise(t, 0.12, { freq: 500, gain: 0.35 }); }
export function sfxKnife() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.18, { type: 'bandpass', freq: 1500, q: 1.5, gain: 0.5, attack: 0.03, sweepTo: 5000 }); }
export function sfxStreak() { if (!ctx) return; const t = ctx.currentTime; [660, 880, 1320].forEach((f, i) => tone(t + i * 0.09, 0.3, { type: 'triangle', freq: f, gain: 0.25 })); }
export function sfxChallenge() { if (!ctx) return; const t = ctx.currentTime; [523, 659, 784, 1046].forEach((f, i) => tone(t + i * 0.08, 0.4, { type: 'triangle', freq: f, gain: 0.22 })); }
export function sfxWave(start) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (start) { tone(t, 1.2, { type: 'sawtooth', freq: 110, gain: 0.25, attack: 0.1 }); tone(t, 1.2, { type: 'sawtooth', freq: 164, gain: 0.18, attack: 0.1 }); }
  else [392, 523, 659].forEach((f, i) => tone(t + i * 0.12, 0.5, { type: 'triangle', freq: f, gain: 0.25 }));
}
export function sfxUav() { if (!ctx) return; const t = ctx.currentTime; for (let i = 0; i < 3; i++) tone(t + i * 0.35, 0.25, { freq: 1200, to: 900, gain: 0.2 }); }
export function sfxHeal() { if (!ctx) return; const t = ctx.currentTime; tone(t, 0.6, { freq: 300, to: 900, gain: 0.25 }); }

export function say(text) {
  if (!voiceOn) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05; u.pitch = 0.75; u.volume = Math.min(1, volume + 0.2);
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* speech not available */ }
}

export function sfxThrow() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.2, { type: 'bandpass', freq: 900, q: 1, gain: 0.35, attack: 0.04, sweepTo: 2500 }); }
export function sfxBounce(vol = 0.4) { if (!ctx || vol < 0.03) return; const t = ctx.currentTime; tone(t, 0.06, { type: 'triangle', freq: 700 + Math.random() * 300, gain: vol * 0.35 }); }
export function sfxExplosion(vol = 1) {
  if (!ctx || vol < 0.02) return;
  const t = ctx.currentTime;
  noise(t, 1.4, { freq: 900, gain: 1 * vol, decay: 1.4, sweepTo: 120 });
  noise(t, 0.08, { type: 'highpass', freq: 2500, gain: 0.6 * vol, decay: 0.08 });
  tone(t, 0.7, { freq: 65, to: 30, gain: 1 * vol });
}
export function sfxFlashbang(vol = 1) {
  if (!ctx || vol < 0.02) return;
  const t = ctx.currentTime;
  noise(t, 0.35, { type: 'highpass', freq: 1800, gain: 1 * vol, decay: 0.35 });
  tone(t, 0.25, { freq: 120, to: 50, gain: 0.7 * vol });
}
// tinnitus after being flashed
export function sfxRing(strength = 1) { if (!ctx) return; const t = ctx.currentTime; tone(t, 2.5 * strength, { freq: 3400, gain: 0.12 * strength, attack: 0.05 }); }
export function sfxTargetDown() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.25, { type: 'bandpass', freq: 400, q: 1.5, gain: 0.5 }); tone(t + 0.12, 0.12, { type: 'triangle', freq: 180, gain: 0.3 }); }
export function sfxTargetUp() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.3, { type: 'bandpass', freq: 1200, q: 3, gain: 0.25, attack: 0.05 }); tone(t + 0.25, 0.08, { type: 'square', freq: 500, gain: 0.12 }); }
// zombie digging out of the ground / smashing through a window
export function sfxDirt(vol = 0.6) { if (!ctx || vol < 0.03) return; const t = ctx.currentTime; noise(t, 0.6, { type: 'lowpass', freq: 380, gain: vol * 0.9, attack: 0.08 }); noise(t + 0.25, 0.35, { type: 'bandpass', freq: 900, q: 1.2, gain: vol * 0.35 }); tone(t, 0.4, { freq: 70, to: 40, gain: vol * 0.5 }); }
// heavy melee swing (axe, bats, guitar)
export function sfxSwing(heavy = false) { if (!ctx) return; const t = ctx.currentTime; noise(t, heavy ? 0.3 : 0.18, { type: 'bandpass', freq: heavy ? 700 : 1500, q: 1.3, gain: 0.55, attack: 0.04, sweepTo: heavy ? 2200 : 5000 }); }
export function sfxThud(vol = 0.7) { if (!ctx) return; const t = ctx.currentTime; tone(t, 0.14, { freq: 140, to: 60, gain: vol * 0.6 }); noise(t, 0.1, { type: 'lowpass', freq: 600, gain: vol * 0.5 }); }
export function sfxStrum() { if (!ctx) return; const t = ctx.currentTime; [196, 247, 294, 392].forEach((f, i) => tone(t + i * 0.012, 0.5, { type: 'sawtooth', freq: f, gain: 0.07 })); }
// ---- Zombies economy
export function sfxBuy() { if (!ctx) return; const t = ctx.currentTime; tone(t, 0.08, { type: 'square', freq: 1320, gain: 0.12 }); tone(t + 0.07, 0.35, { type: 'triangle', freq: 1760, gain: 0.22 }); noise(t + 0.05, 0.25, { type: 'highpass', freq: 5000, gain: 0.12 }); }
export function sfxDeny() { if (!ctx) return; const t = ctx.currentTime; tone(t, 0.12, { type: 'square', freq: 180, gain: 0.18 }); tone(t + 0.13, 0.16, { type: 'square', freq: 140, gain: 0.18 }); }
// music-box note while the Mystery Box shuffles guns
const BOX_NOTES = [1047, 1319, 1568, 1319, 1175, 1397, 1760, 1397];
let boxNote = 0;
export function sfxBoxTick(vol = 0.5) { if (!ctx || vol < 0.03) return; const t = ctx.currentTime; const f = BOX_NOTES[boxNote++ % BOX_NOTES.length]; tone(t, 0.35, { type: 'sine', freq: f, gain: vol * 0.16 }); tone(t, 0.2, { type: 'triangle', freq: f * 2, gain: vol * 0.05 }); }
export function sfxBoxOpen(vol = 0.7) { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.4, { type: 'bandpass', freq: 500, q: 2, gain: vol * 0.3 }); [523, 659, 784].forEach((f, i) => tone(t + i * 0.06, 0.5, { type: 'sine', freq: f * 2, gain: vol * 0.12 })); }
export function sfxBoxLand(vol = 0.7) { if (!ctx) return; const t = ctx.currentTime; [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.07, 0.6, { type: 'triangle', freq: f, gain: vol * 0.16 })); }
// T-Bucks / loot boxes
export function sfxCoins() { if (!ctx) return; const t = ctx.currentTime; for (let i = 0; i < 6; i++) tone(t + i * 0.05, 0.12, { type: 'square', freq: 1500 + Math.random() * 900, gain: 0.07 }); }
export function sfxLootShake() { if (!ctx) return; const t = ctx.currentTime; for (let i = 0; i < 5; i++) noise(t + i * 0.12, 0.08, { type: 'lowpass', freq: 500, gain: 0.25 }); }
export function sfxLootReveal(tier = 0) { if (!ctx) return; const t = ctx.currentTime; const base = [523, 587, 659, 784, 880, 1047][Math.min(5, tier)]; [1, 1.25, 1.5, 2].forEach((m, i) => tone(t + i * 0.07, 0.5 + tier * 0.1, { type: 'triangle', freq: base * m, gain: 0.18 })); if (tier >= 4) noise(t, 0.8, { type: 'highpass', freq: 6000, gain: 0.1 }); }
