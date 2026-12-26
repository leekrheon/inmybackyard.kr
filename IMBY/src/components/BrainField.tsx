import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { loadGraphic } from '../lib/loadImage';

/**
 * Silver Pixel Field — 피그마 AI로 렌더한 크롬 뇌(또는 로고)를 픽셀 단위로 샘플링해 3D 파티클로 다시 세운다.
 *  - 밝기 = 은색 톤, 하이라이트 픽셀은 제각각 반짝인다
 *  - 스크롤을 내리면 흩어지고, 올리면 다시 모인다 (스프링처럼 쫀득하게 따라온다)
 *
 * 이중 투영(아나모픽) 모드 — topSrc 를 주면:
 *  픽셀 하나하나의 (x, y)는 정면에서 본 뇌를, (x, z)는 위에서 본 글자(IMBY)를 이루도록 공간에 배치한다.
 *  모양이 바뀌는 게 아니라 카메라가 위로 올라가며 내려다보는 순간, 같은 픽셀들이 다른 그림으로 읽힌다.
 *  (참고: 정면에선 로고, 돌아가면 병이 되는 공중 설치물 영상의 원리)
 */
const SRC = '/media/brain-silver.png';
const GRID = 300; // 가로 샘플 수

/**
 * 워프 — 글자와 별이 보는 사람 쪽으로 쏟아져 나와 화면 밖으로 사라진다 (스타워즈식 원근).
 * 카메라는 직교지만, 시선 방향 깊이(위에서 볼 땐 곧 Y축 높이)로 원근 배율을 직접 계산한다.
 * 가까운(높은) 픽셀일수록 먼저·빠르게 지나간다. uWarp 0 이면 원래 그림 그대로.
 */
const WARP = /* glsl */ `
  uniform float uWarp;
  // 눈까지의 거리 중 얼마나 다가왔는지 (0 = 제자리, 1 = 눈앞을 통과)
  // near: 위에서 내려다볼 때 얼마나 가까운(높은)지 0~1
  float warpAt(float w, float near, float seed) {
    return 1.5 * pow(w, 2.4) * (0.8 + 0.7 * near + 0.08 * seed);
  }
  // 별은 옆으로 옮기지 않는다 — IMBY 를 이루던 자리 그대로, 소실점에서 곧게 커지기만 한다
  float warpScale(float f) { return 1.0 / max(1.0 - f, 0.03); }
`;

/**
 * 광원 — 워프 동안 화면의 빛은 소실점 깊숙한 곳의 푸른 흰빛 하나에서 나온다.
 * 별·빛줄기·성운이 모두 이 광원까지의 실제 거리로 밝기를 받는다 (거리 제곱에 반비례).
 * 그래서 중심은 밝고, 가장자리와 화면 앞쪽으로 갈수록 어두워져 깊이가 읽힌다.
 */
const LAMP = /* glsl */ `
  const float STAR_GAIN = 0.8; // 별·빛줄기 전체 밝기
  const vec3 LAMP_COLOR = vec3(0.80, 0.88, 1.0);
  // 광원의 세기: 서서히 켜져 화면이 넘어가는 순간 가장 밝고, 배너에 자리를 내주며 꺼진다
  float lampPower(float w) { return smoothstep(0.12, 0.60, w) * (1.0 - smoothstep(0.66, 0.95, w)); }
  // axis: 시선 축에서 벗어난 거리, f: 광원 쪽에서 우리 쪽으로 다가온 정도
  float lampAt(vec2 axis, float f, float w) {
    float z = 0.3 + 1.5 * f;
    return 2.6 * lampPower(w) / (1.0 + 1.5 * (dot(axis, axis) * 1.4 + z * z));
  }
`;

/** 별 하나의 색과 빛 번짐 */
const STARLIGHT = /* glsl */ `
  // 별의 색온도: 소수는 주황(약 3500K), 다수는 흰색 → 청백색(약 10000K)
  vec3 starColor(float seed) {
    float t = fract(seed * 17.31);
    return t < 0.18
      ? mix(vec3(1.0, 0.70, 0.45), vec3(1.0, 0.90, 0.78), t / 0.18)
      : mix(vec3(1.0, 0.97, 0.94), vec3(0.64, 0.77, 1.0), (t - 0.18) / 0.82);
  }
  // 망원경으로 본 별: 날카로운 핵 + 옅게 번지는 후광 + 밝은 별에만 생기는 십자 회절선
  // px = 스프라이트 크기(픽셀). 반환 x = 흰 핵, y = 색이 도는 빛
  vec2 starShape(vec2 uv, float px, float bright) {
    vec2 p = (uv - 0.5) * 2.0;
    float d = length(p);
    float edge = max(0.0, 1.0 - d);
    float coreR = clamp(1.5 / px + 0.07, 0.07, 0.6);
    float core = exp(-d * d / (coreR * coreR));
    float halo = edge * edge * edge * 0.34 / (1.0 + d * d * 26.0) * 2.2;
    vec2 a = abs(p);
    float thin = 34.0;
    float spike = exp(-a.y * thin) * pow(max(0.0, 1.0 - a.x), 3.0) + exp(-a.x * thin) * pow(max(0.0, 1.0 - a.y), 3.0);
    spike *= smoothstep(0.55, 1.0, bright) * smoothstep(14.0, 34.0, px) * 0.6;
    return vec2(core, (halo + spike) * smoothstep(0.0, 0.12, edge));
  }
`;

export const VERT = /* glsl */ `
  ${WARP}
  ${LAMP}
  attribute float aLum;
  attribute float aLum2;
  attribute vec2 aVis;
  attribute float aNear;
  attribute float aSeed;
  attribute vec3 aScatter;
  uniform float uTime;
  uniform float uIn;
  uniform float uView;
  uniform float uSize;
  uniform float uPR;
  uniform float uOrtho;
  varying float vLum;
  varying float vSpark;
  varying float vVis;
  varying float vIn;
  varying float vPass;
  varying float vMorph;
  varying float vExpo;
  varying float vLit;
  varying float vBright;
  varying float vPx;
  varying float vSeed;

  void main() {
    float k = smoothstep(0.0, 1.0, clamp(uIn * 1.25 - aSeed * 0.25, 0.0, 1.0));
    vIn = k;
    vec3 p = mix(aScatter, position, k);
    // 숨쉬듯 아주 미세한 일렁임
    p += vec3(0.0, 0.0, 1.0) * sin(uTime * 1.3 + position.x * 6.0 + position.y * 4.0) * 0.004;

    vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
    float zoomIn = 1.0;
    vPass = 1.0;
    vMorph = 0.0;
    vExpo = 1.0;
    vLit = 0.0;
    if (uWarp > 0.0) {
      float f = warpAt(uWarp, aNear, aSeed);
      zoomIn = warpScale(f);
      vLit = lampAt(mv.xy, f, uWarp);
      mv.xy = mv.xy * zoomIn;
      vPass = 1.0 - smoothstep(0.78, 0.95, f); // 눈앞을 지나는 순간 사라진다
      vMorph = smoothstep(0.02, 0.26, f); // 네모 픽셀이 다가오며 진짜 별로 바뀐다
      vExpo = mix(0.28, 1.0, smoothstep(0.08, 0.5, f)); // 아직 빽빽할 때 하얗게 뭉치지 않게
    }
    gl_Position = projectionMatrix * mv;

    // 위에서 본 글자는 한 단계 밝게
    float lum = mix(aLum, min(1.0, aLum2 * 1.3 + 0.14), uView);
    vVis = mix(aVis.x, aVis.y, smoothstep(0.15, 0.85, uView));
    // 하이라이트 반짝임: 밝은 픽셀일수록 자주, 날카롭게
    float tw = pow(max(0.0, sin(uTime * (1.2 + aSeed * 2.6) + aSeed * 40.0)), 24.0);
    vSpark = tw * smoothstep(0.55, 0.95, lum);
    vLum = lum;

    float persp = uOrtho > 0.5 ? uOrtho : 2.2 / -mv.z;
    gl_PointSize = uSize * uPR * (0.75 + lum * 0.55 + vSpark * 1.6) * persp;
    // 실제 밤하늘처럼 대부분은 작고 희미하고, 드물게 아주 밝은 별이 섞인다
    vSeed = fract(aSeed * 91.7 + position.x * 3.1);
    vBright = pow(vSeed, 7.0);
    float starPx = (3.0 + lum * 2.2 + vBright * 24.0) * uPR * min(pow(zoomIn, 0.62), 3.2);
    gl_PointSize = min(mix(gl_PointSize, starPx, vMorph * vMorph), 110.0 * uPR);
    vPx = gl_PointSize;
  }
`;

