// 몽글 아일랜드 — 순수 로직 (THREE 의존 없음)
//
// 여기 있는 함수들은 화면·렌더와 무관한 계산만 합니다.
// 그래서 node --test 로 그대로 돌려 성장 루프를 검증할 수 있습니다: tests/core.test.mjs

import { BALANCE, xpForLevel, statsForLevel } from '../data/balance.js';

export const MATERIAL_KEYS = ['wood', 'scrap', 'ore'];

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// edge0 > edge1 이어도 동작하는 smoothstep
export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// 결정적 난수 (같은 씨앗 → 같은 월드)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── 경험치 / 레벨 ─────────────────────────────────────────

// 경험치 곡선은 data/balance.js 의 xpForLevel 이 원본(뮤즈 모듈과 연결 지점)
export const expNeed = xpForLevel;

// 레벨별 스탯도 data/balance.js 의 statsForLevel 이 원본
export const statsFor = statsForLevel;

// 경험치를 더하고, 오른 레벨 수를 돌려준다(여러 레벨 동시 상승 허용).
export function applyExp(state, amount) {
  if (!(amount > 0)) return 0;
  state.exp += amount;
  let gained = 0;
  while (state.level < BALANCE.player.maxLevel && state.exp >= expNeed(state.level)) {
    state.exp -= expNeed(state.level);
    state.level += 1;
    gained += 1;
  }
  if (state.level >= BALANCE.player.maxLevel) state.exp = 0;
  return gained;
}

// ── 구역 ─────────────────────────────────────────────────

export function isZoneUnlocked(zoneIndex, level) {
  const z = BALANCE.zones[zoneIndex];
  return !!z && level >= z.unlockLevel;
}

export function unlockedZoneCount(level) {
  return BALANCE.zones.filter((z) => level >= z.unlockLevel).length;
}

// 그 자리가 몇 번 구역 안인지 (없으면 -1)
export function zoneIndexAt(x, z) {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < BALANCE.zones.length; i += 1) {
    const zn = BALANCE.zones[i];
    const d = Math.hypot(x - zn.x, z - zn.z);
    if (d <= zn.r && d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

export function zoneNameAt(x, z) {
  const i = zoneIndexAt(x, z);
  return i >= 0 ? BALANCE.zones[i].name : '바다가 보이는 언덕';
}

// 다음에 열릴 구역 (없으면 null)
export function nextZoneToUnlock(level) {
  for (const z of BALANCE.zones) {
    if (level < z.unlockLevel) return z;
  }
  return null;
}

// ── 지형 높이 (월드와 테스트가 같은 함수를 쓴다) ──────────

// 지형: 내륙은 완만한 언덕, 반지름 59~72 구간이 모래사장, 그 밖은 바다.
// (내륙에 물웅덩이가 생기지 않도록 내륙 기본 고도를 hills 진폭보다 높게 잡았다)
export function terrainHeight(x, z) {
  const R = BALANCE.world.islandRadius;
  const d = Math.hypot(x, z) / R;
  const hills =
    Math.sin(x * 0.055) * Math.cos(z * 0.05) * 1.7 +
    Math.sin((x + z) * 0.105) * 0.75 +
    Math.sin(x * 0.14 + 1.3) * Math.cos(z * 0.11) * 0.5 +
    Math.max(0, -z / R) * 3.2; // 북쪽으로 갈수록 높아진다

  const inland = 3.45 + hills; // 0.5 ~ 9.6
  const shoreStart = 0.72;
  const shoreEnd = 0.88;
  if (d <= shoreStart) return inland;
  if (d >= shoreEnd) return -3.5 - (d - shoreEnd) * 22;
  const t = (d - shoreStart) / (shoreEnd - shoreStart);
  const s = t * t * (3 - 2 * t);
  return inland * (1 - s) - 3.5 * s;
}

export function slopeAt(x, z, step = 0.6) {
  const h = terrainHeight(x, z);
  const dx = terrainHeight(x + step, z) - h;
  const dz = terrainHeight(x, z + step) - h;
  return Math.hypot(dx, dz) / step;
}

// ── 적 ───────────────────────────────────────────────────

export function monsterStats(zoneIndex) {
  const m = BALANCE.monsters;
  const s = m.zoneScale[clamp(zoneIndex, 0, m.zoneScale.length - 1)];
  const hp = Math.round(m.hp * s.hp);
  return {
    hp,
    maxHp: hp,
    damage: Math.round(m.damage * s.damage),
    exp: Math.round(m.exp * s.exp),
    speed: m.speed,
    aggroRange: m.aggroRange,
    attackRange: m.attackRange,
    attackCooldown: m.attackCooldown,
  };
}

// ── 채집 ────────────────────────────────────────────────

export function gatherDuration(type, stats) {
  const mul = BALANCE.gather.durationMul[type] || 1;
  return Math.max(0.28, stats.harvestTime * mul);
}

export function gatherRoll(type, rand) {
  const range = BALANCE.gather.amount[type] || [1, 1];
  const lo = range[0];
  const hi = range[1];
  const amount = lo + Math.floor(rand() * (hi - lo + 1));
  return {
    amount,
    exp: BALANCE.gather.exp[type] || 0,
  };
}

// ── 저장 상태 ────────────────────────────────────────────

export function defaultState() {
  const s = statsFor(1);
  return {
    v: 1,
    level: 1,
    exp: 0,
    hp: s.maxHp,
    mats: { wood: 0, scrap: 0, ore: 0 },
    skillUnlocked: false,
    tutorialDone: false,
    playSec: 0,
    gathered: 0,
    defeated: 0,
  };
}

// 저장된 값을 믿지 않고 형태를 맞춘다(깨진 값·구버전은 1레벨로).
export function sanitizeSave(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return base;

  const level = clamp(Math.floor(Number(raw.level) || 1), 1, BALANCE.player.maxLevel);
  const stats = statsFor(level);
  const expRaw = Number(raw.exp);
  const exp = Number.isFinite(expRaw) && expRaw >= 0 ? Math.floor(expRaw) : 0;
  const hpRaw = Number(raw.hp);
  const hp = Number.isFinite(hpRaw) && hpRaw > 0 ? Math.min(stats.maxHp, hpRaw) : stats.maxHp;

  const mats = { ...base.mats };
  if (raw.mats && typeof raw.mats === 'object') {
    for (const k of MATERIAL_KEYS) {
      const n = Number(raw.mats[k]);
      mats[k] = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
    }
  }

  const skillUnlocked = level >= BALANCE.skill.unlockLevel || raw.skillUnlocked === true;

  return {
    ...base,
    level,
    exp: Math.min(exp, Math.max(0, expNeed(level) - 1)),
    hp,
    mats,
    skillUnlocked,
    tutorialDone: raw.tutorialDone === true,
    playSec: Math.max(0, Number(raw.playSec) || 0),
    gathered: Math.max(0, Math.floor(Number(raw.gathered) || 0)),
    defeated: Math.max(0, Math.floor(Number(raw.defeated) || 0)),
  };
}

export function objectiveText(level) {
  const next = nextZoneToUnlock(level);
  if (!next) return '모든 구역이 열렸어요! 몽글이를 정화하자';
  const need = Math.max(0, next.unlockLevel - level);
  return `다음 목표: Lv.${next.unlockLevel} → ${next.name} 열기 (${need}레벨 남음)`;
}
