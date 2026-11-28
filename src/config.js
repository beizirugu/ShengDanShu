// ============================================================
// 全局美学配置、确定性伪随机生成器与数学缓动工具
// ============================================================

export const CFG = {
  seed: 20251225,

  // 圣诞树几何参数（饱满丰盈层次 + 10.5 万高密冰晶微粒）
  treeBaseY: -1.55,
  treeHeight: 18.2,
  treeBaseRadius: 6.9,
  treeLayers: 11,            // 11 层饱满交叠垂坠松枝，消除中间空洞感
  treeParticles: 84000,      // 84k 主冠超细腻多层微粒（外金内冰蓝粉）
  treeInnerParticles: 24000, // 24k 内部深层填充冰蓝浅粉结晶微粒
  treeCoreWisps: 8500,       // 内部柔光体积云雾粒子
  treeOrnaments: 380,        // 同色调浅粉珍珠、香槟金球、冰蓝钻饰品
  fairyLights: 1850,         // 细腻暖香槟金、浅粉、冰蓝闪烁灯珠
  spiralTurns: 3.85,         // 舒展自然的星尘丝带圈数

  // 阶段 1–4 特效规模（全屏范围粒子爆发 + ~5% 随机游离粒子）
  stage1Turns: 2.35,
  explosionRadius: 29.8,
  upperRingRadius: 29.0,
  upperRingParticles: 9500,
  vortexMistPuffs: 2400,
  pillarParticles: 6500,

  // 环境参数
  groundY: -1.65,
  starCount: 3200,
  snowCount: 9500,           // 分三层清晰纯净小白雪点（含前景大白雪点 + 中近景中等雪点 + 远景微雪）
  ambientDustCount: 900,     // 少量缓慢飘落的彩色光尘粒子

  // 全域多形态真实烟花参数
  fwPoolSize: 28,
  fwOuterRays: 240,
  fwOuterSegs: 14,
  fwInnerRays: 64,
  fwInnerSegs: 8,

  // 从容沉浸式 ~36 秒单镜头编排（放慢节奏看清每处爆发、汇树与自下而上点亮细节）
  animDuration: 36.0,
  treeRotSpeed: 0.12,

  // 电影级柔和色调映射与节制泛光（保留粉/金/冰蓝细腻层次与高可读性）
  bloomStrength: 0.50,
  bloomRadius: 0.38,
  bloomThreshold: 0.68,
  exposure: 1.05
};

export function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rng = mulberry32(CFG.seed);
export function rnd(min = 0, max = 1) {
  return min + (max - min) * rng();
}

export function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function easeInOutCubic(t) {
  t = clamp01(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeInOutQuint(t) {
  t = clamp01(t);
  return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

export function easeOutCubic(t) {
  t = clamp01(t);
  return 1 - Math.pow(1 - t, 3);
}

export function easeOutQuart(t) {
  t = clamp01(t);
  return 1 - Math.pow(1 - t, 4);
}

export function smoothPhase(time, start, end) {
  return easeInOutCubic((time - start) / (end - start));
}

export function linearPhase(time, start, end) {
  return clamp01((time - start) / (end - start));
}

export function bindSharedUniforms(material, refs) {
  for (const [k, v] of Object.entries(refs)) {
    material.uniforms[k] = v;
  }
  return material;
}
