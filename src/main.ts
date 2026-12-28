import './style.css';
import { AGENT_ORDER, AGENTS, DEFAULT_SETTINGS, WEAPONS } from './game/config';
import { BreachlineEngine } from './game/engine';
import { renderBuyMenuMarkup, renderMinimap, renderScoreboardMarkup } from './game/hud';
import { HangarCharacterViewer, type ViewerCamPreset, type ViewerPose } from './game/characterViewer';
import type { AbilitySlot, AgentId, Difficulty, GameMode, HudState, PlayerSettings, WeaponId, WeaponSlot } from './game/types';

const STORAGE_KEY = 'breachline_settings_v1';

function loadSettings(): PlayerSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(s: PlayerSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore storage limits
  }
}

const settings = loadSettings();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const els = {
  canvasWrap: $('game-canvas'),
  menu: $('menu-overlay'),
  hud: $('hud'),
  touchLayer: $('touch-layer'),
  mobileActions: $('mobile-actions'),
  moveZone: $('move-zone'),
  lookZone: $('look-zone'),
  joyBase: $('joy-base'),
  joyKnob: $('joy-knob'),
  crosshair: $('crosshair'),
  hitX: $('hit-x'),
  sniperScope: $('sniper-scope'),
  fxDamage: $('fx-damage'),
  fxHeal: $('fx-heal'),
  fxSlow: $('fx-slow'),
  fxFlash: $('fx-flash'),
  damageArc: $('damage-arc'),
  scoreAtk: $('score-atk'),
  scoreDef: $('score-def'),
  lblLeft: $('lbl-left'),
  lblRight: $('lbl-right'),
  clockBox: $('clock-box'),
  hudPhase: $('hud-phase'),
  hudTimer: $('hud-timer'),
  minimap: $<HTMLCanvasElement>('minimap'),
  btnBuy: $('btn-buy'),
  btnReady: $('btn-ready'),
  miniCreds: $('mini-creds'),
  killFeed: $('kill-feed'),
  centerBanner: $('center-banner'),
  bannerTitle: $('banner-title'),
  bannerSub: $('banner-sub'),
  spectateBar: $('spectate-bar'),
  spectateName: $('spectate-name'),
  actionProgress: $('action-progress'),
  apLabel: $('ap-label'),
  apFill: $('ap-fill'),
  btnSpikeAction: $('btn-spike-action'),
  spikeActionTxt: $('spike-action-txt'),
  lockHint: $('lock-hint'),
  hudHp: $('hud-hp'),
  hudHpFill: $('hud-hp-fill'),
  hudShield: $('hud-shield'),
  spikeCarryBadge: $('spike-carry-badge'),
  hudAmmo: $('hud-ammo'),
  hudRes: $('hud-res'),
  hudWeapon: $('hud-weapon'),
  slotPrimary: $('slot-primary'),
  slotSidearm: $('slot-sidearm'),
  slotMelee: $('slot-melee'),
  buyOverlay: $('buy-overlay'),
  scoreboardOverlay: $('scoreboard-overlay'),
  settingsOverlay: $('settings-overlay'),
  matchOverOverlay: $('matchover-overlay'),
  moTitle: $('mo-title'),
  moSub: $('mo-sub'),
  moKills: $('mo-kills'),
  moDeaths: $('mo-deaths'),
  moHs: $('mo-hs'),
  rotatePrompt: $('rotate-prompt'),
  agentGrid: $('agent-grid')
};

let rotateDismissed = false;
let lastBuySignature = '';
let lastFeedSignature = '';
let latestState: HudState | null = null;

