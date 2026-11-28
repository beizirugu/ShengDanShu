// ============================================================
// 全局美学配置、确定性伪随机生成器与数学缓动工具
// ============================================================

export const CFG = {
  seed: 20251225,

  // 圣诞树几何参数（超高密度细腻冰晶粒子）
  treeBaseY: -1.45,
  treeHeight: 18.0,
  treeBaseRadius: 6.5,
  treeLayers: 9,             // 9 层错落垂坠松枝
  treeParticles: 52000,      // 52k 超细腻冰晶微粒
  treeCoreWisps: 6000,       // 内部柔光体积微粒
  fairyLights: 1350,         // 细腻暖香槟金与冰蓝彩灯
  spiralTurns: 4.8,          // 螺旋圈数

  // 阶段 1–4 特效规模
  stage1Turns: 2.65,         // 00:00–00:02 螺旋升空圈数
  upperRingParticles: 5500,  // 00:03 高密度细腻高空粒子星环
  vortexMistPuffs: 1600,     // 00:03–00:04 银河星云乳白雾团
  pillarParticles: 5200,     // 00:05 冰蓝幽灵光柱细腻微粒

  // 环境参数
  groundY: -1.6,
  starCount: 2800,
  snowCount: 4500,

  // 3D 菊花烟花参数
  fwPoolSize: 16,
  fwOuterRays: 240,
  fwOuterSegs: 12,
  fwInnerRays: 60,
  fwInnerSegs: 7,

  // 20 秒连续编排与循环
  animDuration: 20.0,
  treeRotSpeed: 0.15,        // rad/s

  // 电影级色调映射与 Bloom（克制阈值保留细微颗粒锐度）
  bloomStrength: 0.60,
  bloomRadius: 0.42,
  bloomThreshold: 0.64,
  exposure: 1.02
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

export function easeInCubic(t) {
  t = clamp01(t);
  return t * t * t;
}

export function smoothPhase(time, start, end) {
  return easeInOutCubic((time - start) / (end - start));
}

export function linearPhase(time, start, end) {
  return clamp01((time - start) / (end - start));
}

/**
 * 在 ShaderMaterial 创建完成后直接绑定共享 uniform 引用，
 * 避免 Three.js 构造函数浅/深克隆 uniforms 导致更新脱节。
 */
export function bindSharedUniforms(material, refs) {
  for (const [k, v] of Object.entries(refs)) {
    material.uniforms[k] = v;
  }
  return material;
}
