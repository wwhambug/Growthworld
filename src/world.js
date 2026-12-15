// 몽글 아일랜드 — 3D 월드(지형·소품·채집 노드·몽글이·구역 결계·파티클)
//
// 외부 에셋 없음: 모든 지오메트리는 코드로, 모든 텍스처는 캔버스로 만든다.
// 그리기 호출을 줄이려고 소품은 전부 InstancedMesh 로 묶었다.

import * as THREE from '../lib/three.module.min.js';
import { BALANCE } from '../data/balance.js';
import {
  terrainHeight,
  mulberry32,
  clamp,
  zoneIndexAt,
  monsterStats,
  MATERIAL_KEYS,
} from './core.js';
import { part, mergeParts, radialTexture } from './geom.js';

const ZONES = BALANCE.zones;

// ── 절차적 텍스처 ─────────────────────────────────────────

function makeSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, BALANCE.world.skyTop);
  g.addColorStop(0.55, '#bfe9ff');
  g.addColorStop(1, BALANCE.world.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGateTexture(text, sub) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // 둥근 라벨
  const r = 46;
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.beginPath();
  ctx.moveTo(r, 28);
  ctx.arcTo(w - 20, 28, w - 20, h - 28, r);
  ctx.arcTo(w - 20, h - 28, 20, h - 28, r);
  ctx.arcTo(20, h - 28, 20, 28, r);
  ctx.arcTo(20, 28, w - 20, 28, r);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(120, 96, 220, 0.55)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#3b2f6b';
  ctx.font = '900 84px Jua, "Noto Sans KR", sans-serif';
  ctx.fillText(text, w / 2, 128);
  ctx.fillStyle = '#6b5aa8';
  ctx.font = '700 44px Jua, "Noto Sans KR", sans-serif';
  ctx.fillText(sub, w / 2, 192);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

function dotTexture() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── 지오메트리 ────────────────────────────────────────────

function buildTreeGeometry() {
  return mergeParts([
    part(new THREE.CylinderGeometry(0.18, 0.26, 1.5, 6), '#8a5a3c', { pos: [0, 0.75, 0] }),
    part(new THREE.ConeGeometry(1.15, 1.9, 8), '#4fa26a', { pos: [0, 2.0, 0] }),
    part(new THREE.ConeGeometry(0.85, 1.5, 8), '#5cb878', { pos: [0, 2.95, 0] }),
  ]);
}

function buildMushroomGeometry() {
  return mergeParts([
    part(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 6), '#f6efe2', { pos: [0, 0.45, 0] }),
    part(new THREE.SphereGeometry(0.62, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#e2726f', {
      pos: [0, 0.85, 0],
      scale: [1, 0.85, 1],
    }),
    part(new THREE.SphereGeometry(0.1, 6, 4), '#fff6e8', { pos: [0.26, 1.06, 0.2] }),
    part(new THREE.SphereGeometry(0.08, 6, 4), '#fff6e8', { pos: [-0.24, 1.02, -0.18] }),
  ]);
}

function buildCrystalGeometry() {
  return mergeParts([
    part(new THREE.OctahedronGeometry(0.62, 0), '#b9a6ff', { pos: [0, 0.9, 0], scale: [1, 1.9, 1] }),
    part(new THREE.OctahedronGeometry(0.38, 0), '#d8ccff', {
      pos: [0.55, 0.5, 0.2],
      scale: [1, 1.5, 1],
      rot: [0, 0.6, 0.3],
    }),
    part(new THREE.OctahedronGeometry(0.3, 0), '#a48cf5', {
      pos: [-0.45, 0.4, -0.35],
      scale: [1, 1.4, 1],
      rot: [0.2, 0, -0.4],
    }),
  ]);
}

function buildRockGeometry() {
  return mergeParts([
    part(new THREE.IcosahedronGeometry(0.7, 0), '#9fb0a8', { pos: [0, 0.4, 0], scale: [1, 0.72, 1] }),
    part(new THREE.IcosahedronGeometry(0.34, 0), '#b6c4bd', { pos: [0.55, 0.22, 0.3], scale: [1, 0.8, 1] }),
  ]);
}

function buildGrassGeometry() {
  return mergeParts([
    part(new THREE.ConeGeometry(0.16, 0.55, 3), '#6fc25f', { pos: [0, 0.28, 0] }),
    part(new THREE.ConeGeometry(0.13, 0.42, 3), '#8ad46f', { pos: [0.2, 0.22, 0.1], rot: [0, 0.5, 0.25] }),
    part(new THREE.ConeGeometry(0.12, 0.38, 3), '#5fb457', { pos: [-0.18, 0.2, -0.08], rot: [0, -0.4, -0.2] }),
  ]);
}