function renderAgentCards() {
  els.agentGrid.innerHTML = AGENT_ORDER.map((id) => {
    const ag = AGENTS[id];
    const active = settings.agentId === id;
    return `
      <button class="agent-card ${active ? 'active' : ''}" data-agent="${id}" style="border-top-color: ${ag.accent}">
        <div class="ag-portrait-wrap">
          <img class="ag-portrait" src="/agents/${id}.jpg" alt="${ag.name}" loading="lazy" />
        </div>
        <div class="ag-body">
          <div class="ag-top">
            <span class="ag-name">${ag.name}</span>
            <span class="ag-role" style="color:${ag.accent}">${ag.role}</span>
          </div>
          <div class="ag-tag">${ag.tagline}</div>
          <div class="ag-chips">
            <span class="ag-chip">C · ${ag.abilities.C.name}</span>
            <span class="ag-chip">Q · ${ag.abilities.Q.name}</span>
            <span class="ag-chip">E · ${ag.abilities.E.name}</span>
            <span class="ag-chip">X · ${ag.abilities.X.name}</span>
          </div>
        </div>
      </button>`;
  }).join('');

  els.agentGrid.querySelectorAll<HTMLButtonElement>('[data-agent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.agent as AgentId;
      settings.agentId = id;
      saveSettings(settings);
      engine.updateSettings({ agentId: id });
      renderAgentCards();
    });
  });
}

