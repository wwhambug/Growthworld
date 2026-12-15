// 몽글 아일랜드 — 게임 루프·조작·전투·성장·저장·UI

import * as THREE from '../lib/three.module.min.js';
import { BALANCE } from '../data/balance.js';
import {
  expNeed,
  statsFor,
  applyExp,
  defaultState,
  sanitizeSave,
  isZoneUnlocked,
  zoneIndexAt,
  terrainHeight,
  gatherDuration,
  gatherRoll,
  objectiveText,
  clamp,
  MATERIAL_KEYS,
} from './core.js';
import { createWorld } from './world.js';

const KEY = BALANCE.save.key;
const MUTE_KEY = `${KEY}.muted`;
const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
const camDir = new THREE.Vector3();
const rightV = new THREE.Vector3();
const moveV = new THREE.Vector3();

// ── 상태 ─────────────────────────────────────────────────
let state = loadState();
let stats = statsFor(state.level);

const $ = (id) => document.getElementById(id);
const ui = {
  lvLabel: $('lv-label'),
  zoneTag: $('zone-tag'),
  xpFill: $('xp-fill'),
  xpText: $('xp-text'),
  hpFill: $('hp-fill'),
  hpText: $('hp-text'),
  mat: { wood: $('mat-wood'), scrap: $('mat-scrap'), ore: $('mat-ore') },
  objective: $('objective'),
  toasts: $('toasts'),
  hint: $('hint'),
  banner: $('banner'),
  bannerTitle: $('banner-title'),
  bannerList: $('banner-list'),
  death: $('death'),
  fxlayer: $('fxlayer'),
  stick: $('stick'),
  knob: $('stick-knob'),
  btnAction: $('btn-action'),
  btnSkill: $('btn-skill'),
  actionRing: $('action-ring'),
  skillRing: $('skill-ring'),
  sound: $('btn-sound'),
  start: $('start-card'),
  startBtn: $('btn-start'),
  enemyBar: $('enemy-bar'),
  lockHint: $('lock-hint'),
  enemyFill: $('enemy-fill'),
  skillIcon: $('skill-icon'),
};

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    return sanitizeSave(JSON.parse(raw));
  } catch (err) {
    return defaultState();
  }
}

let saveDirty = false;
const markDirty = () => {
  saveDirty = true;
};
function saveNow() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveDirty = false;
  } catch (err) {
    /* 저장 실패가 게임을 멈추지는 않게 */
  }
}
window.addEventListener('pagehide', () => saveNow());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNow();
});

// ── 월드 ─────────────────────────────────────────────────
const canvas = $('scene');
const world = createWorld(canvas);
const player = world.player;

for (let zi = 1; zi < BALANCE.zones.length; zi += 1) {
  if (isZoneUnlocked(zi, state.level)) world.setGateOpen(zi, true);
}

player.x = BALANCE.world.spawn.x;
player.z = BALANCE.world.spawn.z;
player.y = terrainHeight(player.x, player.z);

// ── 사운드 ───────────────────────────────────────────────
let actx = null;
let muted = localStorage.getItem(MUTE_KEY) === '1';
function audio() {
  if (muted) return null;
  if (!actx && typeof window.AudioContext === 'function') {
    try {
      actx = new window.AudioContext();
    } catch (err) {
      actx = null;
    }
  }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur = 0.12, type = 'sine', gain = 0.05, delay = 0) {
  const ctx = audio();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}
const sfx = {
  gather: () => {
    tone(560, 0.1, 'triangle', 0.05);
    tone(780, 0.12, 'triangle', 0.04, 0.07);
  },
  hit: () => {
    tone(190, 0.08, 'square', 0.03);
    tone(120, 0.11, 'sawtooth', 0.025, 0.03);
  },
  hurt: () => tone(150, 0.2, 'sawtooth', 0.045),
  levelup: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.05, i * 0.09)),
  unlock: () => [392, 523, 659].forEach((f, i) => tone(f, 0.3, 'sine', 0.045, i * 0.12)),
  skill: () => {
    tone(320, 0.18, 'sawtooth', 0.035);
    tone(920, 0.16, 'sine', 0.03, 0.06);
  },
  die: () => [400, 320, 240].forEach((f, i) => tone(f, 0.24, 'triangle', 0.045, i * 0.12)),
};
function updateSoundButton() {
  ui.sound.textContent = muted ? '🔇' : '🔊';
}
updateSoundButton();
ui.sound.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  muted = !muted;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  updateSoundButton();
  if (!muted) tone(720, 0.1, 'sine', 0.05);
});

// ── UI 도우미 ────────────────────────────────────────────
function toast(text, cls = '') {
  const el = document.createElement('div');
  el.className = `toast ${cls}`;
  el.textContent = text;
  ui.toasts.appendChild(el);
  setTimeout(() => el.remove(), BALANCE.ui.toastMs);
  while (ui.toasts.children.length > 4) ui.toasts.firstChild.remove();
}