export const FRAG = /* glsl */ `
  precision highp float;
  varying float vLum;
  varying float vSpark;
  varying float vVis;
  varying float vIn;
  varying float vPass;
  varying float vMorph;
  varying float vExpo;
  varying float vLit;
  varying float vBright;
  varying float vPx;
  varying float vSeed;
  ${LAMP}
  ${STARLIGHT}
  void main() {
    if (vVis < 0.02 || vIn < 0.01 || vPass < 0.01) discard;
    // 정사각 픽셀 — 가장자리만 살짝 깎아 계단을 줄인다
    vec2 c = abs(gl_PointCoord - 0.5);
    float box = step(max(c.x, c.y), 0.46);
    if (vMorph <= 0.0 && box < 0.5) discard;
    vec3 shadow = vec3(0.30, 0.32, 0.36);
    vec3 mid = vec3(0.68, 0.70, 0.74);
    vec3 hi = vec3(0.97, 0.98, 1.0);
    vec3 col = vLum < 0.5 ? mix(shadow, mid, vLum * 2.0) : mix(mid, hi, (vLum - 0.5) * 2.0);
    col += vSpark * 1.4;
    float a = 0.35 + vLum * 0.65;
    // 흩어진 픽셀은 거의 투명했다가 모일수록 또렷해진다 — 캔버스 네모 경계가 드러나지 않게
    float fade = smoothstep(0.0, 0.75, vIn);
    vec4 pixel = vec4(col, clamp(a + vSpark, 0.0, 1.0) * box);
    if (vMorph > 0.0) {
      vec2 st = starShape(gl_PointCoord, vPx, vBright);
      vec3 tint = mix(starColor(vSeed), LAMP_COLOR, clamp(vLit * 0.5, 0.0, 0.7));
      vec3 light = (mix(tint, vec3(1.0), 0.75) * st.x * 1.15 + tint * st.y) * (0.45 + vLum * 0.5 + vBright) * vExpo * (0.55 + vLit) * STAR_GAIN;
      pixel = vec4(mix(pixel.rgb * pixel.a, light, vMorph), 1.0);
    }
    gl_FragColor = vec4(pixel.rgb, pixel.a * vVis * fade * vPass);
  }
`;

/** 배경 별 — 같은 은색 사각 픽셀. 3D 공간에 흩어 두어 시점을 돌리면 함께 돈다 */
const STAR_VERT = /* glsl */ `
  ${WARP}
  ${LAMP}
  attribute float aSeed;
  attribute float aMag;
  attribute float aNear;
  uniform float uTime;
  uniform float uPR;
  uniform float uFade;
  varying float vA;
  varying float vLit;
  varying float vPx;
  varying float vBright;
  varying float vSeed;
  void main() {
    vec4 mv = viewMatrix * vec4(position, 1.0);
    float zoomIn = 1.0, pass = 1.0;
    vLit = 0.0;
    if (uWarp > 0.0) {
      float f = warpAt(uWarp, aNear, aSeed);
      vLit = lampAt(mv.xy, f, uWarp);
      zoomIn = warpScale(f);
      mv.xy = mv.xy * zoomIn;
      pass = 1.0 - smoothstep(0.8, 0.96, f);
    }
    gl_Position = projectionMatrix * mv;
    // 천천히 숨쉬듯 깜빡이고, 몇몇은 가끔 반짝 빛난다
    float tw = 0.55 + 0.45 * sin(uTime * (0.4 + aSeed * 1.3) + aSeed * 60.0);
    float flash = pow(max(0.0, sin(uTime * (0.25 + aSeed * 0.5) + aSeed * 90.0)), 40.0);
    vA = (0.22 + aMag * 0.7) * tw * uFade + flash * 0.7 * uFade;
    vA *= pass;
    vSeed = aSeed;
    vBright = smoothstep(0.35, 1.0, aMag);
    gl_PointSize = min((2.4 + aMag * 5.0 + vBright * 20.0 + flash * 3.0) * uPR * min(pow(zoomIn, 0.5), 2.4), 90.0 * uPR);
    vPx = gl_PointSize;
  }
`;
const STAR_FRAG = /* glsl */ `
  precision highp float;
  varying float vA;
  varying float vLit;
  varying float vPx;
  varying float vBright;
  varying float vSeed;
  ${LAMP}
  ${STARLIGHT}
  void main() {
    if (vA < 0.004) discard;
    vec2 st = starShape(gl_PointCoord, vPx, vBright);
    vec3 tint = mix(starColor(vSeed), LAMP_COLOR, clamp(vLit * 0.5, 0.0, 0.7));
    gl_FragColor = vec4((mix(tint, vec3(1.0), 0.6) * st.x * 1.2 + tint * st.y * 1.1) * (0.9 + vLit) * STAR_GAIN, vA);
  }
`;

/**
 * 워프 빛줄기 — 별마다 가느다란 띠 하나. 머리는 지금 위치, 꼬리는 조금 전 위치라 빨라질수록 길게 늘어난다.
 * 1px 선이 아니라 부드러운 단면과 뾰족한 꼬리를 가진 띠라서, 카메라에 찍힌 빛의 궤적처럼 보인다.
 */