function handleHud(s: HudState) {
  latestState = s;

  const inMenu = s.phase === 'menu';
  els.menu.classList.toggle('hidden', !inMenu);
  els.hud.classList.toggle('hidden', inMenu);
  els.crosshair.classList.toggle('hidden', inMenu || !s.isAlive || s.buyOpen || s.scoped || s.phase === 'match_over');
  els.sniperScope.classList.toggle('hidden', inMenu || !s.scoped || s.buyOpen || !s.isAlive);

  // Touch layer vs Desktop lock hint
  const showTouch = !inMenu && s.isTouchDevice && !s.buyOpen && s.phase !== 'match_over';
  els.touchLayer.classList.toggle('hidden', !showTouch);
  els.mobileActions.classList.toggle('hidden', !showTouch || !s.isAlive);
  els.lockHint.classList.toggle('hidden', inMenu || s.isTouchDevice || s.pointerLocked || s.buyOpen || s.phase === 'match_over');

  // Check portrait prompt on narrow vertical phones
  const portraitPhone = window.innerHeight > window.innerWidth && window.innerWidth < 760 && !rotateDismissed && !inMenu;
  els.rotatePrompt.classList.toggle('hidden', !portraitPhone);

  if (inMenu) return;

  // Top bar
  els.scoreAtk.textContent = String(s.scoreAttack);
  els.scoreDef.textContent = String(s.scoreDefend);
  els.lblLeft.textContent = s.mode === 'deathmatch' ? 'YOU' : 'ATK';
  els.lblRight.textContent = s.mode === 'deathmatch' ? 'FT20' : 'DEF';

  const spikePlanted = s.spikeState === 'planted';
  els.clockBox.classList.toggle('spike', spikePlanted);
  els.hudPhase.textContent = spikePlanted ? `SPIKE ${s.spikeSite ?? ''}` : s.phase === 'buy' ? 'BUY' : s.mode === 'deathmatch' ? 'DM' : `R${s.roundNumber}`;
  const tVal = spikePlanted ? s.spikeTimer : s.timer;
  els.hudTimer.textContent = tVal >= 60 ? `${Math.floor(tVal / 60)}:${String(Math.floor(tVal % 60)).padStart(2, '0')}` : tVal.toFixed(spikePlanted ? 1 : 0);

  // Minimap & Buy buttons
  renderMinimap(els.minimap, s, engine.getSpikePos(), engine.getWorldTime());
  const canBuy = s.phase === 'buy' || s.mode === 'deathmatch';
  els.btnBuy.classList.toggle('hidden', !canBuy);
  els.btnReady.classList.toggle('hidden', s.phase !== 'buy');
  els.miniCreds.textContent = s.mode === 'deathmatch' ? 'FREE' : `¤${s.credits}`;

  // Screen FX
  els.fxDamage.style.opacity = String(s.damageFlash);
  els.fxHeal.style.opacity = String(s.healFlash);
  els.fxSlow.style.opacity = String(s.slowAmount > 0 ? 0.65 : 0);
  els.fxFlash.style.opacity = String(s.flashAlpha);
  if (s.damageFlash > 0.08 && s.damageAngle !== null) {
    els.damageArc.classList.remove('hidden');
    els.damageArc.style.opacity = String(s.damageFlash);
    els.damageArc.style.transform = `rotate(${(-s.damageAngle * 180) / Math.PI}deg)`;
  } else {
    els.damageArc.classList.add('hidden');
  }

  // Dynamic crosshair
  const gapPx = Math.min(34, settings.crosshairGap + s.spread * 290);
  els.crosshair.style.setProperty('--ch-color', settings.crosshairColor);
  els.crosshair.style.setProperty('--ch-gap', `${gapPx}px`);
  els.crosshair.style.setProperty('--ch-len', `${settings.crosshairLength}px`);
  els.hitX.className = s.hitMarker === 'none' ? 'hit-x hidden' : `hit-x ${s.hitMarker}`;

  // Center banner
  const showBanner = Boolean(s.bannerTitle) && (s.phase === 'post' || s.phase === 'halftime' || s.phase === 'buy' || s.ultActive || s.spikeState === 'planted');
  els.centerBanner.classList.toggle('hidden', !showBanner || s.buyOpen || s.phase === 'match_over');
  if (showBanner) {
    els.centerBanner.className = s.bannerTone;
    els.bannerTitle.textContent = s.bannerTitle;
    els.bannerSub.textContent = s.bannerSub;
  }

  // Spectator
  els.spectateBar.classList.toggle('hidden', s.isAlive || !s.spectatingName || s.phase !== 'live');
  if (s.spectatingName) els.spectateName.textContent = s.spectatingName;

  // Progress bars (Plant / Defuse / Reload)
  if (s.plantProgress > 0.02 && s.spikeState === 'planting') {
    els.actionProgress.classList.remove('hidden');
    els.apLabel.textContent = 'PLANTING SPIKE';
    els.apFill.style.width = `${Math.round(s.plantProgress * 100)}%`;
    els.apFill.style.background = '#FFB830';
  } else if (s.defuseProgress > 0.02 && s.spikeState === 'planted') {
    els.actionProgress.classList.remove('hidden');
    els.apLabel.textContent = 'DEFUSING SPIKE';
    els.apFill.style.width = `${Math.round(s.defuseProgress * 100)}%`;
    els.apFill.style.background = '#22E6C3';
  } else if (s.reloading) {
    els.actionProgress.classList.remove('hidden');
    els.apLabel.textContent = 'RELOADING';
    els.apFill.style.width = `${Math.round(s.reloadProgress * 100)}%`;
    els.apFill.style.background = '#ECE8E1';
  } else {
    els.actionProgress.classList.add('hidden');
  }

  // Context Spike button
  const showActionBtn = s.canPlant || s.canDefuse;
  els.btnSpikeAction.classList.toggle('hidden', !showActionBtn || s.buyOpen);
  els.btnSpikeAction.classList.toggle('defuse', s.canDefuse);
  els.spikeActionTxt.textContent = s.canDefuse ? 'HOLD TO DEFUSE' : 'HOLD TO PLANT';

  // Status & weapon cluster
  els.hudHp.textContent = String(s.hp);
  els.hudHp.style.color = s.hp <= 30 ? '#FF4655' : '#ECE8E1';
  els.hudHpFill.style.width = `${Math.max(0, Math.min(100, s.hp))}%`;
  els.hudHpFill.style.background = s.hp <= 30 ? '#FF4655' : '#ECE8E1';
  els.hudShield.textContent = String(s.shield);
  els.spikeCarryBadge.classList.toggle('hidden', !s.hasSpike);

  const wDef = WEAPONS[s.weaponId];
  els.hudWeapon.textContent = s.ultActive ? 'BLADESTORM' : wDef.name;
  els.hudAmmo.textContent = wDef.magSize === 0 && !s.ultActive ? '∞' : String(s.ammo);
  els.hudRes.textContent = wDef.magSize === 0 && !s.ultActive ? '' : String(s.reserve);
  els.slotPrimary.classList.toggle('active', s.slot === 'primary');
  els.slotPrimary.classList.toggle('hidden', !s.hasPrimary);
  els.slotSidearm.classList.toggle('active', s.slot === 'sidearm');
  els.slotMelee.classList.toggle('active', s.slot === 'melee');

  // Abilities bar
  const ag = AGENTS[settings.agentId];
  (['C', 'Q', 'E', 'X'] as AbilitySlot[]).forEach((slot) => {
    const btn = $(`ab-${slot}`);
    const ab = ag.abilities[slot];
    const nameEl = btn.querySelector('.ab-name')!;
    nameEl.textContent = ab.name;
    const cntEl = $(`ab-${slot}-cnt`);
    if (slot === 'X') {
      const ready = s.ultPoints >= s.ultRequired;
      btn.classList.toggle('ready-ult', ready);
      btn.classList.toggle('empty', !ready);
      cntEl.textContent = ready ? 'READY' : `${s.ultPoints}/${s.ultRequired}`;
    } else {
      const cd = Math.ceil(s.abilityCooldowns[slot]);
      const charges = s.abilityCharges[slot];
      btn.classList.toggle('empty', charges <= 0 || cd > 0);
      cntEl.textContent = cd > 0 ? `${cd}s` : String(charges);
    }
  });

  // Kill feed
  const feedSig = s.killFeed.map((f) => f.id).join(',');
  if (feedSig !== lastFeedSignature) {
    lastFeedSignature = feedSig;
    els.killFeed.innerHTML = s.killFeed
      .map(
        (f) =>
          `<div class="kf-item ${f.killerTeam === s.playerTeam ? 'ally' : ''}">
            <span>${f.killerName}</span>
            ${f.headshot ? '<span class="kf-hs">HS</span>' : '<span style="opacity:.5">▸</span>'}
            <span>${f.victimName}</span>
          </div>`
      )
      .join('');
  }

  // Buy menu overlay
  els.buyOverlay.classList.toggle('hidden', !s.buyOpen);
  if (s.buyOpen) {
    const sig = `${s.credits}|${s.primaryId}|${s.sidearmId}|${s.shield}|${s.abilityCharges.C}${s.abilityCharges.Q}${s.abilityCharges.E}|${Math.ceil(s.timer)}`;
    if (sig !== lastBuySignature) {
      lastBuySignature = sig;
      els.buyOverlay.innerHTML = renderBuyMenuMarkup(s, settings.agentId);
      bindBuyEvents();
    }
  } else {
    lastBuySignature = '';
  }

  // Scoreboard
  els.scoreboardOverlay.classList.toggle('hidden', !s.scoreboardOpen);
  if (s.scoreboardOpen) {
    els.scoreboardOverlay.innerHTML = renderScoreboardMarkup(s);
  }

  // Match over
  const over = s.phase === 'match_over';
  els.matchOverOverlay.classList.toggle('hidden', !over);
  if (over) {
    els.moTitle.textContent = s.bannerTitle || 'MATCH OVER';
    els.moSub.textContent = s.bannerSub || '';
    els.moKills.textContent = String(s.kills);
    els.moDeaths.textContent = String(s.deaths);
    els.moHs.textContent = `${s.kills > 0 ? Math.round((s.headshots / s.kills) * 100) : 0}%`;
  }
}