function floatText(wx, wy, wz, text, cls = '') {
  tmpV.set(wx, wy, wz).project(world.camera);
  if (tmpV.z > 1) return;
  const x = (tmpV.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-tmpV.y * 0.5 + 0.5) * window.innerHeight;
  const el = document.createElement('div');
  el.className = `float ${cls}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  ui.fxlayer.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

let bannerTimer = 0;
function showBanner(title, lines, cls = '') {
  ui.bannerTitle.textContent = title;
  ui.bannerList.innerHTML = '';
  for (const line of lines) {
    const div = document.createElement('div');
    div.className = 'banner-line';
    div.textContent = line;
    ui.bannerList.appendChild(div);
  }
  ui.banner.className = `show ${cls}`;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    ui.banner.className = cls;
  }, 2500);
}

// ── HUD ─────────────────────────────────────────────────
const hud = { level: -1, exp: -1, hp: -1, mats: '', zone: -2, obj: '', cd: -1, glyph: '' };

function syncHud() {
  if (hud.level !== state.level) {
    hud.level = state.level;
    ui.lvLabel.textContent = `Lv.${state.level}`;
  }

  const need = expNeed(state.level);
  const atMax = state.level >= BALANCE.player.maxLevel;
  const pct = atMax ? 100 : clamp((state.exp / need) * 100, 0, 100);
  const pctKey = Math.round(pct);
  if (hud.exp !== pctKey) {
    hud.exp = pctKey;
    ui.xpFill.style.width = `${pct}%`;
    ui.xpText.textContent = atMax ? 'MAX' : `${state.exp} / ${need}`;
  }

  const hpPct = clamp((state.hp / stats.maxHp) * 100, 0, 100);
  const hpKey = Math.round(hpPct);
  if (hud.hp !== hpKey) {
    hud.hp = hpKey;
    ui.hpFill.style.width = `${hpPct}%`;
    ui.hpFill.classList.toggle('low', hpPct < 30);
    ui.hpText.textContent = `${Math.max(0, Math.ceil(state.hp))} / ${stats.maxHp}`;
  }

  const matsKey = MATERIAL_KEYS.map((k) => state.mats[k]).join(',');
  if (hud.mats !== matsKey) {
    hud.mats = matsKey;
    for (const k of MATERIAL_KEYS) ui.mat[k].textContent = state.mats[k];
  }

  const zi = zoneIndexAt(player.x, player.z);
  if (hud.zone !== zi) {
    hud.zone = zi;
    ui.zoneTag.textContent = zi >= 0 ? BALANCE.zones[zi].name : '바다가 보이는 언덕';
    if (zi > 0) ui.zoneTag.classList.add('new');
    else ui.zoneTag.classList.remove('new');
  }

  const obj = objectiveText(state.level);
  if (hud.obj !== obj) {
    hud.obj = obj;
    ui.objective.textContent = obj;
  }

  // 스킬 버튼 상태
  if (state.skillUnlocked) {
    const cdPct = skillCd > 0 ? (skillCd / BALANCE.skill.cooldown) * 100 : 0;
    const rounded = Math.ceil(cdPct / 5) * 5;
    if (hud.cd !== rounded) {
      hud.cd = rounded;
      ui.skillRing.style.background = `conic-gradient(rgba(30,40,70,0.55) ${cdPct}%, rgba(255,255,255,0) ${cdPct}%)`;
      ui.btnSkill.classList.toggle('cooling', skillCd > 0);
    }
  } else if (hud.cd !== -2) {
    hud.cd = -2;
    ui.skillRing.style.background = 'rgba(30,40,70,0.5)';
    ui.btnSkill.classList.add('locked');
    ui.skillIcon.textContent = '🔒';
    ui.btnSkill.title = `Lv.${BALANCE.skill.unlockLevel} 스킬 해금`;
  }
}

// ── 입력 ─────────────────────────────────────────────────
const input = {
  keys: new Set(),
  stick: { id: null, active: false, bx: 0, by: 0, dx: 0, dy: 0 },
  look: { id: null, active: false, lastX: 0, moved: 0 },
  action: false,
  actionPointer: null,
};

let cameraYaw = BALANCE.camera.yaw;
let dragYaw = 0;

function inputVector() {
  let x = 0;
  let y = 0;
  const k = input.keys;
  if (k.has('a') || k.has('arrowleft')) x -= 1;
  if (k.has('d') || k.has('arrowright')) x += 1;
  if (k.has('w') || k.has('arrowup')) y += 1;
  if (k.has('s') || k.has('arrowdown')) y -= 1;
  if (input.stick.active) {
    x += input.stick.dx;
    y += -input.stick.dy;
  }
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y, len: Math.min(1, len) };
}

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'e', 'q', 'shift'].includes(key)) {
    e.preventDefault();
  }
  if (key === ' ') input.action = true;
  else if (key === 'e') input.action = true;
  else if (key === 'q' || key === 'shift') castSkill();
  else input.keys.add(key);
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (key === ' ' || key === 'e') input.action = false;
  input.keys.delete(key);
});

// 조이스틱 (왼쪽 아래 = 이동)
const STICK_R = 58;
function placeStick(x, y) {
  ui.stick.style.transform = `translate(${x - 70}px, ${y - 70}px)`;
  ui.stick.classList.add('active');
}
function restStick() {
  ui.stick.classList.remove('active');
  ui.stick.style.transform = '';
  ui.knob.style.transform = 'translate(0px, 0px)';
}

window.addEventListener(
  'pointerdown',
  (e) => {
    if (e.target.closest('button') || e.target.closest('#start-card')) return;
    const half = window.innerWidth * 0.55;
    if (e.clientX < half && e.clientY > window.innerHeight * 0.42 && input.stick.id === null) {
      input.stick.id = e.pointerId;
      input.stick.active = true;
      input.stick.bx = e.clientX;
      input.stick.by = e.clientY;
      input.stick.dx = 0;
      input.stick.dy = 0;
      placeStick(e.clientX, e.clientY);
    } else if (e.clientX >= half && input.look.id === null) {
      input.look.id = e.pointerId;
      input.look.active = true;
      input.look.lastX = e.clientX;
      input.look.moved = 0;
    }
  },
  { passive: true }
);

window.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerId === input.stick.id && input.stick.active) {
      let dx = (e.clientX - input.stick.bx) / STICK_R;
      let dy = (e.clientY - input.stick.by) / STICK_R;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      input.stick.dx = dx;
      input.stick.dy = dy;
      ui.knob.style.transform = `translate(${dx * 42}px, ${dy * 42}px)`;
    } else if (e.pointerId === input.look.id && input.look.active) {
      const dx = e.clientX - input.look.lastX;
      input.look.lastX = e.clientX;
      input.look.moved += Math.abs(dx);
      dragYaw = clamp(dragYaw - dx * 0.006, -BALANCE.camera.orbitRange, BALANCE.camera.orbitRange);
    }
  },
  { passive: true }
);

function endPointer(e) {
  if (e.pointerId === input.stick.id) {
    input.stick.id = null;
    input.stick.active = false;
    input.stick.dx = 0;
    input.stick.dy = 0;
    restStick();
  }
  if (e.pointerId === input.look.id) {
    input.look.id = null;
    input.look.active = false;
  }
}
window.addEventListener('pointerup', endPointer, { passive: true });
window.addEventListener('pointercancel', endPointer, { passive: true });

// 행동 버튼(채집/공격), 스킬 버튼
ui.btnAction.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  input.action = true;
  input.actionPointer = e.pointerId;
  ui.btnAction.classList.add('pressed');
});
function endAction(e) {
  if (input.actionPointer !== null && e.pointerId !== input.actionPointer) return;
  input.action = false;
  input.actionPointer = null;
  ui.btnAction.classList.remove('pressed');
}
ui.btnAction.addEventListener('pointerup', endAction);
ui.btnAction.addEventListener('pointercancel', endAction);
ui.btnAction.addEventListener('pointerleave', endAction);
ui.btnAction.addEventListener('contextmenu', (e) => e.preventDefault());

ui.btnSkill.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  castSkill();
});

// ── 전투/채집 상태 ───────────────────────────────────────
let attackCd = 0;
let skillCd = 0;
let gatherNode = null;
let gatherT = 0;
let invln = 0;
let dead = false;
let respawnAt = 0;
let targetNode = null;
let targetMonster = null;

function nearestNode() {
  let best = null;
  let bestD = BALANCE.player.reachHarvest;
  for (const n of world.nodes) {
    if (!n.ready) continue;
    const d = Math.hypot(n.x - player.x, n.z - player.z);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

function nearestMonster() {
  let best = null;
  let bestD = BALANCE.player.reachAttack;
  for (const m of world.monsters) {
    if (!m.alive) continue;
    const d = Math.hypot(m.x - player.x, m.z - player.z);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

function hitMonster(m, dmg, fromSkill = false) {
  m.hp -= dmg;
  m.hitFlash = 0.16;
  const ang = Math.atan2(m.x - player.x, m.z - player.z);
  if (!fromSkill) {
    m.x += Math.sin(ang) * BALANCE.monsters.knockback * 0.18;
    m.z += Math.cos(ang) * BALANCE.monsters.knockback * 0.18;
  }
  world.burst(m.x, terrainHeight(m.x, m.z) + 0.9, m.z, fromSkill ? '#d9ccff' : '#ffd166', 6, 2.6, 2.4);
  floatText(m.x, terrainHeight(m.x, m.z) + 1.5, m.z, `-${Math.round(dmg)}`, fromSkill ? 'skill' : 'dmg');
  if (m.hp <= 0) killMonster(m);
}

function killMonster(m) {
  m.alive = false;
  m.hp = 0;
  m.respawnAt = nowSec + BALANCE.monsters.respawnSec;
  world.burst(m.x, terrainHeight(m.x, m.z) + 0.7, m.z, '#ffb3d1', 16, 3.6, 3.4);
  const exp = m.exp;
  state.defeated += 1;
  const prev = state.level;
  const gained = applyExp(state, exp);
  floatText(m.x, terrainHeight(m.x, m.z) + 2.1, m.z, `+${exp} EXP`, 'exp');
  if (Math.random() < 0.45) {
    const drop = MATERIAL_KEYS[Math.floor(Math.random() * MATERIAL_KEYS.length)];
    state.mats[drop] += 1;
    toast(`+1 ${BALANCE.materials[drop].emoji} ${BALANCE.materials[drop].name}`, 'mat');
  }
  if (gained > 0) checkLevelUp(prev);
  markDirty();
}

function checkLevelUp(prevLevel) {
  if (state.level === prevLevel) return;
  stats = statsFor(state.level);
  state.hp = stats.maxHp;
  const a = statsFor(prevLevel);
  const b = stats;
  const lines = [];
  if (b.speed > a.speed + 1e-6) lines.push(`이동속도 ${b.speed.toFixed(2)} ▲`);
  if (b.attack > a.attack + 1e-6) lines.push(`공격력 ${Math.round(a.attack)} → ${Math.round(b.attack)}`);
  if (b.harvestTime < a.harvestTime - 1e-6) {
    lines.push(`채집속도 ${(a.harvestTime / b.harvestTime).toFixed(2)}배 ▲`);
  }
  if (b.maxHp > a.maxHp) lines.push(`최대 HP ${a.maxHp} → ${b.maxHp}`);
  if (state.level - prevLevel > 1) lines.unshift(`${state.level - prevLevel}레벨 한꺼번에 상승!`);

  world.showLevelUpRing(player.x, player.y, player.z);
  world.burst(player.x, player.y + 1.0, player.z, '#ffe066', 26, 4.4, 4.6);
  showBanner(`LEVEL UP!  Lv.${state.level}`, lines, 'level');
  toast(`Lv.${state.level} 달성! HP 전부 회복`, 'levelup');
  sfx.levelup();

  // 스킬 해금
  if (!state.skillUnlocked && state.level >= BALANCE.skill.unlockLevel) {
    state.skillUnlocked = true;
    ui.btnSkill.classList.remove('locked');
    ui.skillIcon.textContent = BALANCE.skill.emoji;
    hud.cd = -1;
    showBanner(`✨ 스킬 습득: ${BALANCE.skill.name}`, [
      `주변 적에게 공격력 ${BALANCE.skill.damageMul}배 피해`,
      '오른쪽 ⚡ 버튼으로 발동',
    ], 'skill');
    sfx.unlock();
  }

  // 구역 해금
  for (let zi = 1; zi < BALANCE.zones.length; zi += 1) {
    const z = BALANCE.zones[zi];
    if (prevLevel < z.unlockLevel && state.level >= z.unlockLevel) {
      world.setGateOpen(zi, false);
      world.burst(z.x, terrainHeight(z.x, z.z) + 2, z.z, '#c3b4ff', 44, 6.5, 6.5);
      showBanner(`🔓 ${z.name} 개방!`, [`Lv.${z.unlockLevel} 달성 — 결계가 사라졌어요`, z.desc], 'unlock');
      sfx.unlock();
    }
  }
  saveNow();
}

function castSkill() {
  if (!state.skillUnlocked) {
    toast(`Lv.${BALANCE.skill.unlockLevel}에 스킬이 열려요`, 'warn');
    return;
  }
  if (skillCd > 0) return;
  skillCd = BALANCE.skill.cooldown;
  world.castSkillFx();
  sfx.skill();
  const dmg = stats.attack * BALANCE.skill.damageMul;
  let hits = 0;
  for (const m of world.monsters) {
    if (!m.alive) continue;
    const d = Math.hypot(m.x - player.x, m.z - player.z);
    if (d <= BALANCE.skill.radius) {
      hitMonster(m, dmg, true);
      hits += 1;
    }
  }
  world.burst(player.x, player.y + 0.8, player.z, '#c9b8ff', 30, 5.0, 3.2);
  if (hits > 0) toast(`✨ ${BALANCE.skill.name}! ${hits}마리 명중`, 'skill');
}

function completeGather(node) {
  const res = gatherRoll(node.type, Math.random);
  const info = BALANCE.materials[node.type];
  state.mats[node.type] += res.amount;
  state.gathered += 1;
  const prev = state.level;
  const gained = applyExp(state, res.exp);
  node.ready = false;
  node.respawnAt = nowSec + BALANCE.gather.respawnSec;
  world.syncNode(node, 0.34);
  world.burst(node.x, node.y + 0.8, node.z, info.emoji === '💎' ? '#9fe9ff' : '#b6ea86', 12, 3.0, 3.4);
  floatText(node.x, node.y + 1.8, node.z, `+${res.amount} ${info.emoji}`, 'mat');
  toast(`+${res.amount} ${info.emoji} ${info.name}  (+${res.exp} EXP)`, 'mat');
  sfx.gather();
  if (gained > 0) checkLevelUp(prev);
  markDirty();
}

function hurtPlayer(dmg) {
  if (dead || invln > 0) return;
  state.hp -= dmg;
  invln = BALANCE.player.hurtInvuln;
  world.flashPlayer();
  floatText(player.x, player.y + 1.6, player.z, `-${Math.round(dmg)}`, 'hurt');
  sfx.hurt();
  document.body.classList.add('shake');
  setTimeout(() => document.body.classList.remove('shake'), 160);
  if (state.hp <= 0) {
    state.hp = 0;
    die();
  }
  markDirty();
}

function die() {
  dead = true;
  respawnAt = nowSec + BALANCE.player.respawnDelay;
  ui.death.classList.add('show');
  sfx.die();
  saveNow();
}

function respawn() {
  dead = false;
  state.hp = Math.round(stats.maxHp * BALANCE.player.respawnHpRatio);
  player.x = BALANCE.world.spawn.x;
  player.z = BALANCE.world.spawn.z;
  invln = 1.6;
  ui.death.classList.remove('show');
  world.burst(player.x, player.y + 1, player.z, '#b6ea86', 18, 3.2, 3.6);
  markDirty();
}

// ── 업데이트 ─────────────────────────────────────────────
let nowSec = 0;
let fpsAcc = 0;
let fpsFrames = 0;
let fpsValue = 60;

function updatePlayer(dt) {
  const v = inputVector();
  const isMoving = v.len > 0.08 && !dead;
  player.moving = isMoving;
  if (!isMoving) return;

  world.camera.getWorldDirection(camDir);
  camDir.y = 0;
  camDir.normalize();
  rightV.crossVectors(camDir, UP).normalize();

  moveV.set(0, 0, 0);
  moveV.addScaledVector(camDir, v.y);
  moveV.addScaledVector(rightV, v.x);
  if (moveV.lengthSq() < 1e-6) return;
  moveV.normalize();

  const slow = gatherNode ? 0.4 : 1;
  const speed = stats.speed * slow;
  let nx = player.x + moveV.x * speed * dt;
  let nz = player.z + moveV.z * speed * dt;

  // 바다로는 걸어 들어갈 수 없다(모래사장 끝이 벽) — 미끄러지듯 막는다
  const lowH = BALANCE.world.waterY + 0.18;
  if (terrainHeight(nx, nz) < lowH) {
    if (terrainHeight(nx, player.z) >= lowH) nz = player.z;
    else if (terrainHeight(player.x, nz) >= lowH) nx = player.x;
    else {
      nx = player.x;
      nz = player.z;
    }
  }

  // 잠긴 구역 결계는 벽
  for (let zi = 1; zi < BALANCE.zones.length; zi += 1) {
    if (isZoneUnlocked(zi, state.level)) continue;
    const z = BALANCE.zones[zi];
    const dx = nx - z.x;
    const dz = nz - z.z;
    const dist = Math.hypot(dx, dz);
    if (dist < z.r + 0.6) {
      const k = (z.r + 0.6) / (dist || 1);
      nx = z.x + dx * k;
      nz = z.z + dz * k;
    }
  }

  player.x = nx;
  player.z = nz;
  player.facing = Math.atan2(moveV.x, moveV.z);

  if (gatherNode) {
    gatherNode = null;
    gatherT = 0;
  }
}

function updateMonsters(dt, t) {
  for (const m of world.monsters) {
    // 죽은 몽글이: 부활 대기
    if (!m.alive) {
      if (nowSec >= m.respawnAt && isZoneUnlocked(m.zone, state.level)) {
        m.alive = true;
        m.hp = m.maxHp;
        m.x = m.homeX;
        m.z = m.homeZ;
        m.attackTimer = 0;
        world.burst(m.x, terrainHeight(m.x, m.z) + 0.6, m.z, '#b6ec9a', 10, 2.4, 2.6);
      }
      continue;
    }

    m.hitFlash = Math.max(0, m.hitFlash - dt);
    m.attackTimer = Math.max(0, m.attackTimer - dt);
    m.wanderT -= dt;

    const dx = player.x - m.x;
    const dz = player.z - m.z;
    const dist = Math.hypot(dx, dz);
    const aggro = !dead && isZoneUnlocked(m.zone, state.level) && dist < m.aggroRange;

    let vx = 0;
    let vz = 0;
    if (aggro) {
      if (dist > m.attackRange * 0.85) {
        vx = (dx / (dist || 1)) * m.speed;
        vz = (dz / (dist || 1)) * m.speed;
      } else if (m.attackTimer <= 0) {
        m.attackTimer = m.attackCooldown;
        hurtPlayer(m.damage);
        world.burst(m.x, terrainHeight(m.x, m.z) + 0.8, m.z, '#ff9ec4', 8, 2.4, 2.2);
      }
      m.facing = Math.atan2(dx, dz);
    } else {
      if (m.wanderT <= 0) {
        m.wanderT = 1.8 + Math.random() * 2.6;
        m.wanderA = Math.random() * Math.PI * 2;
      }
      const homeD = Math.hypot(m.x - m.homeX, m.z - m.homeZ);
      const back = homeD > BALANCE.zones[m.zone].r * 0.7;
      const ang = back ? Math.atan2(m.homeX - m.x, m.homeZ - m.z) : m.wanderA;
      vx = Math.sin(ang) * m.speed * 0.32;
      vz = Math.cos(ang) * m.speed * 0.32;
      m.facing = Math.atan2(vx, vz);
    }

    m.x += vx * dt;
    m.z += vz * dt;

    // 플레이어를 덮치지 않게(캐릭터가 가려지지 않도록) 최소 간격 유지
    {
      const pdx = m.x - player.x;
      const pdz = m.z - player.z;
      const pd = Math.hypot(pdx, pdz);
      if (pd > 0.001 && pd < 1.35) {
        const k = 1.35 / pd;
        m.x = player.x + pdx * k;
        m.z = player.z + pdz * k;
      }
    }

    // 제 구역을 크게 벗어나지 않게
    const zone = BALANCE.zones[m.zone];
    const zd = Math.hypot(m.x - zone.x, m.z - zone.z);
    if (zd > zone.r * 0.95) {
      const k = (zone.r * 0.95) / zd;
      m.x = zone.x + (m.x - zone.x) * k;
      m.z = zone.z + (m.z - zone.z) * k;
    }
  }

  // 서로 겹치지 않게 살짝 밀어내기
  const list = world.monsters;
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < list.length; j += 1) {
      const b = list[j];
      if (!b.alive) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 1.1) {
        const push = (1.1 - d) * 0.5;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
      }
    }
  }
}

function updateNodes() {
  for (const n of world.nodes) {
    if (!n.ready && nowSec >= n.respawnAt) {
      n.ready = true;
      world.syncNode(n, 1);
    }
  }
}

let lockHintKey = '';
function updateLockHint() {
  let text = '';
  for (let zi = 1; zi < BALANCE.zones.length; zi += 1) {
    if (isZoneUnlocked(zi, state.level)) continue;
    const z = BALANCE.zones[zi];
    const d = Math.hypot(player.x - z.x, player.z - z.z);
    if (Math.abs(d - z.r) < 5) {
      text = `🔒 ${z.name} — Lv.${z.unlockLevel} 달성하면 열려요 (지금 Lv.${state.level})`;
      break;
    }
  }
  if (text === lockHintKey) return;
  lockHintKey = text;
  ui.lockHint.textContent = text;
  ui.lockHint.classList.toggle('show', !!text);
}

function updateEnemyBar() {
  if (!targetMonster || targetMonster.hp >= targetMonster.maxHp) {
    ui.enemyBar.classList.remove('show');
    return;
  }
  tmpV.set(targetMonster.x, terrainHeight(targetMonster.x, targetMonster.z) + 1.75, targetMonster.z).project(world.camera);
  if (tmpV.z > 1) {
    ui.enemyBar.classList.remove('show');
    return;
  }
  ui.enemyBar.classList.add('show');
  ui.enemyBar.style.left = `${(tmpV.x * 0.5 + 0.5) * window.innerWidth}px`;
  ui.enemyBar.style.top = `${(-tmpV.y * 0.5 + 0.5) * window.innerHeight}px`;
  ui.enemyFill.style.width = `${Math.max(0, (targetMonster.hp / targetMonster.maxHp) * 100)}%`;
}

function updateAction(dt) {
  targetMonster = nearestMonster();
  targetNode = targetMonster ? null : nearestNode();

  if (targetMonster) {
    world.ring.visible = true;
    world.ring.position.set(targetMonster.x, terrainHeight(targetMonster.x, targetMonster.z) + 0.08, targetMonster.z);
    world.ring.scale.setScalar(1.5);
    world.ring.material.color.set('#ff8a6b');
    ui.hint.textContent = '⚔ 몽글이';
    ui.hint.classList.add('show');
    setActionGlyph('⚔');
  } else if (targetNode) {
    world.ring.visible = true;
    world.ring.position.set(targetNode.x, targetNode.y + 0.1, targetNode.z);
    world.ring.scale.setScalar(1.5);
    world.ring.material.color.set('#ffe066');
    ui.hint.textContent = `${BALANCE.materials[targetNode.type].emoji} ${BALANCE.materials[targetNode.type].name} 캐기`;
    ui.hint.classList.add('show');
    setActionGlyph('⛏');
  } else {
    world.ring.visible = false;
    ui.hint.classList.remove('show');
    setActionGlyph(gatherNode ? '⛏' : '⛏');
  }

  if (attackCd > 0) attackCd = Math.max(0, attackCd - dt);
  if (skillCd > 0) skillCd = Math.max(0, skillCd - dt);
  if (invln > 0) invln = Math.max(0, invln - dt);

  // 채집 진행
  if (input.action && !dead) {
    if (targetMonster) {
      gatherNode = null;
      gatherT = 0;
      if (attackCd <= 0) {
        attackCd = BALANCE.player.attackInterval;
        hitMonster(targetMonster, stats.attack);
        sfx.hit();
        ui.btnAction.classList.add('swing');
        setTimeout(() => ui.btnAction.classList.remove('swing'), 130);
      }
    } else if (targetNode) {
      if (gatherNode !== targetNode) {
        gatherNode = targetNode;
        gatherT = 0;
      }
      const dur = gatherDuration(gatherNode.type, stats);
      gatherT += dt;
      const p = clamp(gatherT / dur, 0, 1);
      ui.actionRing.style.background = `conic-gradient(#8fe6ff ${p * 360}deg, rgba(255,255,255,0.25) ${p * 360}deg)`;
      if (p >= 1) {
        const node = gatherNode;
        gatherNode = null;
        gatherT = 0;
        ui.actionRing.style.background = 'rgba(255,255,255,0.22)';
        completeGather(node);
      }
    }
  } else {
    if (gatherNode) {
      gatherNode = null;
      gatherT = 0;
      ui.actionRing.style.background = 'rgba(255,255,255,0.22)';
    }
  }

  updateEnemyBar();
  updateLockHint();

  // 죽었을 때 부활
  if (dead && nowSec >= respawnAt) respawn();
}

