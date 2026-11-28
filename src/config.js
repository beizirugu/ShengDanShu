// ============================================================
// 全局美学配置、确定性伪随机生成器与数学缓动工具
// ============================================================

export const CFG = {
  seed: 20251225,

  // 圣诞树几何参数（更宽展丰满的经典比例 + 10.8 万微粒）
  treeBaseY: -1.55,
  treeHeight: 18.2,
  treeBaseRadius: 8.0,       // 适当加宽底部半径，树形更饱满大气
  treeLayers: 11,
  treeParticles: 84000,
  treeInnerParticles: 24000,
  treeCoreWisps: 8500,
  treeOrnaments: 380,
  fairyLights: 1850,
  spiralTurns: 3.85,

  // 阶段 1–4 特效规模
  stage1Turns: 2.35,
  explosionRadius: 21.5,     // 3D 圆柱漩涡半径（立柱高壁可看内侧）
  upperRingRadius: 25.0,
  vortexMistPuffs: 2400,
  pillarParticles: 6500,

  // 环境参数
  groundY: -1.65,
  starCount: 3200,
  snowCount: 9500,
  ambientDustCount: 900,

  // 全域多形态真实烟花参数
  fwPoolSize: 28,
  fwOuterRays: 280,
  fwOuterSegs: 14,
  fwInnerRays: 70,
  fwInnerSegs: 8,

  // 前段紧凑 -> 粒子汇树与逐层点亮从容放慢 (~26 秒完整编排后永续盛典)
  animDuration: 26.0,
  treeRotSpeed: 0.13,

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