function bindBuyEvents() {
  els.buyOverlay.querySelectorAll<HTMLButtonElement>('[data-buy-weapon]').forEach((btn) => {
    btn.addEventListener('click', () => engine.buyWeapon(btn.dataset.buyWeapon as WeaponId));
  });
  els.buyOverlay.querySelectorAll<HTMLButtonElement>('[data-buy-shield]').forEach((btn) => {
    btn.addEventListener('click', () => engine.buyShield(btn.dataset.buyShield as 'light' | 'heavy'));
  });
  els.buyOverlay.querySelectorAll<HTMLButtonElement>('[data-buy-ability]').forEach((btn) => {
    btn.addEventListener('click', () => engine.buyAbility(btn.dataset.buyAbility as AbilitySlot));
  });
  els.buyOverlay.querySelector('[data-action="close-buy"]')?.addEventListener('click', () => {
    engine.setBuyOpen(false);
    if (latestState?.phase === 'buy') engine.skipBuyPhase();
  });
}

const engine = new BreachlineEngine(els.canvasWrap, settings, handleHud);
renderAgentCards();

// Menu selectors
document.querySelectorAll<HTMLButtonElement>('#mode-group .seg-btn').forEach((btn) => {
  btn.classList.toggle('active', btn.dataset.mode === settings.mode);
  btn.addEventListener('click', () => {
    settings.mode = btn.dataset.mode as GameMode;
    document.querySelectorAll('#mode-group .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    saveSettings(settings);
    engine.updateSettings({ mode: settings.mode });
  });
});

document.querySelectorAll<HTMLButtonElement>('#diff-group .seg-btn').forEach((btn) => {
  btn.classList.toggle('active', btn.dataset.diff === settings.difficulty);
  btn.addEventListener('click', () => {
    settings.difficulty = btn.dataset.diff as Difficulty;
    document.querySelectorAll('#diff-group .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    saveSettings(settings);
    engine.updateSettings({ difficulty: settings.difficulty });
  });
});

document.querySelectorAll<HTMLButtonElement>('#ft-group .seg-btn').forEach((btn) => {
  btn.classList.toggle('active', Number(btn.dataset.ft) === settings.targetRounds);
  btn.addEventListener('click', () => {
    settings.targetRounds = Number(btn.dataset.ft) as 5 | 7;
    document.querySelectorAll('#ft-group .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    saveSettings(settings);
    engine.updateSettings({ targetRounds: settings.targetRounds });
  });
});

async function tryFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
      const ori = screen.orientation as unknown as { lock?: (m: string) => Promise<void> };
      await ori?.lock?.('landscape').catch(() => {});
    } else {
      await document.exitFullscreen?.();
    }
  } catch {
    // ignore fullscreen restriction
  }
}

