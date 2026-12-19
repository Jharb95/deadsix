// In-game HUD: health, ammo, minimap (CoD style), killfeed, streaks, scoreboard
import { KILLSTREAKS, TEAMS, WEAPONS } from './config.js';
import { PRESTIGE_COLORS, MAX_LEVEL } from './progression.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  uav: '<svg viewBox="0 0 24 24"><path d="M12 3l2 6h6l-5 3 2 7-5-4-5 4 2-7-5-3h6z" fill="currentColor"/></svg>',
  health: '<svg viewBox="0 0 24 24"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="currentColor"/></svg>',
  deagle: '<svg viewBox="0 0 24 24"><path d="M2 7h18l2 2v3H11l-1 2H8l-1 6H3l1-7H2z" fill="currentColor"/></svg>',
};

export class Hud {
  constructor() {
    this.el = $('hud');
    this.mm = $('minimap'); this.mmc = this.mm.getContext('2d');
    this.feed = $('killfeed');
    this.notifyQ = []; this.notifyT = 0;
    this.hitT = 0; this.dmgT = 0;
    $('streaks').innerHTML = KILLSTREAKS.map((k) => `<div class="sk" id="sk-${k.id}"><span class="skKey">${k.key}</span><span class="skIcon">${ICONS[k.icon]}</span><span class="skName">${esc(k.name)}</span><span class="skReq">${k.kills}</span></div>`).join('');
  }

  show(v) { this.el.classList.toggle('on', v); }

  setTeam(teamId) {
    const t = TEAMS[teamId];
    document.documentElement.style.setProperty('--team', t.css);
    $('teamBadge').textContent = t.name;
  }

  health(hp, max) {
    $('hpFill').style.width = Math.max(0, (hp / max) * 100) + '%';
    $('hpFill').classList.toggle('low', hp / max < 0.35);
    $('hpFill').classList.toggle('boost', max > 100);
    $('hpText').textContent = Math.ceil(Math.max(0, hp));
  }

  ammo(weaponId, mag, reserve, reloading) {
    $('weaponName').textContent = WEAPONS[weaponId].name;
    $('ammoMag').textContent = reloading ? '--' : mag;
    $('ammoMag').classList.toggle('low', !reloading && mag <= Math.ceil(WEAPONS[weaponId].mag * 0.25));
    $('ammoRes').textContent = WEAPONS[weaponId].reserve === 0 ? '' : '/ ' + reserve;
  }

  // CoD-style "+100" popups next to the crosshair; quick kills add up
  xpPop(amount, label) {
    this.xpAcc = (this.xpT > 0 ? this.xpAcc : 0) + amount;
    this.xpT = 1.5;
    const el = $('xpPop');
    el.innerHTML = `<b>+${this.xpAcc}</b><span>${esc(label)}</span>`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }

  levelBar(info, prestige) {
    $('xpFill').style.width = (info.frac * 100).toFixed(1) + '%';
    const pc = PRESTIGE_COLORS[prestige] || '#9aa3ad';
    $('lvlBadge').innerHTML = `${prestige ? `<i class="pbadge" style="--pc:${pc}">${prestige}</i>` : ''}<b>Lv ${info.level}</b>`;
    $('xpText').textContent = info.level >= MAX_LEVEL ? 'Max level' : `${info.into.toLocaleString()} / ${info.need.toLocaleString()} XP`;
  }

  setMode(mode, myTeam, enemyTeam) {
    this.mode = mode;
    $('waveBox').style.display = mode === 'zombies' ? '' : 'none';
    $('zPoints').style.display = mode === 'zombies' ? 'block' : 'none';
    $('tdmBox').style.display = mode === 'tdm' ? '' : 'none';
    $('rangeBox').style.display = mode === 'range' ? '' : 'none';
    $('streakWrap').style.display = mode === 'range' ? 'none' : '';
    if (mode === 'tdm') {
      $('tdmMine').style.setProperty('--c', TEAMS[myTeam].css); $('tdmMineName').textContent = TEAMS[myTeam].name;
      $('tdmTheirs').style.setProperty('--c', TEAMS[enemyTeam].css); $('tdmTheirsName').textContent = TEAMS[enemyTeam].name;
    }
  }

  tdm(mine, theirs, clock, limit, score) {
    $('tdmMineScore').textContent = mine; $('tdmTheirsScore').textContent = theirs;
    const m = Math.floor(clock / 60), s = Math.floor(clock % 60);
    $('tdmClock').textContent = `${m}:${String(s).padStart(2, '0')}`;
    $('tdmSub').textContent = `First to ${limit} · ${score.toLocaleString()} pts`;
  }