function buildFlowerGeometry() {
  return mergeParts([
    part(new THREE.CylinderGeometry(0.03, 0.04, 0.4, 4), '#5cb878', { pos: [0, 0.2, 0] }),
    part(new THREE.IcosahedronGeometry(0.13, 0), '#ffd9ea', { pos: [0, 0.44, 0] }),
    part(new THREE.IcosahedronGeometry(0.06, 0), '#fff3a8', { pos: [0, 0.5, 0] }),
  ]);
}

// 채집 노드 3종
function buildNodeGeometry(type) {
  if (type === 'wood') {
    return mergeParts([
      part(new THREE.CylinderGeometry(0.42, 0.55, 0.7, 8), '#a9714a', { pos: [0, 0.35, 0] }),
      part(new THREE.CylinderGeometry(0.2, 0.22, 1.2, 6), '#8a5a3c', { pos: [0.1, 1.2, 0], rot: [0.12, 0, -0.1] }),
      part(new THREE.ConeGeometry(0.95, 1.5, 7), '#63c47a', { pos: [0.1, 2.2, 0] }),
      part(new THREE.ConeGeometry(0.6, 1.0, 7), '#7ed693', { pos: [0.1, 2.9, 0] }),
    ]);
  }
  if (type === 'scrap') {
    return mergeParts([
      part(new THREE.BoxGeometry(1.0, 0.34, 0.66), '#a9b4bd', { pos: [0, 0.2, 0], rot: [0, 0.3, 0.06] }),
      part(new THREE.BoxGeometry(0.76, 0.28, 0.5), '#c3ccd3', {
        pos: [0.12, 0.52, 0.06],
        rot: [0.1, -0.5, -0.12],
      }),
      part(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 6), '#8e9aa4', {
        pos: [-0.15, 0.78, -0.1],
        rot: [0.2, 0, 1.1],
      }),
      part(new THREE.BoxGeometry(0.3, 0.3, 0.3), '#d9885c', { pos: [0.42, 0.3, -0.4], rot: [0.4, 0.5, 0.2] }),
    ]);
  }
  // ore
  return mergeParts([
    part(new THREE.IcosahedronGeometry(0.72, 0), '#8b8f9c', { pos: [0, 0.42, 0], scale: [1.2, 0.85, 1.1] }),
    part(new THREE.OctahedronGeometry(0.42, 0), '#8fe6ff', { pos: [0.15, 0.85, 0], scale: [1, 1.7, 1] }),
    part(new THREE.OctahedronGeometry(0.3, 0), '#b9f2ff', {
      pos: [-0.5, 0.6, 0.2],
      scale: [1, 1.4, 1],
      rot: [0.2, 0, 0.3],
    }),
  ]);
}

function buildPlayerGeometry() {
  return mergeParts([
    // 몸통
    part(new THREE.SphereGeometry(0.5, 16, 12), '#6fe6b4', { pos: [0, 0.52, 0], scale: [1, 1.02, 1] }),
    // 배
    part(new THREE.SphereGeometry(0.32, 12, 8), '#dcfbe9', { pos: [0, 0.42, 0.28], scale: [1, 0.9, 0.5] }),
    // 눈
    part(new THREE.SphereGeometry(0.085, 8, 8), '#254438', { pos: [0.17, 0.63, 0.4] }),
    part(new THREE.SphereGeometry(0.085, 8, 8), '#254438', { pos: [-0.17, 0.63, 0.4] }),
    // 눈동자 하이라이트
    part(new THREE.SphereGeometry(0.032, 6, 6), '#ffffff', { pos: [0.2, 0.67, 0.46] }),
    part(new THREE.SphereGeometry(0.032, 6, 6), '#ffffff', { pos: [-0.14, 0.67, 0.46] }),
    // 볼
    part(new THREE.SphereGeometry(0.075, 6, 6), '#ff9ec4', { pos: [0.3, 0.5, 0.33], scale: [1, 0.7, 0.5] }),
    part(new THREE.SphereGeometry(0.075, 6, 6), '#ff9ec4', { pos: [-0.3, 0.5, 0.33], scale: [1, 0.7, 0.5] }),
    // 새싹
    part(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 5), '#4fa26a', { pos: [0, 1.02, 0] }),
    part(new THREE.SphereGeometry(0.17, 8, 6), '#8ee06d', { pos: [0.12, 1.2, 0], scale: [1.1, 0.32, 0.7], rot: [0, 0, 0.5] }),
    part(new THREE.SphereGeometry(0.14, 8, 6), '#a8ef82', { pos: [-0.1, 1.14, 0], scale: [1.1, 0.3, 0.65], rot: [0, 0, -0.5] }),
    // 발
    part(new THREE.SphereGeometry(0.17, 8, 6), '#5ecb9c', { pos: [0.2, 0.1, 0.02], scale: [1, 0.55, 1.15] }),
    part(new THREE.SphereGeometry(0.17, 8, 6), '#5ecb9c', { pos: [-0.2, 0.1, 0.02], scale: [1, 0.55, 1.15] }),
  ]);
}