$('btn-play').addEventListener('click', () => {
  engine.startMatch();
  if (engine['isTouchDevice']) {
    tryFullscreen();
  }
});
$('btn-rematch').addEventListener('click', () => engine.startMatch());
$('btn-home').addEventListener('click', () => engine.returnToMenu());
$('btn-menu-fs').addEventListener('click', tryFullscreen);
$('btn-fullscreen').addEventListener('click', tryFullscreen);
$('btn-buy').addEventListener('click', () => engine.setBuyOpen(!latestState?.buyOpen));
$('btn-ready').addEventListener('click', () => engine.skipBuyPhase());
$('btn-mute').addEventListener('click', () => {
  settings.muted = !settings.muted;
  $('btn-mute').textContent = settings.muted ? 'OFF' : 'SFX';
  saveSettings(settings);
  engine.updateSettings({ muted: settings.muted });
});
$('btn-score').addEventListener('click', () => engine.setScoreboardOpen(!latestState?.scoreboardOpen));
$('btn-menu').addEventListener('click', () => engine.returnToMenu());
$('btn-dismiss-rotate').addEventListener('click', () => {
  rotateDismissed = true;
  els.rotatePrompt.classList.add('hidden');
});

// Weapon slots & abilities
document.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    engine.switchSlot(btn.dataset.slot as WeaponSlot);
  });
});
document.querySelectorAll<HTMLButtonElement>('[data-ab]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    engine.useAbility(btn.dataset.ab as AbilitySlot);
  });
});

// Hold to Plant/Defuse
els.btnSpikeAction.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  engine.setHoldingAction(true);
});
window.addEventListener('pointerup', () => engine.setHoldingAction(false));

// Settings modal wiring
const inpSens = $<HTMLInputElement>('inp-sens');
const valSens = $('val-sens');
const inpAutofire = $<HTMLInputElement>('inp-autofire');
const inpGyro = $<HTMLInputElement>('inp-gyro');
const inpQuality = $<HTMLInputElement>('inp-quality');
const inpCh = $<HTMLInputElement>('inp-ch');
const valCh = $('val-ch');

function syncSettingsUI() {
  inpSens.value = String(settings.sensitivity);
  valSens.textContent = settings.sensitivity.toFixed(2);
  inpAutofire.checked = settings.autoFire;
  inpGyro.checked = settings.gyroAim;
  inpQuality.checked = settings.quality === 'high';
  inpCh.value = String(settings.crosshairLength);
  valCh.textContent = String(settings.crosshairLength);
  $('btn-mute').textContent = settings.muted ? 'OFF' : 'SFX';
}
syncSettingsUI();