  range(r, targets) {
    const acc = r.shots ? Math.round((r.hits / r.shots) * 100) : 0;
    const last = r.last ? `Last hit: ${r.last.dist} m · ${r.last.zone}${r.last.dmg ? ` · ${r.last.dmg} dmg` : ''}` : 'Shoot a target';
    const lk = r.lastKill ? `Last kill: ${r.lastKill.dist} m · ${r.lastKill.gun} · ${r.lastKill.hits} hit${r.lastKill.hits === 1 ? '' : 's'} · ${r.lastKill.ttk.toFixed(2)} s` : 'Each target has 100 HP, like a player';
    const html = `<div class="rT">Training range</div>
      <div class="rS"><span><b>${r.shots}</b>shots</span><span><b>${r.hits}</b>hits</span><span><b>${acc}%</b>accuracy</span><span><b>${r.head}</b>head</span><span><b>${r.bull}</b>bullseye</span></div>
      <div class="rP">${targets.map((t) => `<span>${t.dist} m <b>${t.hits}</b> hits <i class="thp"><i style="width:${(t.hp / t.maxHp) * 100}%"></i></i></span>`).join('')}</div>
      <div class="rL">${esc(last)}</div><div class="rK">${esc(lk)}</div><div class="rH">T clear targets · L change gun · G frag · Q flash</div>`;
    if (html !== this.rangeHtml) { $('rangeBox').innerHTML = html; this.rangeHtml = html; }
  }

  nades(frag, flash, unlimited) {
    const k = `${frag}|${flash}|${unlimited}`;
    if (k === this.nadeKey) return;
    this.nadeKey = k;
    const n = (v) => unlimited ? '∞' : v;
    $('nadeRow').innerHTML = `<span class="${frag || unlimited ? '' : 'empty'}"><kbd>G</kbd> Frag ×${n(frag)}</span><span class="${flash || unlimited ? '' : 'empty'}"><kbd>Q</kbd> Flash ×${n(flash)}</span>`;
  }

  // white-out from a flashbang; fades over `dur` seconds
  flash(dur) { this.flashT = Math.max(this.flashT || 0, dur); this.flashMax = Math.max(this.flashT, 0.5); }

  // angle: radians, positive = attacker to your left
  damageDir(angle) {
    const d = $('dmgDir');
    d.style.transform = `translate(-50%,-50%) rotate(${-angle}rad)`;
    d.classList.remove('on'); void d.offsetWidth; d.classList.add('on');
  }

  wave(n, left, tickets, score) {
    $('waveNum').textContent = n;
    $('zLeft').textContent = left;
    $('tickets').textContent = tickets;
  }

  // Zombies points: total + a little +10 / +60 / -950 that floats away
  points(total, delta) {
    $('zPointsNum').textContent = total.toLocaleString();
    if (!delta) return;
    const box = $('zPoints');
    const old = box.querySelectorAll('.pp');
    if (old.length > 5) old[0].remove();
    const e = document.createElement('span');
    e.className = 'pp' + (delta < 0 ? ' neg' : '');
    e.textContent = (delta > 0 ? '+' : '') + delta.toLocaleString();
    e.style.bottom = 4 + Math.random() * 14 + 'px';
    box.appendChild(e);
    setTimeout(() => e.remove(), 1000);
  }

  // "Press E to buy ..." (pt = { text, cost, can } or '')
  usePrompt(pt, deny) {
    const e = $('usePrompt');
    if (!pt) { if (this._prompt !== '') { e.style.display = 'none'; this._prompt = ''; } return; }
    const html = pt.text + (pt.cost ? `<i>${pt.cost.toLocaleString()}</i>` : '');
    if (html !== this._prompt) { e.innerHTML = html; this._prompt = html; }
    e.style.display = 'block';
    e.classList.toggle('cant', !pt.can);
    if (deny) { e.classList.remove('deny'); void e.offsetWidth; e.classList.add('deny'); }
  }

  streaks(count, ready, used) {
    for (const k of KILLSTREAKS) {
      const e = $('sk-' + k.id);
      e.classList.toggle('ready', !!ready[k.id]);
      e.classList.toggle('used', !!used[k.id] && !ready[k.id]);
      e.classList.toggle('progress', !ready[k.id] && !used[k.id] && count > 0 && count < k.kills);
    }
    $('streakCount').textContent = count;
  }

  crosshair(spreadPx, hidden) {
    const c = $('crosshair');
    c.style.setProperty('--gap', Math.round(6 + spreadPx) + 'px');
    c.style.opacity = hidden ? 0 : 1;
  }