const STREAK_VERT = /* glsl */ `
  ${WARP}
  ${LAMP}
  attribute vec3 iPos;
  attribute float aNear;
  attribute float aSeed;
  attribute float aBright;
  uniform vec2 uRes;
  uniform float uPR;
  varying float vA;
  varying vec2 vQ;
  varying float vSeed;
  void main() {
    vec4 mv = viewMatrix * modelMatrix * vec4(iPos, 1.0);
    float head = warpAt(uWarp, aNear, aSeed);
    vA = 0.0; vQ = position.xy; vSeed = aSeed;
    if (uWarp <= 0.0 || head > 0.96) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float tail = warpAt(max(0.0, uWarp - 0.075), aNear, aSeed);
    float hs = warpScale(head);
    vec2 h = (projectionMatrix * vec4(mv.xy * hs, mv.z, 1.0)).xy;
    vec4 tc = projectionMatrix * vec4(mv.xy * warpScale(tail), mv.z, 1.0);
    vec2 dir = (h - tc.xy) * uRes;
    float len = length(dir);
    dir = len > 0.001 ? dir / len : vec2(1.0, 0.0);
    float wide = (0.9 + aBright * 1.3) * uPR * min(sqrt(hs), 2.6);
    vec2 off = vec2(-dir.y, dir.x) * position.y * wide / uRes * 2.0;
    gl_Position = vec4(mix(h, tc.xy, position.x) + off, tc.z, 1.0);
    vA = STAR_GAIN * aBright * (0.4 + 1.1 * lampAt(mv.xy, head, uWarp)) * smoothstep(0.05, 0.35, head) * (1.0 - smoothstep(0.82, 0.96, head));
  }
`;
const STREAK_FRAG = /* glsl */ `
  precision highp float;
  varying float vA;
  varying vec2 vQ;
  varying float vSeed;
  ${STARLIGHT}
  void main() {
    float across = exp(-vQ.y * vQ.y * 5.0);
    float along = pow(1.0 - vQ.x, 1.7);
    // 머리는 희고 뜨겁게, 꼬리로 갈수록 별 색에서 푸른빛으로 식는다
    vec3 col = mix(mix(vec3(1.0), starColor(vSeed), 0.5), vec3(0.42, 0.58, 1.0), vQ.x);
    gl_FragColor = vec4(col, vA * across * along);
  }
`;

/**
 * 하이퍼스페이스 빛줄기 — 스타워즈의 광속 도약처럼 소실점 둘레 360도를 고르게 채운다.
 * 각도·거리·깊이를 저불일치 수열로 나눠 뭉치거나 비는 방향이 없고, 지나간 별은 뒤에서 다시 온다.
 */
const HYPER_VERT = /* glsl */ `
  ${LAMP}
  attribute vec3 iStar; // 각도, 축에서 벗어난 거리, 깊이(0~1)
  attribute float aSeed;
  attribute float aBright;
  uniform float uWarp;
  uniform vec2 uRes;
  uniform float uPR;
  varying float vA;
  varying vec2 vQ;
  varying float vSeed;
  float travel(float w) { return 2.4 * pow(w, 2.4); }
  void main() {
    vQ = position.xy; vSeed = aSeed;
    float z = fract(iStar.z - travel(uWarp));
    float zt = min(1.0, z + travel(uWarp) - travel(max(0.0, uWarp - 0.075)));
    float near = max(z, 0.05);
    vec2 c = (projectionMatrix * viewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xy;
    vec2 dir = vec2(cos(iStar.x), sin(iStar.x));
    vec2 fit = vec2(uRes.y / uRes.x, 1.0);
    float wide = (0.8 + aBright) * uPR * min(0.7 / sqrt(near), 2.4);
    vec2 p = dir * iStar.y / mix(near, max(zt, 0.05), position.x);
    p += vec2(-dir.y, dir.x) * position.y * wide / uRes.y * 2.0;
    gl_Position = vec4(c + p * fit, 0.0, 1.0);
    float on = smoothstep(0.16, 0.5, uWarp) * (1.0 - smoothstep(0.86, 1.0, uWarp));
    vA = STAR_GAIN * aBright * on * smoothstep(1.0, 0.8, z) * smoothstep(0.03, 0.12, z) * (0.4 + 0.7 * lampAt(dir * iStar.y, 1.0 - z, uWarp));
  }
`;
const HYPER_COUNT = 900;
const SEAM_COUNT = 150; // 글자 한가운데(M 과 B 사이)는 소실점이라 틈이 그대로 벌어진다 — 글자 별은 두고 뒤쪽 별로 채운다

/** 워프 공간 — 소실점에서 밀려오는 성운 먼지와, 끝에 영상으로 넘겨 주는 빛 */
const SPACE_VERT = /* glsl */ `
  uniform vec2 uRes;
  varying vec2 vP;
  void main() {
    vec2 c = (projectionMatrix * viewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xy;
    vP = (position.xy - c) * vec2(uRes.x / uRes.y, 1.0);
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const SPACE_FRAG = /* glsl */ `
  precision highp float;
  uniform float uWarp;
  varying vec2 vP;
  ${LAMP}
  float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, v = 0.0; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  void main() {
    float d = length(vP) + 1e-4;
    vec2 dir = vP / d;
    // 로그 거리 좌표: 깊이로 나아가면 무늬가 소실점에서 바깥으로 밀려 나온다
    float z = log(d) * 1.3 - pow(uWarp, 2.4) * 5.0;
    float n = fbm(vec3(dir * 1.7, z) + 11.0);
    float m = fbm(vec3(dir * 3.4, z * 1.6) + 31.0);
    float dust = smoothstep(0.40, 0.85, n) * (0.4 + m);
    // 광원 쪽으로 한 걸음씩 되짚어 그 사이에 낀 먼지의 양을 잰다 → 빛을 받는 면은 밝고 뒷면은 그늘진다
    float block = 0.0;
    for (int i = 1; i <= 3; i++) block += smoothstep(0.40, 0.85, fbm(vec3(dir * 1.7, z - float(i) * 0.22) + 11.0));
    float shade = exp(-block * 1.1);
    float power = lampPower(uWarp);
    float fall = 1.0 / (1.0 + 2.2 * d * d);
    vec3 body = mix(vec3(0.20, 0.27, 0.52), vec3(0.46, 0.40, 0.60), m);
    vec3 col = body * dust * (0.10 + 2.0 * shade * fall) * power * smoothstep(0.03, 0.4, d);
    // 광원 자체: 좁은 핵과 넓은 산란광
    float g = power;
    col += LAMP_COLOR * g * (0.035 / (d * d * 3.0 + d + 0.05) + 0.12 * exp(-d * 2.2)) * smoothstep(3.0, 0.0, d);
    col += (hash(vec3(gl_FragCoord.xy, uWarp * 91.0)) - 0.5) / 255.0 * g; // 띠 현상 방지
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;
const WARP_SEC = 2.6; // 출발부터 마지막 픽셀이 지나갈 때까지
const WARP_HOLD = 0.7; // IMBY 가 완성된 뒤 잠깐 읽을 시간
const WARP_CUE = 0.58; // 워프의 이 지점(앞쪽 픽셀이 빠져나갈 때)에서 onWarp 를 부른다

/** 별똥별 — 화면 기준으로 떨어지는 픽셀 꼬리. 머리는 밝고 꼬리로 갈수록 사라진다 */
const METEOR_VERT = /* glsl */ `
  attribute float aA;
  uniform float uPR;
  varying float vA;
  void main() {
    vA = aA;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = (2.0 + aA * 2.6) * uPR;
  }
`;
const METEOR_FRAG = /* glsl */ `
  precision highp float;
  varying float vA;
  void main() {
    if (vA < 0.01) discard;
    vec2 c = abs(gl_PointCoord - 0.5);
    gl_FragColor = vec4(vec3(0.92, 0.94, 1.0), vA * exp(-dot(c, c) * 14.0));
  }
`;


/** 실루엣 안쪽까지의 거리(체스보드 거리 변환, 픽셀 단위) */
function insideDistance(mask: Uint8Array, W: number, H: number) {
  const INF = 1e6;
  const d = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) d[i] = mask[i] ? INF : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!d[i]) continue;
    const a = x > 0 ? d[i - 1] : 0, b = y > 0 ? d[i - W] : 0;
    d[i] = Math.min(d[i], a + 1, b + 1);
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x;
    if (!d[i]) continue;
    const a = x < W - 1 ? d[i + 1] : 0, b = y < H - 1 ? d[i + W] : 0;
    d[i] = Math.min(d[i], a + 1, b + 1);
  }
  return d;
}