const openSettings = () => els.settingsOverlay.classList.remove('hidden');
$('btn-settings').addEventListener('click', openSettings);
$('btn-menu-settings').addEventListener('click', openSettings);
$('btn-close-settings').addEventListener('click', () => els.settingsOverlay.classList.add('hidden'));

inpSens.addEventListener('input', () => {
  settings.sensitivity = Number(inpSens.value);
  valSens.textContent = settings.sensitivity.toFixed(2);
  saveSettings(settings);
  engine.updateSettings({ sensitivity: settings.sensitivity });
});
inpAutofire.addEventListener('change', () => {
  settings.autoFire = inpAutofire.checked;
  saveSettings(settings);
  engine.updateSettings({ autoFire: settings.autoFire });
});
inpQuality.addEventListener('change', () => {
  settings.quality = inpQuality.checked ? 'high' : 'low';
  saveSettings(settings);
  engine.updateSettings({ quality: settings.quality });
});
inpCh.addEventListener('input', () => {
  settings.crosshairLength = Number(inpCh.value);
  valCh.textContent = String(settings.crosshairLength);
  saveSettings(settings);
  engine.updateSettings({ crosshairLength: settings.crosshairLength });
});
document.querySelectorAll<HTMLButtonElement>('.swatch').forEach((sw) => {
  sw.addEventListener('click', () => {
    settings.crosshairColor = sw.dataset.color || '#22E6C3';
    saveSettings(settings);
    engine.updateSettings({ crosshairColor: settings.crosshairColor });
  });
});

// Optional phone Gyro Aim (supports iOS 13+ permission request)
let lastBeta: number | null = null;
let lastGamma: number | null = null;
const onOrientation = (e: DeviceOrientationEvent) => {
  if (!settings.gyroAim || !latestState || latestState.phase === 'menu' || latestState.buyOpen) return;
  if (e.beta === null || e.gamma === null) return;
  if (lastBeta !== null && lastGamma !== null) {
    const isLandscape = window.innerWidth > window.innerHeight;
    const dx = isLandscape ? (e.beta - lastBeta) * 6 : (e.gamma - lastGamma) * 6;
    const dy = isLandscape ? (e.gamma - lastGamma) * 5 : (e.beta - lastBeta) * 5;
    engine.addLookDelta(-dx, dy);
  }
  lastBeta = e.beta;
  lastGamma = e.gamma;
};
window.addEventListener('deviceorientation', onOrientation);
inpGyro.addEventListener('change', async () => {
  if (inpGyro.checked) {
    const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          inpGyro.checked = false;
          return;
        }
      } catch {
        inpGyro.checked = false;
        return;
      }
    }
  }
  settings.gyroAim = inpGyro.checked;
  lastBeta = null;
  lastGamma = null;
  saveSettings(settings);
  engine.updateSettings({ gyroAim: settings.gyroAim });
});

// --- Mobile Floating Joystick ---
let moveTouchId: number | null = null;
let joyCenter = { x: 0, y: 0 };
const JOY_MAX = 42;

els.moveZone.addEventListener('touchstart', (e) => {
  e.preventDefault();
  engine.audio.unlock();
  if (moveTouchId !== null) return;
  const t = e.changedTouches[0];
  moveTouchId = t.identifier;
  joyCenter = { x: t.clientX, y: t.clientY };
  els.joyBase.classList.remove('hidden');
  els.joyBase.style.left = `${t.clientX}px`;
  els.joyBase.style.top = `${t.clientY}px`;
  els.joyKnob.style.transform = `translate(0px, 0px)`;
}, { passive: false });

els.moveZone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier !== moveTouchId) continue;
    const dx = t.clientX - joyCenter.x;
    const dy = t.clientY - joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_MAX, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    els.joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
    engine.setMoveJoystick(kx / JOY_MAX, ky / JOY_MAX);
  }
}, { passive: false });

const endJoy = (e: TouchEvent) => {
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === moveTouchId) {
      moveTouchId = null;
      els.joyBase.classList.add('hidden');
      engine.setMoveJoystick(0, 0);
    }
  }
};
els.moveZone.addEventListener('touchend', endJoy);
els.moveZone.addEventListener('touchcancel', endJoy);