  hitmarker(kind) { // 'hit' | 'head' | 'kill'
    const h = $('hitmarker');
    h.className = 'on ' + kind;
    this.hitT = kind === 'kill' ? 0.32 : 0.16;
  }

  damage(amount) { this.dmgT = Math.min(1, this.dmgT + amount / 60); }

  scope(on) { $('scope').classList.toggle('on', on); }

  killfeed(killer, killerTeam, weaponId, victim, head, myTeam, victimTeam) {
    const d = document.createElement('div');
    d.className = 'kf';
    const col = (t, fallback) => t ? TEAMS[t].light : fallback;
    d.innerHTML = `<b style="color:${col(killerTeam, '#9fdc6a')}">${esc(killer)}</b><span class="kw">${esc(WEAPONS[weaponId] ? WEAPONS[weaponId].name : weaponId)}${head ? ' <i class="hs">HS</i>' : ''}</span><b style="color:${col(victimTeam, '#9fdc6a')}">${esc(victim)}</b>`;
    this.feed.prepend(d);
    while (this.feed.children.length > 6) this.feed.lastChild.remove();
    setTimeout(() => d.classList.add('fade'), 4500);
    setTimeout(() => d.remove(), 5200);
  }

  // priority notices (killstreak ready) show straight away instead of waiting in line
  notify(title, sub, color = '#ffd34d', dur = 2.6, priority = false) {
    const n = { title, sub, color, dur, priority };
    if (priority) {
      this.notifyQ = this.notifyQ.filter((q) => !q.priority);
      this.showNotice(n);
    } else this.notifyQ.push(n);
  }

