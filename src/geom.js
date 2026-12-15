// 몽글 아일랜드 — 지오메트리 합치기 도우미
//
// 외부 에셋 없이 코드로만 캐릭터/소품을 만든다. 여러 조각(몸·눈·잎사귀)을
// 하나의 지오메트리로 합쳐 정점 색으로 칠하면, 오브젝트 하나가 드로우콜 하나가 된다.

import * as THREE from '../lib/three.module.min.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

// geo 를 위치/회전/크기 변환 + 단색으로 칠해 조각 목록에 넣을 형태로 만든다.
export function part(geo, color, opts = {}) {
  const { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = opts;
  _p.set(pos[0], pos[1], pos[2]);
  _e.set(rot[0], rot[1], rot[2]);
  _q.setFromEuler(_e);
  _s.set(scale[0], scale[1], scale[2]);
  _m.compose(_p, _q, _s);
  const g = geo.clone();
  if (g.index) {
    const ng = g.toNonIndexed();
    g.dispose();
    return { geo: ng.applyMatrix4(_m), color: new THREE.Color(color) };
  }
  return { geo: g.applyMatrix4(_m), color: new THREE.Color(color) };
}

// 조각들을 하나의 BufferGeometry(position/normal/color)로 합친다.
export function mergeParts(parts) {
  let total = 0;
  for (const p of parts) total += p.geo.attributes.position.count;

  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);

  let o = 0;
  for (const p of parts) {
    const pos = p.geo.attributes.position;
    const nor = p.geo.attributes.normal;
    const n = pos.count;
    position.set(pos.array, o * 3);
    if (nor) normal.set(nor.array, o * 3);
    for (let i = 0; i < n; i += 1) {
      color[(o + i) * 3] = p.color.r;
      color[(o + i) * 3 + 1] = p.color.g;
      color[(o + i) * 3 + 2] = p.color.b;
    }
    o += n;
    p.geo.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.computeBoundingSphere();
  return geo;
}

// 둥글고 부드러운 그림자/발광용 원형 텍스처 (캔버스로 절차 생성)
export function radialTexture(inner = 'rgba(0,0,0,0.42)', outer = 'rgba(0,0,0,0)') {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.55, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