// --- Mobile Look Zone ---
let lookTouchId: number | null = null;
let lastLook = { x: 0, y: 0 };

els.lookZone.addEventListener('touchstart', (e) => {
  e.preventDefault();
  engine.audio.unlock();
  if (lookTouchId !== null) return;
  const t = e.changedTouches[0];
  lookTouchId = t.identifier;
  lastLook = { x: t.clientX, y: t.clientY };
}, { passive: false });

els.lookZone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier !== lookTouchId) continue;
    engine.addLookDelta(t.clientX - lastLook.x, t.clientY - lastLook.y);
    lastLook = { x: t.clientX, y: t.clientY };
  }
}, { passive: false });

const endLook = (e: TouchEvent) => {
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === lookTouchId) lookTouchId = null;
  }
};
els.lookZone.addEventListener('touchend', endLook);
els.lookZone.addEventListener('touchcancel', endLook);

// --- Mobile Fire button supports drag-to-aim recoil control! ---
let fireTouchId: number | null = null;
let fireLast = { x: 0, y: 0 };
const btnFire = $('btn-fire');
btnFire.addEventListener('touchstart', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const t = e.changedTouches[0];
  fireTouchId = t.identifier;
  fireLast = { x: t.clientX, y: t.clientY };
  engine.setManualFire(true);
}, { passive: false });
btnFire.addEventListener('touchmove', (e) => {
  e.preventDefault();
  e.stopPropagation();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier !== fireTouchId) continue;
    engine.addLookDelta(t.clientX - fireLast.x, t.clientY - fireLast.y);
    fireLast = { x: t.clientX, y: t.clientY };
  }
}, { passive: false });
const endFire = (e: TouchEvent) => {
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === fireTouchId) {
      fireTouchId = null;
      engine.setManualFire(false);
    }
  }
};
btnFire.addEventListener('touchend', endFire);
btnFire.addEventListener('touchcancel', endFire);

$('btn-ads').addEventListener('touchstart', (e) => {
  e.preventDefault();
  e.stopPropagation();
  engine.toggleAds();
}, { passive: false });
$('btn-reload').addEventListener('touchstart', (e) => {
  e.preventDefault();
  e.stopPropagation();
  engine.triggerReload();
}, { passive: false });
$('btn-jump').addEventListener('touchstart', (e) => {
  e.preventDefault();
  e.stopPropagation();
  engine.triggerJump();
}, { passive: false });
let crouchOn = false;
$('btn-crouch').addEventListener('touchstart', (e) => {
  e.preventDefault();
  e.stopPropagation();
  crouchOn = !crouchOn;
  $('btn-crouch').classList.toggle('active', crouchOn);
  engine.setCrouch(crouchOn);
}, { passive: false });

// --- Desktop Keyboard & Mouse controls ---
window.addEventListener('keydown', (e) => {
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  engine.onKeyDown(e.code);
});
window.addEventListener('keyup', (e) => engine.onKeyUp(e.code));

