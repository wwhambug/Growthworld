// 몽글 아일랜드 — 성장 루프 로직 테스트
// 실행: node --test tests/*.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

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
  monsterStats,
  objectiveText,
  nextZoneToUnlock,
  MATERIAL_KEYS,
} from '../src/core.js';

test('경험치 요구량은 레벨마다 커진다', () => {
  let prev = 0;
  for (let lv = 1; lv <= BALANCE.player.maxLevel; lv += 1) {
    const need = expNeed(lv);
    assert.ok(need > 0, `Lv.${lv} 필요 경험치가 0보다 커야 함`);
    assert.ok(need > prev, `Lv.${lv} 요구량이 이전보다 커야 함 (${need} > ${prev})`);
    prev = need;
  }
});

test('스탯 3종(이동·채집·공격)이 레벨업마다 실제로 상승한다', () => {
  const s1 = statsFor(1);
  const s5 = statsFor(5);
  const s10 = statsFor(10);
  assert.ok(s5.speed > s1.speed, '이동속도 상승');
  assert.ok(s5.attack > s1.attack, '공격력 상승');
  assert.ok(s5.harvestTime < s1.harvestTime, '채집 시간 단축');
  assert.ok(s10.speed > s5.speed && s10.attack > s5.attack && s10.harvestTime <= s5.harvestTime);
  // 채집 시간이 0으로 수렴하지 않는지(나눗셈 폭주 방지)
  assert.ok(statsFor(BALANCE.player.maxLevel).harvestTime >= BALANCE.player.harvestMin);
});

test('경험치를 넣으면 레벨이 오르고 남은 경험치가 이어진다', () => {
  const state = defaultState();
  assert.equal(state.level, 1);
  const need1 = expNeed(1);
  const gained = applyExp(state, need1);
  assert.equal(gained, 1);
  assert.equal(state.level, 2);
  assert.equal(state.exp, 0);

  applyExp(state, 5);
  assert.equal(state.exp, 5);
  assert.equal(state.level, 2);
});

test('한 번에 여러 레벨이 올라도 경험치가 정확히 소모된다', () => {
  const state = defaultState();
  const total = expNeed(1) + expNeed(2) + expNeed(3) + 7;
  const gained = applyExp(state, total);
  assert.equal(gained, 3);
  assert.equal(state.level, 4);
  assert.equal(state.exp, 7);
});

test('최고 레벨에서는 경험치가 더 쌓이지 않는다', () => {
  const state = defaultState();
  state.level = BALANCE.player.maxLevel;
  const gained = applyExp(state, 99999);
  assert.equal(gained, 0);
  assert.equal(state.level, BALANCE.player.maxLevel);
  assert.equal(state.exp, 0);
});

test('구역 해금: Lv.1에 1구역, Lv.5에 2구역, Lv.10에 3구역', () => {
  assert.equal(BALANCE.zones[1].unlockLevel, 5);
  assert.equal(BALANCE.zones[2].unlockLevel, 10);
  assert.equal(isZoneUnlocked(0, 1), true);
  assert.equal(isZoneUnlocked(1, 4), false);
  assert.equal(isZoneUnlocked(1, 5), true);
  assert.equal(isZoneUnlocked(2, 9), false);
  assert.equal(isZoneUnlocked(2, 10), true);
  assert.equal(nextZoneToUnlock(1).id, 'forest');
  assert.equal(nextZoneToUnlock(5).id, 'cliff');
  assert.equal(nextZoneToUnlock(10), null);
});

test('구역 판정: 중심은 해당 구역, 섬 밖은 -1', () => {
  assert.equal(zoneIndexAt(0, 8), 0);
  assert.equal(zoneIndexAt(BALANCE.zones[1].x, BALANCE.zones[1].z), 1);
  assert.equal(zoneIndexAt(BALANCE.zones[2].x, BALANCE.zones[2].z), 2);
  assert.equal(zoneIndexAt(200, 200), -1);
});