let lastGlyph = '';
function setActionGlyph(g) {
  if (lastGlyph === g) return;
  lastGlyph = g;
  const span = ui.btnAction.querySelector('.glyph');
  if (span) span.textContent = g;
}

// ── 카메라 ───────────────────────────────────────────────
function updateCamera(instant) {
  cameraYaw = BALANCE.camera.yaw + dragYaw;
  world.placeCamera(player.x, player.z, cameraYaw, instant);
}

// ── 루프 ─────────────────────────────────────────────────
let lastT = 0;
let running = true;
let autosaveT = 0;

function frame(ms) {
  if (!running) return;
  const t = ms / 1000;
  const dt = lastT ? Math.min(0.1, t - lastT) : 0.016;
  lastT = t;
  nowSec = t;

  fpsAcc += dt;
  fpsFrames += 1;
  if (fpsAcc > 0.5) {
    fpsValue = Math.round(fpsFrames / fpsAcc);
    fpsAcc = 0;
    fpsFrames = 0;
  }

  if (state.tutorialDone) {
    updatePlayer(dt);
    updateAction(dt);
  }
  updateMonsters(dt, t);
  updateNodes();
  world.syncPlayer(dt, t);
  for (const m of world.monsters) world.syncMonster(m, dt, t);
  world.update(dt, t);
  updateCamera(false);
  world.renderer.render(world.scene, world.camera);
  syncHud();

  state.playSec += dt;
  autosaveT += dt;
  if (saveDirty && autosaveT > BALANCE.save.autosaveSec) {
    autosaveT = 0;
    saveNow();
  }

  requestAnimationFrame(frame);
}

