// ============================================================
// 全局美学配置、确定性伪随机生成器与数学缓动工具
// ============================================================

export const CFG = {
  seed: 20251225,

  // 圣诞树几何参数（60,000 超细腻冰晶微粒 + 舒展垂坠轮廓）
  treeBaseY: -1.55,
  treeHeight: 18.2,
  treeBaseRadius: 6.7,
  treeLayers: 9,             // 9 层错落垂坠松枝
  treeParticles: 60000,      // 60k 超细腻冰晶微粒
  treeCoreWisps: 6500,       // 内部柔光体积微粒
  fairyLights: 1450,         // 细腻暖香槟金与冰蓝彩灯
  spiralTurns: 3.85,         // 舒展自然的螺旋波浪丝带圈数

  // 阶段 1–4 特效规模（全屏范围粒子爆发）
  stage1Turns: 2.35,         // 00:00–00:02 舒展优雅的螺旋升空轨迹
  explosionRadius: 29.5,     // 00:03 阶段粒子爆炸极限半径（几乎触达视口左右边缘）
  upperRingRadius: 28.8,     // 00:03 高空白色粒子星环扩展半径
  upperRingParticles: 9000,  // 00:03 高密度细腻高空全屏粒子星环
  vortexMistPuffs: 2200,     // 00:03–00:04 银河星云乳白雾团
  pillarParticles: 6200,     // 00:05 冰蓝幽灵光柱升腾汇聚微粒

  // 环境参数
  groundY: -1.65,
  starCount: 3000,
  snowCount: 4600,

  // 3D 菊花烟花参数
  fwPoolSize: 18,
  fwOuterRays: 260,
  fwOuterSegs: 14,
  fwInnerRays: 64,
  fwInnerSegs: 8,

  // 20 秒连续编排与循环
  animDuration: 20.0,
  treeRotSpeed: 0.14,        // rad/s

  // 电影级色调映射与 Bloom（克制阈值保留细微颗粒锐度）
  bloomStrength: 0.56,
  bloomRadius: 0.40,
  bloomThreshold: 0.66,
  exposure: 1.04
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