function buildMonsterGeometry() {
  return mergeParts([
    // 몸통(흰색 → 재질 색으로 구역별 색이 된다)
    part(new THREE.SphereGeometry(0.55, 14, 10), '#ffffff', { pos: [0, 0.5, 0], scale: [1.05, 0.9, 1] }),
    // 눈
    part(new THREE.SphereGeometry(0.09, 8, 8), '#22352e', { pos: [0.19, 0.6, 0.44] }),
    part(new THREE.SphereGeometry(0.09, 8, 8), '#22352e', { pos: [-0.19, 0.6, 0.44] }),
    // 입(웃는 점)
    part(new THREE.SphereGeometry(0.05, 6, 6), '#22352e', { pos: [0, 0.44, 0.5], scale: [1.6, 0.7, 0.6] }),
    // 뿔
    part(new THREE.ConeGeometry(0.1, 0.26, 6), '#ffd166', { pos: [0, 1.0, 0] }),
    // 발
    part(new THREE.SphereGeometry(0.16, 8, 6), '#e6e6e6', { pos: [0.24, 0.1, 0.05], scale: [1, 0.5, 1.2] }),
    part(new THREE.SphereGeometry(0.16, 8, 6), '#e6e6e6', { pos: [-0.24, 0.1, 0.05], scale: [1, 0.5, 1.2] }),
  ]);
}

