// 몽글 아일랜드 — 밸런스 상수 모음
//
// 이 파일 하나에 게임의 모든 조정 수치를 모았습니다.
// 성장 곡선·경제·구역 해금을 손볼 때는 여기만 고치면 됩니다.
// (뮤즈의 밸런스 설계안과 합칠 때의 기준 파일)

export const BALANCE = {
  version: 'v0.1.0',
  title: '몽글 아일랜드',

  save: {
    key: 'mongle-island.save.v1', // localStorage 키
    autosaveSec: 5,
  },

  // ── 플레이어 ─────────────────────────────────────────────
  player: {
    maxLevel: 20,
    hpBase: 60,
    hpPerLevel: 8,
    speedBase: 5.2, // m/s
    speedPerLevel: 0.17,
    speedMax: 9.6,
    attackBase: 5,
    attackPerLevel: 1.7,
    // 채집 소요 시간(초): harvestBase * harvestFactor^(level-1), 하한 harvestMin
    harvestBase: 1.45,
    harvestFactor: 0.935,
    harvestMin: 0.5,
    attackInterval: 0.5,
    reachHarvest: 3.1,
    reachAttack: 2.8,
    bodyRadius: 0.55,
    hurtInvuln: 0.9,
    respawnDelay: 2.5,
    respawnHpRatio: 0.6,
  },

  // ── 경험치 곡선 ──────────────────────────────────────────
  // need(level) = needBase + needLinear*(level-1) + needQuad*(level-1)^2
  exp: {
    needBase: 26,
    needLinear: 13,
    needQuad: 4,
  },

  // ── 스킬 1개 ─────────────────────────────────────────────
  skill: {
    id: 'starlight',
    name: '별빛 참격',
    emoji: '✨',
    unlockLevel: 4,
    damageMul: 3.0,
    radius: 6.2,
    cooldown: 9.0,
  },

  // ── 채집 ────────────────────────────────────────────────
  gather: {
    exp: { wood: 6, scrap: 7, ore: 9 },
    amount: { wood: [1, 2], scrap: [1, 2], ore: [1, 1] },
    durationMul: { wood: 0.9, scrap: 0.9, ore: 1.25 }, // 플레이어 채집속도에 곱
    respawnSec: 22,
    perZone: { meadow: 8, forest: 8, cliff: 7 }, // 구역별 노드 수
  },

  materials: {
    wood: { name: '나무', emoji: '🌳' },
    scrap: { name: '고철', emoji: '🔩' },
    ore: { name: '광석', emoji: '💎' },
  },

  // ── 적 1종: 몽글이 ───────────────────────────────────────
  monsters: {
    counts: [5, 5, 5], // 구역(0,1,2)별 마릿수
    hp: 24,
    damage: 6,
    speed: 2.6,
    aggroRange: 9.5,
    attackRange: 1.6,
    attackCooldown: 1.3,
    exp: 11,
    knockback: 3.2,
    respawnSec: 18,
    zoneScale: [
      { hp: 1.0, damage: 1.0, exp: 1.0 },
      { hp: 1.8, damage: 1.5, exp: 1.9 },
      { hp: 3.2, damage: 2.3, exp: 3.1 },
    ],
  },

  // ── 구역 3개 (원형) ──────────────────────────────────────
  zones: [
    {
      id: 'meadow',
      name: '새싹 초원',
      x: 0,
      z: 8,
      r: 33,
      unlockLevel: 1,
      ground: '#8fd66b',
      accent: '#b6ea86',
      desc: '몽글이가 놀고 있는 시작의 들판',
    },
    {
      id: 'forest',
      name: '버섯 숲',
      x: -31,
      z: -27,
      r: 26,
      unlockLevel: 5,
      ground: '#5bb37f',
      accent: '#84d8b0',
      desc: '광석이 솟은 이끼 숲',
    },
    {
      id: 'cliff',
      name: '별빛 절벽',
      x: 33,
      z: -29,
      r: 26,
      unlockLevel: 10,
      ground: '#9a89e2',
      accent: '#c3b4ff',
      desc: '별조각이 박힌 높은 절벽',
    },
  ],

  // ── 월드 ────────────────────────────────────────────────
  world: {
    spawn: { x: 2, z: 18 }, // 시작/부활 지점 (몽글이는 이 근처에 스폰하지 않는다)
    spawnClearRadius: 14,
    islandRadius: 82,
    waterY: -1.0,
    seed: 20261215,
    sandColor: '#f2e0ae',
    waterColor: '#79cfe6',
    skyTop: '#8fd3ff',
    skyBottom: '#e8f8ff',
    fogColor: '#d6f0ff',
    fogNear: 48,
    fogFar: 130,
  },

  // ── 카메라 ──────────────────────────────────────────────
  camera: {
    height: 12.8,
    dist: 12.6,
    back: 4.5,
    fov: 55,
    lerp: 0.12,
    yaw: 0.0,
    orbitRange: 0.95, // 좌우 드래그로 돌릴 수 있는 최대 각(rad)
  },

  // ── 렌더 ────────────────────────────────────────────────
  render: {
    maxPixelRatio: 1.75,
    antialias: false,
  },

  ui: {
    toastMs: 1700,
  },
};

// ─────────────────────────────────────────────────────────────
// 뮤즈의 밸런스 모듈(balance.js: xpForLevel / statsForLevel /
// RESOURCES / ENEMY / ZONES)과 이름을 맞춘 공개 별칭.
// 수치는 위 BALANCE 객체 하나에서만 고친다.
// ─────────────────────────────────────────────────────────────

export const ZONES = BALANCE.zones;
export const ENEMY = BALANCE.monsters;
export const PLAYER = BALANCE.player;
export const SKILL = BALANCE.skill;
export const GATHER = BALANCE.gather;
export const SAVE = BALANCE.save;

// 자원 4종 확장을 염두에 둔 자료 구조(현재 프로토타입은 3종: wood/scrap/ore)
export const RESOURCES = {
  wood: {
    id: 'wood',
    ...BALANCE.materials.wood,
    exp: BALANCE.gather.exp.wood,
    amount: BALANCE.gather.amount.wood,
    durationMul: BALANCE.gather.durationMul.wood,
  },
  scrap: {
    id: 'scrap',
    ...BALANCE.materials.scrap,
    exp: BALANCE.gather.exp.scrap,
    amount: BALANCE.gather.amount.scrap,
    durationMul: BALANCE.gather.durationMul.scrap,
  },
  ore: {
    id: 'ore',
    ...BALANCE.materials.ore,
    exp: BALANCE.gather.exp.ore,
    amount: BALANCE.gather.amount.ore,
    durationMul: BALANCE.gather.durationMul.ore,
  },
};

// need(level) = needBase + needLinear*(level-1) + needQuad*(level-1)^2
export function xpForLevel(level) {
  const l = Math.max(1, level) - 1;
  return Math.round(
    BALANCE.exp.needBase + BALANCE.exp.needLinear * l + BALANCE.exp.needQuad * l * l
  );
}

export function statsForLevel(level) {
  const p = BALANCE.player;
  const l = Math.max(1, level) - 1;
  return {
    maxHp: p.hpBase + p.hpPerLevel * l,
    speed: Math.min(p.speedMax, p.speedBase + p.speedPerLevel * l),
    attack: p.attackBase + p.attackPerLevel * l,
    harvestTime: Math.max(p.harvestMin, p.harvestBase * Math.pow(p.harvestFactor, l)),
  };
}

export default BALANCE;

