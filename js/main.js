// Boot: renderer, asset loading, menu <-> game switching, main loop
import * as THREE from 'three';
import { loadImageTextures, makeProceduralTextures } from './textures.js';
import { loadCharacters, CHAR_BYTES } from './characters.js';
import { loadGunModels, loadApocModels, APOC_BYTES } from './guns.js';
import { loadProps, PROP_BYTES, loadKit, kitLoaded } from './props.js';
import { loadProfile, getProfile, saveProfile } from './save.js';
import { Hud } from './hud.js';
import { Menu, MenuPreview } from './menu.js';
import { Game } from './game.js';
import { initAudio } from './audio.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TEX } from './textures.js';
import { MAPS } from './maps.js';
import { TEAMS, WEAPONS, PRIMARIES, SECONDARIES, SCAVENGED, MELEE } from './config.js';
import { DebugMenu, isDevCombo, toggleDev, isDev } from './debug.js';
import { currentUser, createAccount, login, logout, profileKey, hasLegacyProgress, listAccounts, snapshot, restore, initAccounts, isOnline, setOnExpired } from './accounts.js';
import { leaderboard } from './net.js';
import { levelInfo, rankName, MAX_LEVEL } from './progression.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function boot(hotData) {
  // keep accounts + progress across page reloads inside Claude even if localStorage is blocked
  if (hotData && hotData.accounts) restore(hotData.accounts);
  else if (hotData && hotData.profile) { try { if (!localStorage.getItem('deadsix.profile.v1')) localStorage.setItem('deadsix.profile.v1', JSON.stringify(hotData.profile)); } catch (e) { /* no storage */ } }
  // is the game server reachable? (checked while the 3D scene loads)
  const accountsReady = initAccounts();
  const user = currentUser();
  loadProfile(null, user ? profileKey(user) : null);
  if (user) getProfile().name = user;
  window.claude?.hot?.snapshot?.(() => ({ accounts: snapshot() }));

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('app').prepend(renderer.domElement);
  window.__renderer = renderer;

  let quality = getProfile().settings.quality;
  const setQuality = (q) => {
    quality = q;
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 1) * 0.75 : q === 'medium' ? Math.min(dpr, 1) : Math.min(dpr, 1.5));
    renderer.shadowMap.enabled = q !== 'low';
    renderer.setSize(innerWidth, innerHeight);
  };
  setQuality(quality);

  // ---------- loading
  let texDone = 0, bytes = 0, total = 1;
  const parts = { chars: [0, CHAR_BYTES], guns: [0, 4380696], apoc: [0, APOC_BYTES], props: [0, PROP_BYTES] };
  const sum = () => { const v = Object.values(parts); bytes = v.reduce((a, x) => a + x[0], 0); total = v.reduce((a, x) => a + x[1], 0); draw(); };
  const draw = () => {
    const f = Math.min(1, (bytes / total) * 0.85 + (texDone / 6) * 0.15);
    $('loadFill').style.width = (f * 100).toFixed(1) + '%';
    $('loadText').textContent = `Loading models ${(bytes / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB · textures ${texDone}/6`;
  };
  draw();
  Promise.all([
    loadImageTextures(() => { texDone++; draw(); }),
    loadCharacters((b, t) => { parts.chars = [b, t]; sum(); }),
    loadGunModels((b, t) => { parts.guns = [b, t]; sum(); }),
    loadApocModels((b, t) => { parts.apoc = [b, t]; sum(); }),
    loadProps((b, t) => { parts.props = [b, t]; sum(); }),
  ]).then(start).catch((e) => {
    console.error(e);
    $('loadText').textContent = 'Could not load game files. Check that the assets folder sits next to index.html.';
  });

  let hud, menu, preview, game = null, debugMenu = null;
  let last = performance.now();

  function start() {
    makeProceduralTextures();
    const pmrem = new THREE.PMREMGenerator(renderer);
    TEX.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    hud = new Hud();
    debugMenu = new DebugMenu(() => game);
    preview = new MenuPreview();
    window.__menuPreview = preview;
    menu = new Menu(preview, { deploy, quality: (q) => { if (q !== quality) setQuality(q); } });
    preview.resize(innerWidth, innerHeight);
    accountsReady.then(() => {
      $('loading').classList.add('done');
      const u = currentUser();
      if (u) signedIn(u);
      else { loadProfile(null, null); showAccount(); }
    });
    setOnExpired(() => { if (game) leaveGame(); loadProfile(null, null); menu.close(); showAccount('login'); $('accErr').textContent = 'You were logged out. Please log in again.'; });
    requestAnimationFrame(loop);
  }

  // ---------- accounts (you have to be signed in to play)
  let accMode = 'create';
  function showAccount(mode) {
    accMode = mode || (listAccounts().length ? 'login' : 'create');
    const create = accMode === 'create';
    for (const b of document.querySelectorAll('[data-acc]')) b.classList.toggle('on', b.dataset.acc === accMode);
    $('accConfirmRow').style.display = create ? '' : 'none';
    $('accLegacyRow').style.display = create && hasLegacyProgress() ? '' : 'none';
    $('accPass').autocomplete = create ? 'new-password' : 'current-password';
    $('accGo').textContent = create ? 'Create account' : 'Log in';
    $('accErr').textContent = ''; $('accOk').textContent = '';
    const saved = listAccounts();
    $('accSaved').innerHTML = !create && saved.length ? `${isOnline() ? 'Recent' : 'On this device'}: ${saved.map((n) => `<button type="button" data-accname="${esc(n)}">${esc(n)}</button>`).join('')}` : '';
    $('accNet').innerHTML = isOnline() ? '<span class="netOn">● Online</span> · log in from any computer' : '<span class="netOff">● Offline</span> · accounts are kept in this browser';
    $('accNote').textContent = isOnline()
      ? 'Your progress saves to your account on the game server. Accounts you made on this device before move online the first time you log in.'
      : 'The game server can\'t be reached, so this account is kept in this browser. Log in again when it\'s back and your progress uploads.';
    $('accountOv').classList.add('on');
    setTimeout(() => $('accUser').focus(), 50);
  }
  function signedIn(user) {
    loadProfile(null, profileKey(user));
    const p = getProfile();
    p.name = user;
    saveProfile(true);
    $('accountOv').classList.remove('on');
    $('accPass').value = ''; $('accPass2').value = '';
    if (p.settings.quality !== quality) setQuality(p.settings.quality);
    menu.applySettings();
    menu.tab = 'play';
    menu.open();
  }
  document.querySelector('.accTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-acc]'); if (b) showAccount(b.dataset.acc); });
  $('accSaved').addEventListener('click', (e) => { const b = e.target.closest('[data-accname]'); if (b) { $('accUser').value = b.dataset.accname; $('accPass').focus(); } });
  $('accForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = $('accUser').value.trim(), pw = $('accPass').value;
    $('accErr').textContent = '';
    if (accMode === 'create' && pw !== $('accPass2').value) { $('accErr').textContent = 'Passwords don\'t match'; return; }
    $('accGo').disabled = true;
    const r = accMode === 'create' ? await createAccount(u, pw, $('accLegacy').checked) : await login(u, pw);
    $('accGo').disabled = false;
    if (!r.ok) { $('accErr').textContent = r.error; return; }
    signedIn(r.user);
    if (r.note) toast(r.note);
  });
  window.__logout = () => {
    if (game) leaveGame();
    saveProfile(true);
    logout();
    loadProfile(null, null);
    menu.close();
    showAccount('login');
  };

  async function deploy(mapId, team, mode) {
    initAudio();
    // maps built from a big kit load their models the first time you play them
    const kits = mode === 'range' ? [] : (MAPS[mapId] && MAPS[mapId].kits) || [];
    const missing = kits.filter((k) => !kitLoaded(k));
    if (missing.length) {
      $('loading').classList.remove('done');
      $('loadFill').style.width = '0%';
      $('loadText').textContent = `Loading ${MAPS[mapId].name}…`;
      try {
        await Promise.all(missing.map((k) => loadKit(k, (b, t) => {
          $('loadFill').style.width = Math.min(100, (b / Math.max(t, 1)) * 100).toFixed(0) + '%';
          $('loadText').textContent = `Loading ${MAPS[mapId].name} · ${(b / 1048576).toFixed(1)} MB`;
        })));
      } catch (e) {
        $('loadText').textContent = `Could not load ${MAPS[mapId].name}. Try another map.`;
        setTimeout(() => $('loading').classList.add('done'), 2000);
        return;
      }
      $('loading').classList.add('done');
    }
    menu.close();
    $('endScreen').classList.remove('on');
    game = new Game(renderer, hud, { mapId, team, mode }, { onEnd: showEnd });
    game.resize(innerWidth, innerHeight);
    window.__game = game;
    game.requestLock();
  }

  function leaveGame() {
    if (!game) return;
    if (debugMenu.open) debugMenu.toggle(false);
    openLoadPick(false);
    game.quit(); game.dispose(); game = null; window.__game = null;
    $('endScreen').classList.remove('on');
    menu.open();
  }

  function showEnd(r) {
    leaderboard.submit(r);
    const t = TEAMS[r.team];
    let stats;
    if (r.mode === 'tdm') {
      $('endTitle').textContent = r.result === 'win' ? 'Victory' : r.result === 'loss' ? 'Defeat' : 'Draw';
      $('endTitle').style.color = r.result === 'win' ? '#4dff88' : r.result === 'loss' ? '#ff5a4d' : '';
      stats = [[`${TEAMS[r.myTeam].name} vs ${TEAMS[r.enemyTeam].name}`, `${r.teamScore[r.myTeam]}–${r.teamScore[r.enemyTeam]}`], ['Kills', r.kills], ['Deaths', r.deaths], ['Headshots', r.headshots], ['Best streak', r.bestStreak], ['Score', r.score.toLocaleString()]];
    } else {
      $('endTitle').textContent = 'Overrun'; $('endTitle').style.color = '';
      stats = [['Wave reached', r.wave], ['Kills', r.kills], ['Headshots', r.headshots], ['Best streak', r.bestStreak], ['Score', r.score.toLocaleString()]];
    }
    $('endBody').innerHTML = `<p class="endSub">${r.mode === 'tdm' ? 'Team Deathmatch' : 'Zombie Survival'} · ${esc(r.map)} · ${t.name}</p>
      <div class="endStats">${stats.map(([k, v]) => `<div><b>${v}</b><span>${esc(k)}</span></div>`).join('')}</div>
      ${(() => { const li = levelInfo(getProfile().xp || 0); return `<div class="lvCard" style="margin-top:12px;text-align:left"><div class="lvTop"><span class="lvNum">${li.level}</span><div><b>+${r.xp.toLocaleString()} XP</b><div class="lvName">${esc(rankName(li.level))}${r.levelUps.length ? ` · ranked up ${r.levelUps.length}×` : ''}</div></div></div><div class="lvBar"><i style="width:${(li.frac * 100).toFixed(1)}%"></i></div><small>${li.level >= MAX_LEVEL ? 'Max level · prestige from the Career tab' : `${li.into.toLocaleString()} / ${li.need.toLocaleString()} XP`}</small></div>`; })()}
      ${r.mode === 'tdm' ? (() => {
        const ord = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
        const place = r.place >= 0 ? `${ord(r.place + 1)} of ${r.teamSize} on your team` : '';
        return r.tbucks
          ? `<div class="tbCard win"><span class="tbCoin">T</span><div><b>+${r.tbucks} T-Bucks</b><small>${place} · spend them on loot boxes in the Store</small></div></div>`
          : `<div class="tbCard"><span class="tbCoin">T</span><div><b>No T-Bucks</b><small>${r.result === 'draw' ? 'Draws don\'t pay' : 'Only the winning team gets paid'}${place ? ' · you were ' + place : ''}</small></div></div>`;
      })() : ''}
      ${r.challenges.length ? `<h3>Unlocked this game</h3><ul>${r.challenges.map((c) => `<li>${esc(c.name)}</li>`).join('')}</ul>` : ''}`;
    $('endScreen').classList.add('on');
  }

  // secret dev-mode keybind: Ctrl + Alt + Shift + D
  let toastT = 0;
  const toast = (msg) => { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), Math.max(1800, msg.length * 55)); };
  addEventListener('keydown', (e) => {
    if (isDevCombo(e)) {
      e.preventDefault();
      const on = toggleDev();
      toast(on ? 'Dev mode on · press ` in a match for the debug menu' : 'Dev mode off');
      if (!on && debugMenu && debugMenu.open) debugMenu.toggle(false);
      if (menu && menu.visible) menu.show(menu.tab);
    } else if (e.code === 'Backquote' && game && isDev() && !game.ended) {
      e.preventDefault();
      debugMenu.toggle();
    }
  });

  $('btnResume').addEventListener('click', () => { if (game) { game.pause(false); game.requestLock(); } });

  // ---- change loadout mid-match (pause menu, or press L any time)
  const renderLoadPick = () => {
    const lo = getProfile().loadout;
    const list = (ids, slot) => `<div class="lpGrid">${ids.map((id) => `<button class="${lo[slot] === id ? 'on' : ''}" data-lp="${id}" data-slot="${slot}">${esc(WEAPONS[id].name)}<em>${WEAPONS[id].cls}</em></button>`).join('')}</div>`;
    const std = (ids) => ids.filter((id) => !SCAVENGED.includes(id));
    const scav = SCAVENGED.map((id) => { const w = WEAPONS[id]; return `<button class="${lo[w.slot] === id ? 'on' : ''}" data-lp="${id}" data-slot="${w.slot}">${esc(w.name)}<em>${w.cls}${w.slot === 'secondary' ? ' · 2nd' : ''}</em></button>`; }).join('');
    $('loadPickBody').innerHTML = `<h4>Primary</h4>${list(std(PRIMARIES), 'primary')}<h4>Secondary</h4>${list(std(SECONDARIES), 'secondary')}<h4>Scavenged</h4><div class="lpGrid">${scav}</div><h4>Melee <small>(V / F) · swaps right away</small></h4>${list(MELEE, 'melee')}`;
    $('loadPickSub').textContent = game && !game.isTdm ? 'Takes effect when you respawn or when the next wave starts.' : 'Takes effect when you respawn.';
  };
  const openLoadPick = (v) => {
    $('pauseMain').style.display = v ? 'none' : '';
    $('loadPick').style.display = v ? '' : 'none';
    if (v) renderLoadPick();
  };
  window.__openLoadout = () => { if (!game || game.ended) return; game.pause(true); openLoadPick(true); };
  $('btnLoadout').addEventListener('click', () => openLoadPick(true));
  $('btnLoadDone').addEventListener('click', () => openLoadPick(false));
  $('loadPickBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lp]'); if (!b || !game) return;
    getProfile().loadout[b.dataset.slot] = b.dataset.lp;
    saveProfile();
    game.loadoutChanged();
    renderLoadPick();
  });
  $('btnQuit').addEventListener('click', () => { openLoadPick(false); leaveGame(); });
  $('btnAgain').addEventListener('click', () => { const g = game; if (!g) return; const m = g.mapId, tm = g.teamId, md = g.mode; leaveGame(); deploy(m, tm, md); });
  $('btnMenu').addEventListener('click', leaveGame);

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    if (preview) preview.resize(innerWidth, innerHeight);
    if (game) game.resize(innerWidth, innerHeight);
  });

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    // a single bad frame should never freeze the whole game
    if (game) {
      try { game.update(dt); } catch (e) { if (!loop.errT || now - loop.errT > 2000) { console.error(e); loop.errT = now; } }
      game.render();
    }
    else { preview.update(dt); preview.render(renderer); }
  }
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