type Mode = 'image' | 'shape';
type Crop = [number, number, number, number]; // sx, sy, sw, sh (원본 이미지 픽셀)
type Sample = { xs: number[]; ys: number[]; zs: number[]; lums: number[]; aspect: number };

/**
 * 이미지 한 장 → 점 목록. x는 -1..1, y는 위가 +, z는 볼륨.
 * image: 사진 밝기를 그대로 은색 톤으로 / shape: 단색 도형에 크롬 볼륨·조명을 입힌다.
 */
export function sample(img: HTMLImageElement | HTMLCanvasElement, mode: Mode, grid: number, crop?: Crop, trim = false, keepAll = false): Sample {
  const iw = (img as HTMLImageElement).naturalWidth || img.width || 1, ih = (img as HTMLImageElement).naturalHeight || img.height || 1;
  const [sx, sy, sw, sh] = crop ?? [0, 0, iw, ih];
  const W = grid, H = Math.max(1, Math.round((grid * sh) / sw));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  const px = cx.getImageData(0, 0, W, H).data;
  const N = W * H;
  const lum = new Float32Array(N);
  const mask = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const l = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
    const a = px[i * 4 + 3] / 255;
    lum[i] = l * a;
    mask[i] = l * a > (mode === 'shape' ? 0.4 : 0.07) ? 1 : 0;
  }
  const dist = insideDistance(mask, W, H);
  let maxD = 1;
  for (let i = 0; i < N; i++) if (dist[i] > maxD) maxD = dist[i];

  if (mode === 'shape') {
    // 가장자리가 둥글게 솟은 볼륨의 기울기로 조명을 계산해 은색 명암을 만든다
    const hgt = new Float32Array(N);
    for (let i = 0; i < N; i++) hgt[i] = mask[i] ? Math.sqrt(Math.min(1, dist[i] / maxD)) : 0;
    const L = [-0.45, 0.55, 0.7]; const ll = Math.hypot(L[0], L[1], L[2]); L[0] /= ll; L[1] /= ll; L[2] /= ll;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!mask[i]) continue;
      const gx = (hgt[y * W + Math.min(W - 1, x + 1)] - hgt[y * W + Math.max(0, x - 1)]) * 0.5;
      const gy = (hgt[Math.min(H - 1, y + 1) * W + x] - hgt[Math.max(0, y - 1) * W + x]) * 0.5;
      let nx = -gx * 9, ny = gy * 9, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      const rz = 2 * diff * nz - L[2];
      const spec = Math.pow(Math.max(0, rz), 18);
      const band = 0.2 * Math.sin((y / H) * Math.PI * 2.6 + (x / W) * 5); // 크롬 반사 띠
      lum[i] = Math.max(0.05, Math.min(1, 0.05 + diff * diff * 0.62 + spec * 0.75 + band + (Math.random() - 0.5) * 0.12));
      dist[i] = hgt[i];
    }
  } else {
    for (let i = 0; i < N; i++) dist[i] = dist[i] / maxD;
  }

  // trim: 이미지의 검은 여백을 잘라 오브젝트 테두리 기준으로 꽉 차게
  let bx0 = 0, by0 = 0, bx1 = W - 1, by1 = H - 1;
  if (trim) {
    bx0 = W; by0 = H; bx1 = 0; by1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    if (bx1 <= bx0 || by1 <= by0) { bx0 = 0; by0 = 0; bx1 = W - 1; by1 = H - 1; }
  }
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
  const aspect = bh / bw;
  const depth = mode === 'shape' ? 0.07 : 0.62;
  const out: Sample = { xs: [], ys: [], zs: [], lums: [], aspect };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!mask[i]) continue;
    const l = lum[i];
    // 어두운 곳은 듬성듬성, 밝은 곳은 촘촘하게
    if (!keepAll && Math.random() > (mode === 'shape' ? 0.22 + l * 0.7 : 0.35 + l * 0.9)) continue;
    const vol = mode === 'shape' ? dist[i] : Math.sqrt(dist[i]);
    out.xs.push(((x - bx0) / bw - 0.5) * 2);
    out.ys.push(-((y - by0) / bh - 0.5) * 2 * aspect);
    out.zs.push(vol * depth + (l - 0.5) * (mode === 'shape' ? 0.02 : 0.08));
    out.lums.push(l);
  }
  return out;
}

type Props = {
  className?: string;
  /** 정면에서 보이는 이미지 (png · svg) */
  src?: string;
  mode?: Mode;
  /** 가로 샘플 수 */
  grid?: number;
  /** 컨테이너에 꽉 차게 카메라 거리를 맞출지 */
  fit?: boolean;
  /** 마우스 회전 세기 */
  tilt?: number;
  /** 스크롤을 스프링처럼 따라 움직일지 */
  springy?: boolean;
  /** 위에서 내려다볼 때 읽히는 이미지 (단색 로고) */
  topSrc?: string;
  /** topSrc 에서 잘라 쓸 영역 */
  topCrop?: Crop;
  /** 0 = 정면, 1 = 카메라가 올라가 위에서 내려다봄 */
  view?: number;
  /** 스크롤을 내리면 픽셀이 흩어질지 */
  dissolve?: boolean;
  /** 화면에 처음 보인 뒤 몇 ms 후에 픽셀이 모이기 시작할지 (여러 개를 차례로 띄울 때) */
  delay?: number;
  /** false 면 픽셀이 모이는 연출 없이 처음부터 완성된 모양 */
  assemble?: boolean;
  /** 배경에 흩뿌릴 픽셀 별 개수 (0 이면 없음) */
  stars?: number;
  /** topSrc 글자가 완성되면 보는 사람 쪽으로 쏟아지며 사라질지 */
  warp?: boolean;
  /** 워프로 사라지기 시작할 때 한 번 (이어질 장면을 띄우는 신호) */
  onWarp?: () => void;
  /** 워프가 끝난 뒤 배경 별을 다시 띄울지. false 면 그리기를 멈춘다 */
  starsAfter?: boolean;
};