test('섬 지형: 중심은 물 위, 바깥은 물 아래, 걸어다닐 수 있는 높이', () => {
  assert.ok(terrainHeight(0, 0) > BALANCE.world.waterY + 1, '중심은 육지');
  assert.ok(terrainHeight(160, 0) < BALANCE.world.waterY, '바깥은 바다');
  assert.ok(terrainHeight(-160, 120) < BALANCE.world.waterY);
  // 세 구역 중심은 모두 땅 위
  for (const z of BALANCE.zones) {
    assert.ok(terrainHeight(z.x, z.z) > BALANCE.world.waterY + 0.5, `${z.name}이 물에 잠기지 않음`);
  }
  // 높이 변화가 완만한지: 이웃 지점과의 차이가 크지 않다
  for (let i = 0; i < 40; i += 1) {
    const x = (i - 20) * 3;
    const z = (i % 7 - 3) * 8;
    const dh = Math.abs(terrainHeight(x + 0.6, z) - terrainHeight(x, z));
    assert.ok(dh < 1.2, `기울기가 완만함 (${dh.toFixed(2)})`);
  }
});

test('채집: 레벨이 높을수록 빨라지고, 자원 종류마다 다른 시간', () => {
  const low = statsFor(1);
  const high = statsFor(8);
  const wLow = gatherDuration('wood', low);
  const wHigh = gatherDuration('wood', high);
  assert.ok(wHigh < wLow, '높은 레벨이 더 빨리 캔다');
  assert.ok(gatherDuration('ore', low) > gatherDuration('wood', low), '광석이 나무보다 오래 걸린다');
});

test('채집 보상: 수량은 범위 안, 경험치는 종류별로 양수', () => {
  for (const type of MATERIAL_KEYS) {
    const [lo, hi] = BALANCE.gather.amount[type];
    for (const r of [0, 0.34, 0.99]) {
      const res = gatherRoll(type, () => r);
      assert.ok(res.amount >= lo && res.amount <= hi, `${type} 수량 범위`);
      assert.ok(res.exp > 0, `${type} 경험치`);
    }
  }
});

test('적 스탯은 구역이 깊을수록 강하고 경험치도 많다', () => {
  const z0 = monsterStats(0);
  const z1 = monsterStats(1);
  const z2 = monsterStats(2);
  assert.ok(z1.hp > z0.hp && z2.hp > z1.hp);
  assert.ok(z1.exp > z0.exp && z2.exp > z1.exp);
  assert.ok(z1.damage > z0.damage && z2.damage > z1.damage);
});

test('세이브 왕복: 저장한 값이 그대로 복원된다', () => {
  const state = defaultState();
  state.level = 6;
  state.exp = 12;
  state.mats.wood = 9;
  state.mats.ore = 3;
  const restored = sanitizeSave(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.level, 6);
  assert.equal(restored.exp, 12);
  assert.equal(restored.mats.wood, 9);
  assert.equal(restored.mats.ore, 3);
  assert.equal(restored.skillUnlocked, true, 'Lv.4 이상이면 스킬 해금 상태로 복원');
});

test('세이브 방어: 깨진 값·구버전·상한 초과를 안전하게 다듬는다', () => {
  assert.deepEqual(sanitizeSave(null), defaultState());
  assert.deepEqual(sanitizeSave('hello'), defaultState());
  assert.deepEqual(sanitizeSave({ v: 99, level: 50 }), defaultState());

  const fixed = sanitizeSave({
    v: 1,
    level: 999,
    exp: -5,
    hp: 1e9,
    mats: { wood: -3, scrap: 'x', ore: 2.7 },
  });
  assert.equal(fixed.level, BALANCE.player.maxLevel);
  assert.ok(fixed.exp >= 0);
  assert.ok(fixed.hp <= statsFor(fixed.level).maxHp);
  assert.equal(fixed.mats.wood, 0);
  assert.equal(fixed.mats.scrap, 0);
  assert.equal(fixed.mats.ore, 2);

  const overExp = sanitizeSave({ v: 1, level: 2, exp: 100000 });
  assert.ok(overExp.exp < expNeed(2), '현재 레벨 필요량을 넘는 경험치는 잘라낸다');
});

test('목표 문구가 다음 구역과 남은 레벨을 알려준다', () => {
  assert.match(objectiveText(1), /버섯 숲/);
  assert.match(objectiveText(6), /별빛 절벽/);
  assert.match(objectiveText(20), /모든 구역/);
});