// ── 월드 생성 ─────────────────────────────────────────────

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: BALANCE.render.antialias,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, BALANCE.render.maxPixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = makeSkyTexture();
  scene.fog = new THREE.Fog(
    BALANCE.world.fogColor,
    BALANCE.world.fogNear,
    BALANCE.world.fogFar
  );

  const camera = new THREE.PerspectiveCamera(BALANCE.camera.fov, 1, 0.1, 420);
  camera.position.set(0, 14, 20);

  // 조명 (그림자 맵 없이 밝고 귀엽게: 반구광 + 방향광)
  const hemi = new THREE.HemisphereLight(0xdff2ff, 0x9fd07e, 0.82);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2cf, 0.88);
  sun.position.set(28, 46, 18);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbcd7ff, 0.28);
  rim.position.set(-22, 16, -30);
  scene.add(rim);

  const rng = mulberry32(BALANCE.world.seed);
  const sharedMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  // ── 지형 ─────────────────────────────────────
  const R = BALANCE.world.islandRadius;
  const SEG = 104;
  const groundGeo = new THREE.PlaneGeometry(R * 2, R * 2, SEG, SEG);
  groundGeo.rotateX(-Math.PI / 2);

  const pos = groundGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cZone = ZONES.map((z) => new THREE.Color(z.ground));
  const cSand = new THREE.Color(BALANCE.world.sandColor);
  const cDeep = new THREE.Color('#4f9fb0');
  const tmpColor = new THREE.Color();
  const tmpZone = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = terrainHeight(x, z);
    pos.setY(i, y);

    // 구역 색 가중 평균
    let wsum = 0;
    tmpZone.setRGB(0, 0, 0);
    for (let k = 0; k < ZONES.length; k += 1) {
      const zn = ZONES[k];
      const d = Math.hypot(x - zn.x, z - zn.z) / zn.r;
      const w = Math.pow(clamp(1 - d, 0, 1), 1.1);
      if (w > 0) {
        tmpZone.r += cZone[k].r * w;
        tmpZone.g += cZone[k].g * w;
        tmpZone.b += cZone[k].b * w;
        wsum += w;
      }
    }
    if (wsum > 0.0001) {
      tmpColor.setRGB(tmpZone.r / wsum, tmpZone.g / wsum, tmpZone.b / wsum);
    } else {
      tmpColor.set('#9fd67c');
    }

    // 해변 모래 (반지름 56~72 구간)
    const d = Math.hypot(x, z) / R;
    const sand = 1 - clamp((0.88 - d) / 0.16, 0, 1);
    if (sand > 0) tmpColor.lerp(cSand, sand * 0.95);

    // 물 밑
    if (y < BALANCE.world.waterY + 0.4) {
      tmpColor.lerp(cDeep, clamp((BALANCE.world.waterY + 0.4 - y) / 3, 0, 1) * 0.8);
    }

    // 명암 변화(단조로움 방지): 잔결 + 큰 얼룩
    const patch = (Math.sin(x * 0.12 + 1.7) * Math.cos(z * 0.1 - 0.6) + 1) / 2;
    const n = 0.9 + 0.1 * ((Math.sin(x * 3.1) * Math.cos(z * 2.7) + 1) / 2) + 0.1 * patch;
    colors[i * 3] = clamp(tmpColor.r * n, 0, 1);
    colors[i * 3 + 1] = clamp(tmpColor.g * n, 0, 1);
    colors[i * 3 + 2] = clamp(tmpColor.b * n, 0, 1);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  );
  ground.position.y = 0;
  scene.add(ground);

  // ── 바다 ─────────────────────────────────────
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 4, R * 4),
    new THREE.MeshLambertMaterial({
      color: BALANCE.world.waterColor,
      transparent: true,
      opacity: 0.86,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = BALANCE.world.waterY;
  scene.add(water);

  // ── 소품 배치 도우미 ─────────────────────────
  function placeOK(x, z, minH = 0.1) {
    if (Math.hypot(x, z) > R * 0.86) return false;
    return terrainHeight(x, z) > BALANCE.world.waterY + minH;
  }

  const dummy = new THREE.Object3D();

  function makeInstanced(geo, items, mat = sharedMat) {
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    im.frustumCulled = false;
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.ry || 0, 0);
      const s = it.s || 1;
      dummy.scale.set(s * (it.sx || 1), s * (it.sy || 1), s * (it.sz || 1));
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    scene.add(im);
    return im;
  }

  function scatterInZone(zoneIdx, count, opts = {}) {
    const zone = ZONES[zoneIdx];
    const out = [];
    let guard = 0;
    while (out.length < count && guard < count * 60) {
      guard += 1;
      const a = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * zone.r * (opts.spread || 0.92);
      const x = zone.x + Math.cos(a) * rad;
      const z = zone.z + Math.sin(a) * rad;
      if (!placeOK(x, z, opts.minH || 0.2)) continue;
      if (zoneIndexAt(x, z) !== zoneIdx && !opts.allowOutside) continue;
      out.push({
        x,
        z,
        y: terrainHeight(x, z),
        ry: rng() * Math.PI * 2,
        s: (opts.min || 0.85) + rng() * ((opts.max || 1.2) - (opts.min || 0.85)),
      });
    }
    return out;
  }

  // 나무 (초원 22, 숲 48, 절벽 8)
  const trees = [
    ...scatterInZone(0, 24, { min: 0.9, max: 1.35, spread: 0.95 }),
    ...scatterInZone(1, 46, { min: 0.95, max: 1.5, spread: 0.95 }),
    ...scatterInZone(2, 8, { min: 0.8, max: 1.1, spread: 0.9 }),
  ];
  makeInstanced(buildTreeGeometry(), trees);

  // 버섯 (숲 34, 초원 10)
  const mushrooms = [
    ...scatterInZone(1, 34, { min: 0.8, max: 1.5, spread: 0.94 }),
    ...scatterInZone(0, 8, { min: 0.7, max: 1.1, spread: 0.95 }),
  ];
  makeInstanced(buildMushroomGeometry(), mushrooms);

  // 별조각 결정 (절벽 30, 숲 5)
  const crystals = [
    ...scatterInZone(2, 30, { min: 0.8, max: 1.6, spread: 0.92 }),
    ...scatterInZone(1, 5, { min: 0.6, max: 0.9, spread: 0.9 }),
  ];
  makeInstanced(buildCrystalGeometry(), crystals);

  // 바위 (전역)
  const rocks = [];
  for (let i = 0; i < 46; i += 1) {
    const zi = Math.floor(rng() * 3);
    const z = ZONES[zi];
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * z.r * 0.95;
    const x = z.x + Math.cos(a) * rad;
    const zz = z.z + Math.sin(a) * rad;
    if (!placeOK(x, zz, 0.2)) continue;
    rocks.push({ x, z: zz, y: terrainHeight(x, zz), ry: rng() * 6.28, s: 0.7 + rng() * 0.9 });
  }
  makeInstanced(buildRockGeometry(), rocks);

  // 풀 (초원·숲)
  const grass = [
    ...scatterInZone(0, 150, { min: 0.8, max: 1.6, spread: 0.98 }),
    ...scatterInZone(1, 110, { min: 0.8, max: 1.5, spread: 0.98 }),
  ];
  makeInstanced(buildGrassGeometry(), grass);

  // 꽃 (초원)
  const flowers = scatterInZone(0, 70, { min: 0.8, max: 1.5, spread: 0.98 });
  makeInstanced(buildFlowerGeometry(), flowers);

  // ── 채집 노드 ────────────────────────────────
  const ZONE_NODE_MIX = {
    0: { wood: 4, scrap: 4, ore: 0 },
    1: { wood: 3, scrap: 2, ore: 3 },
    2: { wood: 0, scrap: 3, ore: 4 },
  };

  const nodes = [];
  const byType = { wood: [], scrap: [], ore: [] };
  for (let zi = 0; zi < ZONES.length; zi += 1) {
    for (const type of MATERIAL_KEYS) {
      const n = ZONE_NODE_MIX[zi][type] || 0;
      for (let k = 0; k < n; k += 1) {
        const zone = ZONES[zi];
        let x = 0;
        let z = 0;
        let ok = false;
        for (let tries = 0; tries < 40 && !ok; tries += 1) {
          const a = rng() * Math.PI * 2;
          const rad = (0.15 + Math.sqrt(rng()) * 0.72) * zone.r;
          x = zone.x + Math.cos(a) * rad;
          z = zone.z + Math.sin(a) * rad;
          ok = placeOK(x, z, 0.4) && zoneIndexAt(x, z) === zi;
        }
        if (!ok) continue;
        const node = {
          i: nodes.length,
          type,
          zone: zi,
          x,
          z,
          y: terrainHeight(x, z),
          ready: true,
          respawnAt: 0,
          modelIndex: byType[type].length,
        };
        nodes.push(node);
        byType[type].push(node);
      }
    }
  }

  const nodeMeshes = {};
  for (const type of MATERIAL_KEYS) {
    const list = byType[type];
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(buildNodeGeometry(type), sharedMat, list.length);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    scene.add(im);
    nodeMeshes[type] = im;
  }

  function syncNode(node, scale = 1) {
    const im = nodeMeshes[node.type];
    if (!im) return;
    dummy.position.set(node.x, node.y, node.z);
    dummy.rotation.set(0, (node.i * 1.7) % 6.28, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    im.setMatrixAt(node.modelIndex, dummy.matrix);
    im.instanceMatrix.needsUpdate = true;
  }

  for (const node of nodes) syncNode(node, node.ready ? 1 : 0.001);

  // 채집 대상 표시용 링 (하나를 돌려쓴다)
  const ringGeo = new THREE.TorusGeometry(1.05, 0.085, 6, 22);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.95 });
  const targetRing = new THREE.Mesh(ringGeo, ringMat);
  targetRing.visible = false;
  scene.add(targetRing);

  // ── 몽글이(적 1종) ───────────────────────────
  const monsterGeo = buildMonsterGeometry();
  const monsterMats = [
    new THREE.MeshLambertMaterial({ vertexColors: true, color: '#ffc0ae' }),
    new THREE.MeshLambertMaterial({ vertexColors: true, color: '#9fe8e0' }),
    new THREE.MeshLambertMaterial({ vertexColors: true, color: '#c6b3ff' }),
  ];
  const flashMat = new THREE.MeshLambertMaterial({ vertexColors: true, color: '#ffffff', emissive: new THREE.Color('#ff8080') });

  const monsters = [];
  for (let zi = 0; zi < ZONES.length; zi += 1) {
    const count = BALANCE.monsters.counts[zi] || 0;
    const zone = ZONES[zi];
    const st = monsterStats(zi);
    for (let k = 0; k < count; k += 1) {
      let x = zone.x;
      let z = zone.z;
      const spawn = BALANCE.world.spawn;
      const clear = BALANCE.world.spawnClearRadius;
      for (let tries = 0; tries < 60; tries += 1) {
        const a = rng() * Math.PI * 2;
        const rad = (0.2 + Math.sqrt(rng()) * 0.66) * zone.r;
        x = zone.x + Math.cos(a) * rad;
        z = zone.z + Math.sin(a) * rad;
        if (!placeOK(x, z, 0.4) || zoneIndexAt(x, z) !== zi) continue;
        if (Math.hypot(x - spawn.x, z - spawn.z) < clear) continue;
        break;
      }
      const mesh = new THREE.Mesh(monsterGeo, monsterMats[zi]);
      mesh.frustumCulled = true;
      scene.add(mesh);
      monsters.push({
        i: monsters.length,
        zone: zi,
        x,
        z,
        homeX: x,
        homeZ: z,
        y: terrainHeight(x, z),
        hp: st.maxHp,
        maxHp: st.maxHp,
        damage: st.damage,
        exp: st.exp,
        speed: st.speed,
        aggroRange: st.aggroRange,
        attackRange: st.attackRange,
        attackCooldown: st.attackCooldown,
        attackTimer: 0,
        alive: true,
        respawnAt: 0,
        facing: 0,
        wanderT: rng() * 3,
        wanderA: rng() * 6.28,
        vx: 0,
        vz: 0,
        hitFlash: 0,
        hop: rng() * 6.28,
        mesh,
      });
    }
  }

  // 그림자(발밑 타원) — 인스턴스 하나로 전부 그린다
  const shadowGeo = new THREE.CircleGeometry(0.62, 12);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: radialTexture('rgba(30,60,45,0.42)', 'rgba(30,60,45,0)'),
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  });
  const shadowIM = new THREE.InstancedMesh(shadowGeo, shadowMat, monsters.length + 1);
  shadowIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadowIM.frustumCulled = false;
  scene.add(shadowIM);

  // ── 플레이어 ─────────────────────────────────
  const playerGroup = new THREE.Group();
  const playerBody = new THREE.Mesh(buildPlayerGeometry(), sharedMat);
  playerBody.scale.setScalar(1.12);
  playerGroup.add(playerBody);

  // 스킬 이펙트용 링
  const skillRingGeo = new THREE.RingGeometry(0.85, 1.0, 40);
  skillRingGeo.rotateX(-Math.PI / 2);
  const skillRingMat = new THREE.MeshBasicMaterial({
    color: '#c9b8ff',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const skillRing = new THREE.Mesh(skillRingGeo, skillRingMat);
  skillRing.position.y = 0.12;
  skillRing.visible = false;
  playerGroup.add(skillRing);

  // 레벨업 광선 링
  const upRingMat = new THREE.MeshBasicMaterial({
    color: '#ffe066',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const upRing = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.0, 36).rotateX(-Math.PI / 2), upRingMat);
  upRing.visible = false;
  scene.add(upRing);

  // 캐릭터 위치 표시용 발밑 링(나무·몽글이에 가려도 위치를 알 수 있게)
  const footRingMat = new THREE.MeshBasicMaterial({
    color: '#eafff5',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const footRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.92, 28).rotateX(-Math.PI / 2), footRingMat);
  footRing.position.y = 0.06;
  playerGroup.add(footRing);

  const player = {
    group: playerGroup,
    body: playerBody,
    x: ZONES[0].x,
    z: ZONES[0].z + 12,
    facing: 0,
    moving: false,
    bob: 0,
    flash: 0,
    y: 0,
    skillFx: { t: -1, dur: 0.6 },
  };
  player.y = terrainHeight(player.x, player.z);
  playerGroup.position.set(player.x, player.y, player.z);
  scene.add(playerGroup);

  // ── 구역 결계 ────────────────────────────────
  const gates = [];
  for (let zi = 1; zi < ZONES.length; zi += 1) {
    const zone = ZONES[zi];
    const geo = new THREE.SphereGeometry(zone.r, 30, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#9d8cf0',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(geo, mat);
    dome.position.set(zone.x, terrainHeight(zone.x, zone.z) - 0.6, zone.z);
    scene.add(dome);

    const signMat = new THREE.SpriteMaterial({
      map: makeGateTexture(`🔒 Lv.${zone.unlockLevel}`, zone.name),
      transparent: true,
      depthWrite: false,
    });
    const sign = new THREE.Sprite(signMat);
    sign.position.set(zone.x, terrainHeight(zone.x, zone.z) + 6.5, zone.z);
    sign.scale.set(9.5, 4.75, 1);
    scene.add(sign);

    // 결계 바닥 링: 멀리서도 '여기는 아직 못 간다'가 보이게
    const ringGeo = new THREE.RingGeometry(zone.r - 0.9, zone.r + 0.5, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#b9a6ff',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const floorRing = new THREE.Mesh(ringGeo, ringMat);
    floorRing.position.set(zone.x, terrainHeight(zone.x, zone.z) + 0.12, zone.z);
    scene.add(floorRing);

    gates.push({ zone: zi, dome, sign, floorRing, open: false, openT: 0, baseY: dome.position.y });
  }

  // ── 파티클 ───────────────────────────────────
  const P_COUNT = 220;
  const pPos = new Float32Array(P_COUNT * 3);
  const pCol = new Float32Array(P_COUNT * 3);
  const pData = [];
  for (let i = 0; i < P_COUNT; i += 1) {
    pPos[i * 3 + 1] = -999;
    pData.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0 });
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const points = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      size: 0.34,
      map: dotTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      sizeAttenuation: true,
      alphaTest: 0.02,
    })
  );
  points.frustumCulled = false;
  scene.add(points);

  let pCursor = 0;
  const tmpCol = new THREE.Color();

  function burst(x, y, z, color, count = 12, power = 3.2, up = 3.0) {
    tmpCol.set(color);
    for (let i = 0; i < count; i += 1) {
      const idx = pCursor;
      pCursor = (pCursor + 1) % P_COUNT;
      const d = pData[idx];
      const a = Math.random() * Math.PI * 2;
      const sp = power * (0.4 + Math.random() * 0.8);
      pPos[idx * 3] = x + (Math.random() - 0.5) * 0.4;
      pPos[idx * 3 + 1] = y + Math.random() * 0.6;
      pPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
      d.vx = Math.cos(a) * sp;
      d.vz = Math.sin(a) * sp;
      d.vy = up * (0.5 + Math.random());
      d.g = 9.5;
      d.life = 0;
      d.max = 0.55 + Math.random() * 0.5;
      tmpCol.toArray(pCol, idx * 3);
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  function updateParticles(dt) {
    let touched = false;
    for (let i = 0; i < P_COUNT; i += 1) {
      const d = pData[i];
      if (d.life >= d.max) continue;
      d.life += dt;
      touched = true;
      if (d.life >= d.max) {
        pPos[i * 3 + 1] = -999;
        continue;
      }
      d.vy -= d.g * dt;
      pPos[i * 3] += d.vx * dt;
      pPos[i * 3 + 1] += d.vy * dt;
      pPos[i * 3 + 2] += d.vz * dt;
      const fade = 1 - d.life / d.max;
      pCol[i * 3] *= 1;
      // 페이드는 크기 대신 색으로(어두워지며 사라짐)
      pCol[i * 3] *= 0.985;
      pCol[i * 3 + 1] *= 0.985;
      pCol[i * 3 + 2] *= 0.985;
      if (fade < 0.02) pPos[i * 3 + 1] = -999;
    }
    if (touched) {
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;
    }
  }

  // ── 카메라/리사이즈 ──────────────────────────
  let viewW = 1;
  let viewH = 1;
  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    renderer.setSize(viewW, viewH, false);
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();
  }
  resize();

  function placeCamera(px, pz, yaw, instant) {
    const cam = BALANCE.camera;
    const targetX = px + Math.sin(yaw) * cam.dist;
    const targetZ = pz + Math.cos(yaw) * cam.dist;
    const gy = terrainHeight(targetX, targetZ);
    const desiredY = Math.max(gy, terrainHeight(px, pz)) + cam.height;
    const k = instant ? 1 : cam.lerp;
    camera.position.x += (targetX - camera.position.x) * k;
    camera.position.y += (desiredY - camera.position.y) * k;
    camera.position.z += (targetZ - camera.position.z) * k;
    camera.lookAt(px, terrainHeight(px, pz) + 1.5, pz);
  }

  // ── 매 프레임 시각 갱신 ──────────────────────
  function syncPlayer(dt, t) {
    const p = player;
    p.y = terrainHeight(p.x, p.z);
    const bobSpeed = p.moving ? 11 : 4;
    p.bob += dt * bobSpeed;
    const bobY = p.moving ? Math.abs(Math.sin(p.bob)) * 0.14 : Math.sin(p.bob) * 0.045;
    playerGroup.position.set(p.x, p.y + bobY, p.z);
    const targetRot = p.facing;
    let diff = targetRot - playerGroup.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    playerGroup.rotation.y += diff * Math.min(1, dt * 16);
    const squash = p.moving ? 1 + Math.sin(p.bob * 2) * 0.03 : 1;
    playerBody.scale.set(1 / squash, squash, 1 / squash);
  }

  function syncMonster(m, dt, t) {
    if (!m.alive) {
      m.mesh.visible = false;
      return;
    }
    m.mesh.visible = true;
    m.hop += dt * (6 + m.speed * 1.4);
    const bob = Math.abs(Math.sin(m.hop)) * 0.16;
    m.y = terrainHeight(m.x, m.z);
    m.mesh.position.set(m.x, m.y + bob, m.z);
    m.mesh.rotation.y = m.facing;
    const sq = 1 + Math.sin(m.hop * 2) * 0.06;
    m.mesh.scale.set(1 / sq, sq, 1 / sq);
    m.mesh.material = m.hitFlash > 0 ? flashMat : monsterMats[m.zone];
  }

  function updateShadows() {
    const arr = [player, ...monsters];
    for (let i = 0; i < arr.length; i += 1) {
      const a = arr[i];
      const alive = a.alive !== false;
      const y = terrainHeight(a.x, a.z) + 0.045;
      dummy.position.set(a.x, y, a.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(alive ? (i === 0 ? 1.05 : 1) : 0.001);
      dummy.updateMatrix();
      shadowIM.setMatrixAt(i, dummy.matrix);
    }
    shadowIM.instanceMatrix.needsUpdate = true;
  }

  function update(dt, t) {
    if (player.flash > 0) {
      player.flash = Math.max(0, player.flash - dt);
      if (player.flash === 0) playerBody.material = sharedMat;
    }
    updateParticles(dt);
    updateShadows();

    // 결계 숨쉬기
    for (const g of gates) {
      if (g.open) {
        if (g.openT < 1) {
          g.openT = Math.min(1, g.openT + dt * 0.85);
          const k = 1 - g.openT;
          g.dome.material.opacity = 0.22 * k;
          g.dome.scale.setScalar(1 + g.openT * 0.12);
          g.sign.material.opacity = k;
          if (g.floorRing) g.floorRing.material.opacity = 0.75 * k;
          if (g.openT >= 1) {
            g.dome.visible = false;
            g.sign.visible = false;
            if (g.floorRing) g.floorRing.visible = false;
          }
        }
      } else {
        g.dome.material.opacity = 0.2 + Math.sin(t * 1.7) * 0.045;
        g.sign.position.y = g.baseY + 8.5 + Math.sin(t * 1.4) * 0.25;
        if (g.floorRing) g.floorRing.material.opacity = 0.6 + Math.sin(t * 2.1) * 0.15;
      }
    }

    // 스킬 링
    if (player.skillFx.t >= 0) {
      player.skillFx.t += dt;
      const k = player.skillFx.t / player.skillFx.dur;
      if (k >= 1) {
        player.skillFx.t = -1;
        skillRing.visible = false;
        skillRingMat.opacity = 0;
      } else {
        skillRing.visible = true;
        const r = BALANCE.skill.radius * (0.25 + k * 0.85);
        skillRing.scale.setScalar(r);
        skillRingMat.opacity = 0.85 * (1 - k);
      }
    }

    // 레벨업 링
    if (upRing.visible) {
      upRingMat.opacity -= dt * 1.1;
      upRing.scale.multiplyScalar(1 + dt * 0.9);
      upRing.position.y = player.y + 0.1 + Math.sin(t * 6) * 0.05;
      if (upRingMat.opacity <= 0) upRing.visible = false;
    }

    // 채집 링 회전
    if (targetRing.visible) {
      targetRing.rotation.y = t * 2.2;
      const s = 1 + Math.sin(t * 5) * 0.06;
      targetRing.scale.setScalar(s);
    }

    // 물결
    water.position.y = BALANCE.world.waterY + Math.sin(t * 0.8) * 0.05;
  }

  function flashPlayer() {
    player.flash = 0.22;
    playerBody.material = flashMat;
  }

  return {
    renderer,
    scene,
    camera,
    player,
    nodes,
    monsters,
    gates,
    nodeMeshes,
    ring: targetRing,
    resize,
    placeCamera,
    syncPlayer,
    syncMonster,
    syncNode,
    update,
    burst,
    flashPlayer,
    showLevelUpRing(x, y, z) {
      upRing.position.set(x, y + 0.1, z);
      upRing.scale.setScalar(1);
      upRingMat.opacity = 0.95;
      upRing.visible = true;
    },
    castSkillFx() {
      player.skillFx.t = 0;
      player.skillFx.dur = 0.62;
    },
    setGateOpen(zoneIdx, instant = false) {
      const g = gates.find((gg) => gg.zone === zoneIdx);
      if (!g) return;
      if (instant) {
        g.open = true;
        g.openT = 1;
        g.dome.visible = false;
        g.sign.visible = false;
      } else {
        g.open = true;
      }
    },
    getDrawInfo() {
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      };
    },
  };
}