export default function BrainField({ className = '', src = SRC, mode = 'image', grid = GRID, fit = false, tilt = 1, springy = true, topSrc, topCrop, view = 0, dissolve = true, delay = 0, assemble = true, stars = 0, warp = false, onWarp, starsAfter = true }: Props) {
  const host = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const warpRef = useRef({ warp, onWarp, starsAfter });
  warpRef.current = { warp, onWarp, starsAfter };
  const cropKey = topCrop?.join(',') ?? '';

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dual = !!topSrc;
    // 이중 투영은 정확한 시점에서만 그림이 맞으므로 마우스 기울기를 아주 작게
    const tiltAmt = dual ? tilt * 0.12 : tilt;
    let disposed = false;
    let raf = 0;

    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
    const pr = Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(pr);
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // 이중 투영은 직교 카메라: 깊이에 따른 원근 왜곡이 없어 정면·위 두 시점 모두 그림이 정확히 맞는다
    const VIEW_H = 1.12; // 화면에 보일 세로 반높이(월드 단위)
    const camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = dual
      ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30)
      : new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    const baseZ = dual ? 6 : 3.75;
    camera.position.set(0, 0, baseZ);
    const group = new THREE.Group();
    scene.add(group);

    // ---------- 배경 별 ----------
    // 그림(뇌·글자)이 있는 가운데 덩어리는 비워 두고, 그 바깥 넓은 공간에 흩뿌린다
    const starU = { uTime: { value: 0 }, uPR: { value: Math.min(window.devicePixelRatio, 2) }, uFade: { value: 0 }, uWarp: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
    // 점 목록 → 빛줄기 띠 (점 하나당 사각 띠 하나, 인스턴싱)
    const streaks: { geo: THREE.BufferGeometry; mat: THREE.ShaderMaterial; obj: THREE.Mesh }[] = [];
    const addStreaks = (parent: THREE.Object3D, idx: number[], pos: Float32Array, seed: Float32Array, bright: (i: number) => number, near: Float32Array) => {
      const n = idx.length;
      const p = new Float32Array(n * 3), s = new Float32Array(n), br = new Float32Array(n), nr = new Float32Array(n);
      idx.forEach((i, k) => {
        p.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], k * 3);
        s[k] = seed[i]; br[k] = bright(i); nr[k] = near[i];
      });
      const g = new THREE.InstancedBufferGeometry();
      // x: 0 머리 → 1 꼬리, y: 띠의 폭
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.instanceCount = n;
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(p, 3));
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 1));
      g.setAttribute('aBright', new THREE.InstancedBufferAttribute(br, 1));
      g.setAttribute('aNear', new THREE.InstancedBufferAttribute(nr, 1));
      const m = new THREE.ShaderMaterial({ uniforms: { uWarp: starU.uWarp, uRes: starU.uRes, uPR: starU.uPR }, vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const obj = new THREE.Mesh(g, m);
      obj.frustumCulled = false;
      obj.visible = false; // 워프 동안에만 그린다
      parent.add(obj);
      streaks.push({ geo: g, mat: m, obj });
    };
    let starGeo: THREE.BufferGeometry | null = null, starMat: THREE.ShaderMaterial | null = null;
    if (stars > 0) {
      const sp = new Float32Array(stars * 3), ss = new Float32Array(stars), sm = new Float32Array(stars), sn = new Float32Array(stars);
      for (let i = 0; i < stars; i++) {
        let x = 0, y = 0, z = 0;
        do { x = (Math.random() * 2 - 1) * 4.2; y = (Math.random() * 2 - 1) * 3.2; z = (Math.random() * 2 - 1) * 4.2; }
        while (Math.hypot(x / 1.35, y / 0.95, z / 1.35) < 1);
        sp[i * 3] = x; sp[i * 3 + 1] = y; sp[i * 3 + 2] = z;
        ss[i] = Math.random();
        sn[i] = y / 6.4 + 0.5;
        sm[i] = Math.pow(Math.random(), 2.6); // 대부분 희미하고 몇 개만 밝게
      }
      starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      starGeo.setAttribute('aSeed', new THREE.BufferAttribute(ss, 1));
      starGeo.setAttribute('aMag', new THREE.BufferAttribute(sm, 1));
      starGeo.setAttribute('aNear', new THREE.BufferAttribute(sn, 1));
      starMat = new THREE.ShaderMaterial({ uniforms: starU, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const pts = new THREE.Points(starGeo, starMat);
      pts.renderOrder = -1;
      pts.frustumCulled = false;
      scene.add(pts);
      if (dual && warp && !reduced) addStreaks(scene, Array.from({ length: stars }, (_, i) => i), sp, ss, (i) => 0.45 + sm[i] * 0.55, sn);
    }

    if (dual && warp && !reduced) {
      const st = new Float32Array((HYPER_COUNT + SEAM_COUNT) * 3), se = new Float32Array(HYPER_COUNT + SEAM_COUNT), br = new Float32Array(HYPER_COUNT + SEAM_COUNT);
      for (let i = 0; i < HYPER_COUNT; i++) {
        // R3 수열: 세 값이 서로 겹치지 않으며 공간을 고르게 채운다
        const a = (i * 0.8191725134) % 1, b = (i * 0.6710436067) % 1, d = (i * 0.5497004779) % 1;
        st.set([a * Math.PI * 2, 0.07 + 1.1 * Math.sqrt(b), d], i * 3);
        se[i] = Math.random(); br[i] = 0.4 + Math.random() * 0.4;
      }
      for (let k = 0; k < SEAM_COUNT; k++) {
        const i = HYPER_COUNT + k;
        const x = (((k * 0.7548776662) % 1) - 0.5) * 0.08, y = (k % 2 ? 1 : -1) * (0.03 + 0.5 * ((k * 0.5698402910) % 1));
        st.set([Math.atan2(y, x), Math.hypot(x, y), (k * 0.6180339887) % 1], i * 3);
        se[i] = Math.random(); br[i] = 0.25 + Math.random() * 0.35;
      }
      const hg = new THREE.InstancedBufferGeometry();
      hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
      hg.setIndex([0, 1, 2, 0, 2, 3]);
      hg.instanceCount = HYPER_COUNT + SEAM_COUNT;
      hg.setAttribute('iStar', new THREE.InstancedBufferAttribute(st, 3));
      hg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(se, 1));
      hg.setAttribute('aBright', new THREE.InstancedBufferAttribute(br, 1));
      const hm = new THREE.ShaderMaterial({ uniforms: { uWarp: starU.uWarp, uRes: starU.uRes, uPR: starU.uPR }, vertexShader: HYPER_VERT, fragmentShader: STREAK_FRAG, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const ho = new THREE.Mesh(hg, hm);
      ho.frustumCulled = false;
      ho.visible = false;
      scene.add(ho);
      streaks.push({ geo: hg, mat: hm, obj: ho });

      const g = new THREE.PlaneGeometry(2, 2);
      const m = new THREE.ShaderMaterial({ uniforms: { uWarp: starU.uWarp, uRes: starU.uRes }, vertexShader: SPACE_VERT, fragmentShader: SPACE_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const obj = new THREE.Mesh(g, m);
      obj.frustumCulled = false;
      obj.visible = false;
      obj.renderOrder = -2;
      scene.add(obj);
      streaks.push({ geo: g, mat: m, obj });
    }

    // ---------- 별똥별: 1.2초마다 하나씩, 화면 위쪽에서 비스듬히 떨어진다 ----------
    // 카메라에 붙여 두어, 뇌를 돌려도 늘 화면 기준으로 떨어진다
    const M_POOL = 4, M_TRAIL = 26;
    type Meteor = { x: number; y: number; dx: number; dy: number; age: number; life: number; len: number; on: boolean };
    const meteors: Meteor[] = Array.from({ length: M_POOL }, () => ({ x: 0, y: 0, dx: 0, dy: 0, age: 0, life: 1, len: 0.3, on: false }));
    let mGeo: THREE.BufferGeometry | null = null, mMat: THREE.ShaderMaterial | null = null;
    let mPos: Float32Array | null = null, mA: Float32Array | null = null;
    let nextMeteor = 1.2;
    if (stars > 0) {
      mPos = new Float32Array(M_POOL * M_TRAIL * 3);
      mA = new Float32Array(M_POOL * M_TRAIL);
      mGeo = new THREE.BufferGeometry();
      mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
      mGeo.setAttribute('aA', new THREE.BufferAttribute(mA, 1));
      mGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
      mMat = new THREE.ShaderMaterial({ uniforms: { uPR: starU.uPR }, vertexShader: METEOR_VERT, fragmentShader: METEOR_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const mPts = new THREE.Points(mGeo, mMat);
      mPts.frustumCulled = false;
      mPts.position.z = -2; // 카메라 바로 앞 평면
      camera.add(mPts);
      scene.add(camera);
    }
    const spawnMeteor = () => {
      const m = meteors.find((x) => !x.on);
      if (!m || !(camera instanceof THREE.OrthographicCamera)) return;
      // 보이는 하늘 안(가로 오른쪽 3/4, 세로 위쪽 절반)에서 시작해 왼쪽 아래로 가로지른다
      const W = camera.right, top = camera.top, bot = camera.bottom, H = (top - bot) / 2;
      m.x = (-0.1 + Math.random() * 1.0) * W; m.y = bot + (top - bot) * (0.55 + Math.random() * 0.4);
      const ang = THREE.MathUtils.degToRad(200 + Math.random() * 25); // 왼쪽 아래로 비스듬히
      const sp = (1.6 + Math.random() * 1.2) * H;
      m.dx = Math.cos(ang) * sp; m.dy = Math.sin(ang) * sp;
      m.age = 0; m.life = 0.7 + Math.random() * 0.5; m.len = (0.22 + Math.random() * 0.2) * H; m.on = true;
    };
    const updateMeteors = (dt: number) => {
      if (!mPos || !mA || !mGeo) return;
      nextMeteor -= dt;
      if (nextMeteor <= 0) { if (!starU.uWarp.value) spawnMeteor(); nextMeteor += 1.2; }
      meteors.forEach((m, k) => {
        if (m.on) { m.age += dt; if (m.age > m.life) m.on = false; }
        const life = m.on ? m.age / m.life : 1;
        const fade = m.on ? Math.sin(Math.min(1, life) * Math.PI) : 0; // 스르륵 나타났다 사라짐
        const hx = m.x + m.dx * m.age, hy = m.y + m.dy * m.age;
        const sp = Math.hypot(m.dx, m.dy) || 1;
        for (let j = 0; j < M_TRAIL; j++) {
          const f = j / (M_TRAIL - 1);
          const i = k * M_TRAIL + j;
          mPos[i * 3] = hx - (m.dx / sp) * m.len * f;
          mPos[i * 3 + 1] = hy - (m.dy / sp) * m.len * f;
          mPos[i * 3 + 2] = 0;
          mA[i] = fade * Math.pow(1 - f, 1.6) * (j === 0 ? 1 : 0.85);
        }
      });
      (mGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (mGeo.attributes.aA as THREE.BufferAttribute).needsUpdate = true;
    };

    const uniforms = {
      uTime: { value: 0 },
      uIn: { value: reduced || !assemble ? 1 : 0 },
      uView: { value: 0 },
      uSize: { value: 2.6 },
      uPR: { value: pr },
      uOrtho: { value: dual ? 0.6 : 0 },
      uWarp: starU.uWarp,
    };

    let halfW = 0, halfH = 0, orthoH = VIEW_H;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      starU.uRes.value.set(Math.max(1, w * pr), Math.max(1, h * pr));
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      if (camera instanceof THREE.OrthographicCamera) {
        const a = w / h;
        // 가로가 좁은 화면(모바일)에서도 양옆이 잘리지 않게
        orthoH = Math.max(VIEW_H, 1.08 / a);
        camera.left = -orthoH * a; camera.right = orthoH * a; camera.top = orthoH; camera.bottom = -orthoH;
      } else {
        camera.aspect = w / h;
        if (fit && halfW) {
          const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
          camera.position.z = Math.max((halfW * 1.08) / (t * camera.aspect), (halfH * 1.25) / t) + 0.3;
        }
      }
      camera.updateProjectionMatrix();
      uniforms.uSize.value = Math.max(1.6, Math.min(3.2, w / 520));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    // 포인터 → 회전만
    const target = { rx: 0, ry: 0 };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.ry = (((e.clientX - r.left) / r.width) * 2 - 1) * 0.45 * tiltAmt;
      target.rx = (((e.clientY - r.top) / r.height) * 2 - 1) * 0.18 * tiltAmt;
    };
    const onLeave = () => { target.rx = 0; target.ry = 0; };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);

    let geo: THREE.BufferGeometry | null = null;
    let mat: THREE.ShaderMaterial | null = null;
    let visible = true;
    let seenAt = -1; // 처음 화면에 들어온 시각(초)
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && seenAt < 0) seenAt = performance.now() / 1000; }, { threshold: 0 });
    io.observe(el);

    const finish = (pos: Float32Array, lum: Float32Array, lum2: Float32Array, vis: Float32Array, near = new Float32Array(lum.length)) => {
      const n = lum.length;
      const seeds = new Float32Array(n), scat = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        seeds[i] = Math.random();
        // 자기 자리 주변의 부드러운 구름(가우시안)에서 출발 — 멀리 네모 밖에서 날아오지 않는다
        const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
        const spread = 0.35 + Math.random() * 0.75;
        scat[i * 3] = pos[i * 3] * 1.15 + g() * spread;
        scat[i * 3 + 1] = pos[i * 3 + 1] * 1.15 + g() * spread;
        scat[i * 3 + 2] = pos[i * 3 + 2] + g() * spread * 1.4;
      }
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aLum', new THREE.BufferAttribute(lum, 1));
      geo.setAttribute('aLum2', new THREE.BufferAttribute(lum2, 1));
      geo.setAttribute('aVis', new THREE.BufferAttribute(vis, 2));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
      geo.setAttribute('aNear', new THREE.BufferAttribute(near, 1));
      geo.setAttribute('aScatter', new THREE.BufferAttribute(scat, 3));
      mat = new THREE.ShaderMaterial({
        uniforms, vertexShader: VERT, fragmentShader: FRAG,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      group.add(pts);
      if (dual && warp && !reduced) {
        // 글자 픽셀은 일부만 빛줄기를 단다 — 전부 달면 하얗게 뭉친다
        // 글자가 가로로 길어 좌우로 쏠리므로, 방향(각도)별로 같은 수까지만 고른다
        const BINS = 72, bins: number[][] = Array.from({ length: BINS }, () => []);
        for (let i = 0; i < n; i++) if (vis[i * 2 + 1] > 0) bins[Math.floor((Math.atan2(pos[i * 3 + 2], pos[i * 3]) / (Math.PI * 2) + 0.5) * BINS) % BINS].push(i);
        const idx = bins.flatMap((b) => b.map((i) => [Math.random(), i]).sort((p, q) => p[0] - q[0]).slice(0, 26).map((p) => p[1]));
        addStreaks(group, idx, pos, seeds, (i) => 0.35 + lum2[i] * 0.5, near);
      }
      el.classList.add('is-ready');
    };

    Promise.all([loadGraphic(src), topSrc ? loadGraphic(topSrc) : Promise.resolve(null)]).then(([img, img2]) => {
      if (disposed) return;
      const A = sample(img, mode, grid, undefined, fit);
      halfW = 1; halfH = A.aspect;
      resize();

      if (!img2) {
        // 일반 모드: 실루엣 볼륨으로 입체 + 뒤쪽도 얇게 채움
        const pos: number[] = [], lum: number[] = [];
        A.xs.forEach((x, i) => {
          pos.push(x, A.ys[i], A.zs[i]); lum.push(A.lums[i]);
          if (A.zs[i] > 0.15 && Math.random() < 0.28) { pos.push(x, A.ys[i], -A.zs[i] * 0.85); lum.push(A.lums[i] * 0.45); }
        });
        const l = new Float32Array(lum);
        finish(new Float32Array(pos), l, l, new Float32Array(lum.length * 2).fill(1));
        return;
      }

      // ---------- 이중 투영 ----------
      // 위에서 볼 글자(IMBY)는 크롬 도형으로 샘플링하고, 뇌의 가로 폭에 맞춰 x를 정렬한다
      const B = sample(img2, 'shape', 260, topCrop, true);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      A.xs.forEach((x) => { if (x < minX) minX = x; if (x > maxX) maxX = x; });
      A.ys.forEach((y) => { if (y < minY) minY = y; if (y > maxY) maxY = y; });
      // 뇌 픽셀 묶음의 가로 중심을 0에 맞춘다 → 위에서 본 IMBY도 화면 가로 정중앙
      const midX = (minX + maxX) / 2;
      for (let i = 0; i < A.xs.length; i++) A.xs[i] -= midX;
      minX -= midX; maxX -= midX;
      const spanX = maxX - minX;
      const C = 240; // 열 개수
      const col = (x: number) => Math.max(0, Math.min(C - 1, Math.floor(((x - minX) / spanX) * C)));
      // 글자: x를 뇌 폭(-1..1 → minX..maxX)으로, 세로(위가 +)를 깊이 z로. 위가 화면 위쪽 = 카메라에서 먼 쪽(-z)
      const bx = B.xs.map((x) => minX + ((x + 1) / 2) * spanX);
      const bz = B.ys.map((y) => -y * (spanX / 2));
      const colsA: number[][] = Array.from({ length: C }, () => []);
      const colsB: number[][] = Array.from({ length: C }, () => []);
      A.xs.forEach((x, i) => colsA[col(x)].push(i));
      bx.forEach((x, i) => colsB[col(x)].push(i));
      const shuffle = (a: number[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const zRange = spanX * B.aspect; // 글자 깊이 폭
      const cw = spanX / C;

      const pos: number[] = [], lum: number[] = [], lum2: number[] = [], vis: number[] = [], near: number[] = [];
      for (let c = 0; c < C; c++) {
        const ca = shuffle(colsA[c]), cb = shuffle(colsB[c]);
        const n = Math.max(ca.length, cb.length);
        const from = pos.length / 3;
        for (let k = 0; k < n; k++) {
          const ia = ca.length ? ca[k % ca.length] : -1;
          const ib = cb.length ? cb[k % cb.length] : -1;
          const x = ia >= 0 ? A.xs[ia] : bx[ib] + (Math.random() - 0.5) * cw;
          // 정면용 y: 뇌 픽셀. 뇌가 없는 열이면 위에서만 보이도록 아무 높이에 두고 정면에선 숨긴다
          const y = ia >= 0 ? A.ys[ia] : minY + Math.random() * (maxY - minY);
          // 위에서 볼 z: 글자 픽셀. 글자가 없는 열이면 뇌 볼륨 깊이를 쓰고 위에서 볼 땐 숨긴다
          const z = ib >= 0 ? bz[ib] : (Math.random() - 0.5) * zRange;
          pos.push(x, y, z);
          lum.push(ia >= 0 ? A.lums[ia] : 0);
          lum2.push(ib >= 0 ? B.lums[ib] : 0);
          // 같은 픽셀을 복제해 개수를 맞춘 점은 그 시점에서 숨겨 밝기가 겹치지 않게
          vis.push(ia >= 0 && k < ca.length ? 1 : 0, ib >= 0 && k < cb.length ? 1 : 0);
        }
        // 날아오는 순서는 높이(Y) 순이되 열마다 0~1로 고르게 편다.
        // 뇌의 높낮이를 그대로 쓰면 좌우가 다른 속도로 다가와 글자가 기울어 보인다
        const seen = Array.from({ length: n }, (_, k) => from + k).filter((i) => vis[i * 2 + 1]).sort((a, b) => pos[a * 3 + 1] - pos[b * 3 + 1]);
        for (let k = 0; k < n; k++) near.push(0.5);
        seen.forEach((i, k) => { near[i] = (k + 0.5) / seen.length; });
      }
      finish(new Float32Array(pos), new Float32Array(lum), new Float32Array(lum2), new Float32Array(vis), new Float32Array(near));
    }).catch(() => { /* 원본·저용량 모두 실패: 그 자리만 비워 둔다 */ });

    const clock = new THREE.Clock();
    let intro = reduced || !assemble ? 1 : 0;
    let lastY = window.scrollY, posY = 0, posV = 0, str = 0, strV = 0;
    let rotX = 0, rotY = 0;
    let v = 0; // 0 정면 → 1 위에서 (처음 한 번 자동 전환)
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const TOP = Math.PI / 2;

    // ---------- 드래그로 자유롭게 돌려 보기 (이중 투영 모드) ----------
    // elev: 0 = 정면(뇌), π/2 = 위(IMBY). azim: 좌우로 도는 각.
    let manual = false, dragging = false;
    let elev = 0, azim = 0, elevGoal = 0, azimGoal = 0;
    let px0 = 0, py0 = 0;
    // 터치: 세로로 쓸면 페이지 스크롤(touch-action: pan-y), 가로로 쓸기 시작하면 그때부터 자유 회전.
    // 짧게 톡 치면 뇌 ↔ IMBY 를 뒤집는다.
    let touchId = -1, tx0 = 0, ty0 = 0, tt0 = 0, touchArmed = false;
    const takeOver = () => { if (!manual) { manual = true; elev = ease(v) * TOP; azim = 0; } };
    // ---------- 워프 상태 ----------
    let warpT = 0, hold = 0, cued = false, warped = false, cleared = false;
    const onDown = (e: PointerEvent) => {
      if (!dual || warpT > 0 || warped) return;
      if (e.pointerType === 'touch') {
        touchId = e.pointerId; tx0 = px0 = e.clientX; ty0 = py0 = e.clientY; tt0 = performance.now(); touchArmed = true;
        return;
      }
      if (e.button !== 0) return;
      takeOver();
      dragging = true; px0 = e.clientX; py0 = e.clientY;
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('is-dragging');
      e.preventDefault();
    };
    const onDrag = (e: PointerEvent) => {
      if (warpT > 0) { touchArmed = false; return; }
      if (touchArmed && e.pointerId === touchId && !dragging) {
        const dx = e.clientX - tx0, dy = e.clientY - ty0;
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          takeOver(); dragging = true; touchArmed = false; px0 = e.clientX; py0 = e.clientY;
          el.classList.add('is-dragging');
        }
        return;
      }
      if (!dragging) return;
      const dx = e.clientX - px0, dy = e.clientY - py0;
      px0 = e.clientX; py0 = e.clientY;
      azim -= dx * 0.007;
      // 아래로 끌어내리면 카메라가 앞으로 내려와 뇌가, 위로 올리면 다시 IMBY가 보인다
      elev = Math.max(-0.45, Math.min(TOP, elev - dy * 0.007));
      elevGoal = elev; azimGoal = azim;
    };
    const onUp = (e?: PointerEvent) => {
      if (touchArmed && e && e.pointerId === touchId) {
        touchArmed = false;
        const moved = Math.hypot(e.clientX - tx0, e.clientY - ty0);
        if (e.type === 'pointerup' && moved < 10 && performance.now() - tt0 < 350) {
          // 톡: 지금 보이는 쪽의 반대로 넘긴다
          takeOver();
          const az = Math.atan2(Math.sin(azim), Math.cos(azim));
          azimGoal = azim - az;
          elevGoal = elev > TOP / 2 ? 0 : TOP;
        }
        return;
      }
      if (!dragging) return;
      dragging = false;
      el.classList.remove('is-dragging');
      // 정면·위 두 시점 가까이에서 놓으면 그림이 딱 맞는 구도로 자석처럼 붙는다
      const az = Math.atan2(Math.sin(azim), Math.cos(azim));
      const near = Math.abs(az) < 0.6;
      if (near && elev < 0.38) { elevGoal = 0; azimGoal = azim - az; }
      else if (near && elev > TOP - 0.38) { elevGoal = TOP; azimGoal = azim - az; }
    };
    if (dual) {
      el.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onDrag);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      el.style.touchAction = 'pan-y';
    }
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      if (warped && !warpRef.current.starsAfter) {
        // 배너가 이어받았다: 남은 그림을 지우고 더 그리지 않는다
        if (!cleared) { cleared = true; renderer.clear(); }
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      uniforms.uTime.value = t;
      starU.uTime.value = t;
      starU.uFade.value = Math.min(1, starU.uFade.value + dt * 0.35);
      if (!reduced) updateMeteors(dt);
      // 스크롤: 첫 화면에선 모여 있고, 내려갈수록 흩어지고, 다시 올리면 모인다
      if (geo && seenAt >= 0 && performance.now() / 1000 - seenAt >= delay / 1000) intro = Math.min(1, intro + dt * 0.6);
      const rect = el.getBoundingClientRect();
      const s = Math.min(1, Math.max(0, -rect.top / (rect.height * 0.75)));
      const goal = reduced ? 1 : intro * (dissolve ? 1 - s : 1);
      uniforms.uIn.value += (goal - uniforms.uIn.value) * Math.min(1, dt * 7);

      // 카메라가 위로 올라가 내려다보는 전환 (약 1.8초, 천천히 시작해 천천히 멈춤)
      const vt = viewRef.current;
      v = reduced ? vt : v + Math.sign(vt - v) * Math.min(Math.abs(vt - v), dt / 1.8);
      if (manual && !dragging) {
        elev += (elevGoal - elev) * Math.min(1, dt * 6);
        azim += (azimGoal - azim) * Math.min(1, dt * 6);
      }
      const ang = manual ? elev : ease(v) * TOP;
      const az = manual ? azim : 0;
      const e = Math.max(0, Math.min(1, ang / TOP));
      uniforms.uView.value = e;

      // IMBY 가 완성되어 잠깐 머문 뒤 → 앞으로 쏟아지며 사라진다. 직접 돌려 보는 중엔 기다린다
      if (dual && !reduced && !warped && warpRef.current.warp && geo) {
        if (warpT === 0) {
          const atTop = vt === 1 && e > 0.999 && Math.abs(Math.sin(az / 2)) < 0.002 && uniforms.uIn.value > 0.9;
          if (dragging || touchArmed) hold = 0;
          else if (atTop) hold += dt;
          else if (manual && vt === 1 && s < 0.1) {
            // 뇌 쪽으로 돌려 놓고 손을 뗐다면 잠시 뒤 IMBY 로 되돌린다
            hold += dt;
            if (hold > 2.5) { hold = 0; elevGoal = TOP; azimGoal = Math.round(azim / (Math.PI * 2)) * Math.PI * 2; }
          }
          if (atTop && hold >= WARP_HOLD) { warpT = 1e-4; streaks.forEach((x) => { x.obj.visible = true; }); el.classList.add('is-warped'); }
        } else {
          warpT = Math.min(1, warpT + dt / WARP_SEC);
          if (!cued && warpT >= WARP_CUE) { cued = true; warpRef.current.onWarp?.(); }
          if (warpT >= 1) {
            warped = true;
            group.visible = false;
            streaks.forEach((x) => { x.obj.visible = false; });
            starU.uFade.value = 0; // 별은 처음처럼 서서히 다시 뜬다
          }
        }
        starU.uWarp.value = warped ? 0 : warpT;
      }
      if (dual) {
        const ce = Math.cos(ang), se = Math.sin(ang);
        camera.position.set(ce * Math.sin(az) * baseZ, se * baseZ, ce * Math.cos(az) * baseZ);
        camera.up.set(-se * Math.sin(az), ce, -se * Math.cos(az));
        camera.lookAt(0, 0, 0);
        // 돌아가는 도중 살짝 뒤로 물러났다가 다시 다가온다
        camera.zoom = 1 - Math.sin(e * Math.PI) * 0.14;
        // 내려다본 화면에서 글자가 위쪽에 오도록 시야를 아래로 내린다
        if (camera instanceof THREE.OrthographicCamera) { const off = orthoH * 0.2 * e; camera.top = orthoH - off; camera.bottom = -orthoH - off; }
        camera.updateProjectionMatrix();
      }

      // 쫀득한 스크롤: 스크롤 위치·속도를 스프링으로 따라간다
      if (!reduced && springy) {
        const k = dt * 60;
        const sy = window.scrollY;
        const vel = sy - lastY; lastY = sy;
        const goalY = s * 0.9;
        posV = (posV + (goalY - posY) * 0.06 * k) * Math.pow(0.8, k);
        posY += posV * k;
        const goalS = Math.max(-0.22, Math.min(0.22, vel * 0.006));
        strV = (strV + (goalS - str) * 0.12 * k) * Math.pow(0.72, k);
        str += strV * k;
        group.position.y = dual ? posY * (1 - e) : posY;
        group.scale.set(1 - str * 0.35, 1 + str, 1);
      }
      // 저절로 흔들리는 폭도 tilt 에 맞춰 줄인다 (로고처럼 차분해야 하는 곳은 tilt 를 낮게)
      const idle = reduced ? 0 : Math.sin(t * 0.35) * 0.18 * (dual ? 0.12 : Math.min(1, tilt));
      const hover = manual ? 0 : 1; // 직접 돌려 보는 중엔 마우스 기울기를 끈다
      rotY += ((target.ry + idle) * hover - rotY) * 0.05;
      rotX += (target.rx * hover - rotX) * 0.05;
      // 위에서 본 글자는 마우스에도 기울지 않는다 — 언제나 정확히 수평
      const free = dual ? 1 - e : 1;
      group.rotation.set(rotX * free, rotY * free, 0);
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onDrag);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      geo?.dispose();
      mat?.dispose();
      starGeo?.dispose();
      mGeo?.dispose();
      mMat?.dispose();
      starMat?.dispose();
      streaks.forEach((x) => { x.geo.dispose(); x.mat.dispose(); });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, topSrc, cropKey]);

  return <div ref={host} className={`brain ${className}`} aria-hidden="true" />;
}