// ── 크기 변경 ────────────────────────────────────────────
function onResize() {
  world.resize();
  updateCamera(true);
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 120));

// ── 시작 ────────────────────────────────────────────────
function startGame() {
  ui.start.classList.add('hide');
  if (!state.tutorialDone) {
    state.tutorialDone = true;
    markDirty();
    saveNow();
  }
  audio();
  tone(660, 0.12, 'sine', 0.04);
  toast('몽글 아일랜드에 온 걸 환영해!', 'welcome');
}

ui.startBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  startGame();
});

state.hp = clamp(state.hp, 1, stats.maxHp);
stats = statsFor(state.level);
if (!state.skillUnlocked && state.level >= BALANCE.skill.unlockLevel) state.skillUnlocked = true;

if (state.tutorialDone) {
  ui.start.classList.add('hide');
} else {
  ui.start.classList.remove('hide');
}

syncHud();
if (state.skillUnlocked) ui.skillIcon.textContent = BALANCE.skill.emoji;

updateCamera(true);
requestAnimationFrame(frame);

// ── 테스트/디버그용 손잡이 ───────────────────────────────
window.__GAME = {
  version: BALANCE.version,
  ready: true,
  snapshot() {
    return {
      level: state.level,
      exp: state.exp,
      need: expNeed(state.level),
      hp: Math.round(state.hp),
      maxHp: stats.maxHp,
      stats: {
        speed: +stats.speed.toFixed(3),
        attack: +stats.attack.toFixed(2),
        harvestTime: +stats.harvestTime.toFixed(3),
        maxHp: stats.maxHp,
      },
      mats: { ...state.mats },
      skillUnlocked: state.skillUnlocked,
      skillCd: +skillCd.toFixed(2),
      x: +player.x.toFixed(2),
      z: +player.z.toFixed(2),
      zone: zoneIndexAt(player.x, player.z),
      unlocked: BALANCE.zones.map((z, i) => isZoneUnlocked(i, state.level)),
      tutorialDone: state.tutorialDone,
      dead,
      draw: world.getDrawInfo(),
      fps: fpsValue,
      nodeReady: world.nodes.filter(( n) => n.ready).length,
      monstersAlive: world.monsters.filter((m) => m.alive).length,
    };
  },
  nodes: () =>
    world.nodes.map((n, i) => ({ i, type: n.type, zone: n.zone, x: +n.x.toFixed(2), z: +n.z.toFixed(2), ready: n.ready })),
  monsters: () =>
    world.monsters.map((m, i) => ({
      i,
      zone: m.zone,
      hp: m.hp,
      maxHp: m.maxHp,
      x: +m.x.toFixed(2),
      z: +m.z.toFixed(2),
      alive: m.alive,
    })),
  teleport(x, z) {
    player.x = x;
    player.z = z;
    updateCamera(true);
  },
  gotoNode(i) {
    const n = world.nodes[i];
    const ang = Math.atan2(player.x - n.x, player.z - n.z) || 0.6;
    player.x = n.x + Math.sin(ang) * 1.6;
    player.z = n.z + Math.cos(ang) * 1.6;
    updateCamera(true);
    return { x: player.x, z: player.z, node: n.type };
  },
  gotoMonster(i) {
    const m = world.monsters[i];
    player.x = m.x + 1.4;
    player.z = m.z + 1.4;
    updateCamera(true);
    return { x: player.x, z: player.z };
  },
  giveExp(n) {
    const prev = state.level;
    const gained = applyExp(state, n);
    if (gained) checkLevelUp(prev);
    syncHud();
    return { level: state.level, gained };
  },
  setLevel(n) {
    state.level = clamp(Math.round(n), 1, BALANCE.player.maxLevel);
    state.exp = 0;
    state.skillUnlocked = state.level >= BALANCE.skill.unlockLevel;
    stats = statsFor(state.level);
    state.hp = stats.maxHp;
    checkLevelUp(1);
    syncHud();
    saveNow();
    return state.level;
  },
  hurt(n) {
    hurtPlayer(Number(n) || 0);
    return { hp: Math.round(state.hp), dead };
  },
  deadInfo() {
    return { dead, deathShown: ui.death.classList.contains('show'), respawnIn: +(respawnAt - nowSec).toFixed(1) };
  },
  setAction(on) {
    input.action = !!on;
    return input.action;
  },
  save() {
    saveNow();
    return localStorage.getItem(KEY);
  },
  clearSave() {
    localStorage.removeItem(KEY);
  },
  bannerShown() {
    return ui.banner.classList.contains('show');
  },
  bannerText() {
    return `${ui.bannerTitle.textContent} | ${ui.bannerList.textContent}`;
  },
  actionState() {
    return {
      action: input.action,
      gatherType: gatherNode ? gatherNode.type : null,
      gatherT: +gatherT.toFixed(2),
      targetNode: targetNode ? targetNode.i : null,
      targetMonster: targetMonster ? targetMonster.i : null,
      distNode: targetNode ? +Math.hypot(targetNode.x - player.x, targetNode.z - player.z).toFixed(2) : null,
      attackCd: +attackCd.toFixed(2),
    };
  },
  hintText() {
    return ui.hint.textContent;
  },
  startGame,
};
