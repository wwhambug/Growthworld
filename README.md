# 🌱 몽글 아일랜드 (Growthworld)

자랄수록 세상이 넓어지는 **성장형 오픈월드** 프로토타입.
Three.js · 빌드 도구 없음 · 외부 에셋 없음(모든 지오메트리·텍스처를 코드로 생성).

> **프로토타입 v0.1.0** — 코어 루프(채집/사냥 → 성장 → 구역 개방)가 손에 잡히는 것이 목표입니다.
> 완성품이 아니라, 다음 단계(퀘스트·인벤토리·구역 확장)를 얹을 골격입니다.

## 플레이

| 방식 | 주소 / 방법 |
| --- | --- |
| 브라우저 | https://wwhambug.github.io/Growthworld/ |
| Pickle 미니앱 | 앱 탭의 **몽글 아일랜드** (🌱) |
| 로컬 | `python3 -m http.server` 후 `index.html` 열기 (모듈 로딩은 http 필요) |

### 조작
- **폰**: 화면 왼쪽 절반을 드래그 = 이동(가상 조이스틱) · 오른쪽 드래그 = 시점 회전 · **⛏ 버튼** 꾹 = 채집 / 몽글이 앞에서 = 공격 · **⚡ 버튼** = 스킬
- **컴퓨터**: `WASD` 이동 · `E` 또는 `Space` 채집/공격 · `Q` 스킬

## 성장 루프

1. **채집**: 나무 🌳 · 고철 🔩 · 광석 💎 (구역마다 배치가 다름) — 꾹 누르면 게이지가 차고 자원 + 경험치
2. **사냥**: 몽글이 처치 → 경험치(+45% 확률로 자원 드랍)
3. **레벨업**: 이동속도 · 채집속도 · 공격력 · 최대 HP 상승, HP 전부 회복, 레벨업 연출
4. **스킬 해금**: Lv.4 **별빛 참격** (주변 적에게 공격력 3배 피해)
5. **구역 개방**: Lv.5 **버섯 숲** · Lv.10 **별빛 절벽** — 잠긴 구역은 결계(돔)로 막혀 있고, 레벨이 되면 결계가 걷힌다
6. **저장**: 레벨·경험치·자원·해금 상태를 `localStorage`에 저장, 다시 열면 이어서

## 파일 구조

```
index.html               화면(HUD) + 스타일, src/game.js 를 모듈로 불러온다
data/balance.js          ★ 모든 조정 수치(성장 곡선·경제·구역 조건) — 밸런스는 여기만 고친다
src/core.js              순수 로직(레벨/스탯/경험치/구역/지형/세이브 검증) — THREE 의존 없음
src/geom.js              지오메트리 합치기(여러 조각 → 드로우콜 1개) + 절차적 텍스처
src/world.js             3D 월드(지형·소품 인스턴싱·채집 노드·몽글이·결계·파티클)
src/game.js              게임 루프·입력·전투·성장·저장·UI
lib/three.module.min.js  three.js r170 (벤더링)
tools/build_miniapp.py   미니앱용 단일 HTML 빌드(모듈 → 인라인 번들)
tests/core.test.mjs      성장 루프 로직 테스트 (node --test)
dist/miniapp.html        빌드 산출물(자체 완결 단일 HTML)
```

## 밸런스 / 뮤즈 모듈 연결점

`data/balance.js` 하나에 수치가 모여 있고, 아래 이름으로 **뮤즈의 `balance.js` 와 같은 인터페이스**를 노출합니다.

```js
import { BALANCE, xpForLevel, statsForLevel, RESOURCES, ENEMY, ZONES } from './data/balance.js';

xpForLevel(level)    // 다음 레벨까지 필요한 경험치 (현재: 26 + 13(n-1) + 4(n-1)^2)
statsForLevel(level) // { maxHp, speed, attack, harvestTime }
RESOURCES            // { wood|scrap|ore: { id, name, emoji, exp, amount, durationMul } }
ENEMY                // 몽글이 기본 수치 + 구역별 배율(zoneScale)
ZONES                // 3구역: 중심·반지름·해금 레벨·색
```

> 뮤즈안(XP `100 * 1.35^(lv-1)`, 자원 4종, 재료 게이트 병행)을 합칠 때는
> `xpForLevel` / `statsForLevel` / `RESOURCES` / `ZONES` 구현만 이 파일에서 교체하면
> 나머지 코드는 그대로 동작합니다. (구역 해금에 재료 게이트를 더하려면 `ZONES[i].unlockCost`를
> 추가하고 `src/core.js: isZoneUnlocked` 에 조건을 한 줄 더하면 됩니다.)

## 개발

```bash
node --test tests/*.test.mjs          # 로직 테스트 14개
python3 tools/build_miniapp.py        # dist/miniapp.html 생성
python3 -m http.server 8000           # 로컬 실행
```

## 성능 예산 (폰 기준)

- 드로우콜 **약 21개**, 삼각형 **약 5.3만** — 소품은 전부 `InstancedMesh`, 재질 공유
- 그림자 맵 없음(발밑 블롭 섀도만), 안개로 원거리 컬링, 픽셀비 상한 1.75
- 파티클은 풀 220개 고정, DOM 갱신은 값이 바뀔 때만

## 다음 단계 후보

1. **자원 소비처**: 재료로 장비/도구 제작 → 채집속도·공격력이 눈에 보이게 더 오르는 2차 성장
2. **퀘스트·인벤토리 UI**: 지금은 목표 한 줄 + 자원 카운터만. 퀘스트 3종/인벤토리 패널
3. **구역 확장**: 지금 3구역 → 청크 스트리밍(뮤즈안)으로 넓히고 구역별 적 2~3종
4. **수치 합치기**: 뮤즈의 성장 곡선·4자원·재료 게이트 반영(위 연결점 사용)