els.canvasWrap.addEventListener('mousedown', (e) => {
  if (!latestState || latestState.phase === 'menu' || latestState.buyOpen || latestState.phase === 'match_over') return;
  if (!latestState.pointerLocked && !latestState.isTouchDevice) {
    engine.requestPointerLock();
    return;
  }
  if (e.button === 0) engine.setManualFire(true);
  else if (e.button === 2) engine.toggleAds(true);
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) engine.setManualFire(false);
  else if (e.button === 2) engine.toggleAds(false);
});
window.addEventListener('contextmenu', (e) => {
  if (latestState && latestState.phase !== 'menu') e.preventDefault();
});
window.addEventListener('mousemove', (e) => {
  if (latestState?.pointerLocked) {
    engine.addLookDelta(e.movementX, e.movementY);
  }
});

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Optional sponsorship badge (disabled by default in public/sponsor.json)
fetch('/sponsor.json')
  .then((res) => (res.ok ? res.json() : null))
  .then((cfg: { enabled?: boolean; label?: string; name?: string; url?: string; logoUrl?: string } | null) => {
    if (!cfg || !cfg.enabled || !cfg.name) return;
    const badge = document.getElementById('sponsor-badge') as HTMLAnchorElement | null;
    const labelEl = document.getElementById('sponsor-label');
    const nameEl = document.getElementById('sponsor-name');
    const logoEl = document.getElementById('sponsor-logo') as HTMLImageElement | null;
    if (!badge || !labelEl || !nameEl) return;
    labelEl.textContent = cfg.label || 'PRESENTED BY';
    nameEl.textContent = cfg.name;
    if (cfg.url && /^https?:\/\//i.test(cfg.url)) badge.href = cfg.url;
    else badge.removeAttribute('href');
    if (logoEl && cfg.logoUrl && /^(https?:\/\/|\/)/i.test(cfg.logoUrl)) {
      logoEl.src = cfg.logoUrl;
      logoEl.alt = cfg.name;
      logoEl.classList.remove('hidden');
    }
    badge.classList.remove('hidden');
  })
  .catch(() => {});

// --- Hangar 3D Character Viewer Modal (lazy WebGL context) ---
const viewerOverlay = $('viewer-overlay');
const viewerCanvasWrap = $('viewer-canvas');
const viewerConcept = $<HTMLImageElement>('viewer-concept');
const viewerTitle = $('viewer-title');
const viewerCamGroup = $('viewer-cam-group');
const viewerPoseGroup = $('viewer-pose-group');
let charViewer: HangarCharacterViewer | null = null;
let viewerMode: 'concept' | '3d' = 'concept';
let viewerAgent: AgentId = settings.agentId;

function syncViewerAgent(id: AgentId) {
  viewerAgent = id;
  viewerTitle.textContent = AGENTS[id].name;
  viewerConcept.src = `/agents/${id}.jpg`;
  viewerConcept.alt = `${AGENTS[id].name} full-body concept`;
  document.querySelectorAll('#viewer-agents-group .seg-btn').forEach((b) => {
    b.classList.toggle('active', (b as HTMLElement).dataset.vagent === id);
  });
  if (charViewer) charViewer.setAgent(id);
}

function setViewerMode(mode: 'concept' | '3d') {
  viewerMode = mode;
  const is3d = mode === '3d';
  viewerConcept.classList.toggle('hidden', is3d);
  viewerCanvasWrap.classList.toggle('hidden', !is3d);
  viewerCamGroup.classList.toggle('hidden', !is3d);
  viewerPoseGroup.classList.toggle('hidden', !is3d);
  document.querySelectorAll('#viewer-mode-group .seg-btn').forEach((b) => {
    b.classList.toggle('active', (b as HTMLElement).dataset.vmode === mode);
  });
  if (is3d) {
    if (!charViewer) {
      charViewer = new HangarCharacterViewer(viewerCanvasWrap);
      charViewer.setAgent(viewerAgent);
    }
    charViewer.start();
  } else {
    charViewer?.stop();
  }
}

$('btn-open-viewer').addEventListener('click', () => {
  viewerOverlay.classList.remove('hidden');
  syncViewerAgent(settings.agentId);
  setViewerMode(viewerMode);
});
$('btn-close-viewer').addEventListener('click', () => {
  viewerOverlay.classList.add('hidden');
  charViewer?.stop();
});
document.querySelectorAll<HTMLButtonElement>('#viewer-mode-group .seg-btn').forEach((b) => {
  b.addEventListener('click', () => setViewerMode((b.dataset.vmode as 'concept' | '3d') || 'concept'));
});
document.querySelectorAll<HTMLButtonElement>('#viewer-agents-group .seg-btn').forEach((b) => {
  b.addEventListener('click', () => syncViewerAgent(b.dataset.vagent as AgentId));
});
document.querySelectorAll<HTMLButtonElement>('#viewer-cam-group .seg-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#viewer-cam-group .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    charViewer?.setPreset(b.dataset.vcam as ViewerCamPreset);
  });
});
document.querySelectorAll<HTMLButtonElement>('#viewer-pose-group .seg-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#viewer-pose-group .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    charViewer?.setPose(b.dataset.vpose as ViewerPose);
  });
});
window.addEventListener('resize', () => {
  if (!viewerOverlay.classList.contains('hidden')) charViewer?.resize();
});