  showNotice(n) {
    $('notifyTitle').textContent = n.title; $('notifyTitle').style.color = n.color;
    $('notifySub').textContent = n.sub || '';
    const el = $('notify'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    this.notifyT = n.dur;
  }

  center(text, sub) {
    $('centerMsg').innerHTML = text ? `<div class="cm1">${esc(text)}</div>${sub ? `<div class="cm2">${esc(sub)}</div>` : ''}` : '';
  }

  fps(v, on) { $('fps').style.display = on ? 'block' : 'none'; if (on) $('fps').textContent = v + ' FPS'; }

  scoreboard(show, d) {
    const sb = $('scoreboard');
    sb.classList.toggle('on', show);
    if (!show) return;
    const table = (rows) => `<table><thead><tr><th>Operator</th><th>Kills</th><th>Deaths</th><th>Score</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.me ? 'me' : ''} ${r.dead ? 'dead' : ''}"><td><i style="background:${TEAMS[r.team].css}"></i>${esc(r.name)}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.score}</td></tr>`).join('')}</tbody></table>`;
    if (d.mode === 'tdm') {
      sb.innerHTML = `<h3 style="color:${TEAMS[d.myTeam].light}">${TEAMS[d.myTeam].name} · ${d.score[d.myTeam]}</h3>${table(d.mine)}<h3 style="color:${TEAMS[d.enemyTeam].light};margin-top:14px">${TEAMS[d.enemyTeam].name} · ${d.score[d.enemyTeam]}</h3>${table(d.theirs)}`;
    } else sb.innerHTML = `<h3>Wave ${d.wave} · Squad</h3>${table(d.mine)}`;
  }

  update(dt) {
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt);
      const k = this.flashT / this.flashMax;
      $('flashOv').style.opacity = Math.min(1, k * 1.6).toFixed(3);
    }
    if (this.xpT > 0) { this.xpT -= dt; if (this.xpT <= 0) $('xpPop').classList.remove('on'); }
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) $('hitmarker').className = ''; }
    if (this.dmgT > 0) this.dmgT = Math.max(0, this.dmgT - dt * 0.8);
    $('vignette').style.opacity = this.dmgT;
    if (this.notifyT > 0) {
      this.notifyT -= dt;
      if (this.notifyT <= 0) $('notify').classList.remove('on');
    } else if (this.notifyQ.length) this.showNotice(this.notifyQ.shift());
  }

  // CoD-style rotating minimap. s = state from the game.
  minimap(s) {
    const c = this.mmc, W = this.mm.width, R = W / 2, scale = W / 90; // ~45 m radius
    const yaw = s.yaw, px = s.x, pz = s.z;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);     // camera right
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);    // camera forward
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, W);
    c.save();
    c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = 'rgba(14,20,18,0.78)'; c.fillRect(0, 0, W, W);
    // world -> screen
    c.setTransform(rx * scale, -fx * scale, rz * scale, -fz * scale, R - (px * rx + pz * rz) * scale, R + (px * fx + pz * fz) * scale);
    c.fillStyle = 'rgba(150,160,150,0.18)';
    c.fillRect(-s.bounds, -s.bounds, s.bounds * 2, s.bounds * 2);
    c.fillStyle = 'rgba(205,214,205,0.62)';
    for (const b of s.colliders) if (b.maxY > 0.9 && b.minY < 2) c.fillRect(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const toScreen = (x, z) => { const dx = x - px, dz = z - pz; return [R + (dx * rx + dz * rz) * scale, R - (dx * fx + dz * fz) * scale]; };
    // UAV sweep + enemies (red dots)
    const t = performance.now() / 1000;
    if (s.uav > 0) {
      const a = (t * 2.2) % (Math.PI * 2);
      const grd = c.createConicGradient ? c.createConicGradient(a - 0.9, R, R) : null;
      if (grd) { grd.addColorStop(0, 'rgba(255,60,60,0)'); grd.addColorStop(0.14, 'rgba(255,60,60,0.25)'); grd.addColorStop(0.15, 'rgba(255,60,60,0)'); c.fillStyle = grd; c.fillRect(0, 0, W, W); }
    }
    c.fillStyle = `rgba(255,48,48,${0.65 + Math.sin(t * 6) * 0.35})`;
    for (const z of s.foes) { const [x, y] = toScreen(z.x, z.z); c.beginPath(); c.arc(x, y, z.big ? 5 : 3.8, 0, 7); c.fill(); }
    // Zombies: wall-buys (chalk gun) and the Mystery Box (blue ?, pinned to the edge when it's far away)
    for (const mk of s.marks || []) {
      let [x, y] = toScreen(mk.x, mk.z);
      const dx = x - R, dy = y - R, dd = Math.hypot(dx, dy), lim = R - 10;
      if (dd > lim) { if (mk.kind !== 'box') continue; x = R + dx / dd * lim; y = R + dy / dd * lim; }
      if (mk.kind === 'box') {
        const pulse = 0.75 + Math.sin(t * 4) * 0.25;
        c.fillStyle = `rgba(90,190,255,${0.35 * pulse})`; c.beginPath(); c.arc(x, y, 10, 0, 7); c.fill();
        c.fillStyle = '#1f6fb0'; c.strokeStyle = '#bfe8ff'; c.lineWidth = 1.5;
        c.beginPath(); c.roundRect(x - 6.5, y - 6.5, 13, 13, 3); c.fill(); c.stroke();
        c.fillStyle = '#ffffff'; c.font = 'bold 11px Rajdhani, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('?', x, y + 0.5);
      } else {
        c.fillStyle = 'rgba(20,20,22,0.85)'; c.strokeStyle = '#ffd34d'; c.lineWidth = 1.2;
        c.beginPath(); c.roundRect(x - 8, y - 5.5, 16, 11, 2.5); c.fill(); c.stroke();
        // tiny rifle: stock, body, barrel, mag
        c.fillStyle = '#ffd34d';
        c.fillRect(x - 6, y - 1.5, 3, 2.5); c.fillRect(x - 3, y - 2, 6, 2.5); c.fillRect(x + 3, y - 1.2, 3.5, 1.1); c.fillRect(x - 0.5, y + 0.5, 1.6, 2.6);
      }
    }
    // squad
    for (const m of s.squad) {
      const [x, y] = toScreen(m.x, m.z);
      c.save(); c.translate(x, y); c.rotate(-(m.h - yaw));
      c.fillStyle = m.dead ? 'rgba(160,160,160,0.6)' : s.teamCss;
      c.beginPath(); c.moveTo(0, -6); c.lineTo(4.5, 4.5); c.lineTo(0, 2.5); c.lineTo(-4.5, 4.5); c.closePath(); c.fill();
      c.restore();
    }
    // you
    c.fillStyle = '#ffd34d';
    c.beginPath(); c.moveTo(R, R - 8); c.lineTo(R + 6, R + 6); c.lineTo(R, R + 3); c.lineTo(R - 6, R + 6); c.closePath(); c.fill();
    // view cone
    c.fillStyle = 'rgba(255,255,255,0.07)';
    c.beginPath(); c.moveTo(R, R); c.arc(R, R, R, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); c.closePath(); c.fill();
    c.restore();
    // ring + north marker
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.stroke();
    // world north (0,-1) on screen
    const nx = R - rz * (R - 12), ny = R + fz * (R - 12);
    c.fillStyle = '#ffd34d'; c.font = 'bold 12px Rajdhani, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('N', nx, ny);
    $('mmLabel').textContent = s.uav > 0 ? `UAV ONLINE · ${Math.ceil(s.uav)}s` : '';
  }
}
