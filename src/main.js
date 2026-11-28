import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import {
  CFG,
  rnd,
  clamp01,
  easeInOutCubic,
  easeInOutQuint,
  easeOutCubic,
  smoothPhase,
  linearPhase
} from './config.js';
import { createTextureBank } from './utils/textures.js';
import { createEnvironment } from './scene/Environment.js';
import { createCrystalTree } from './scene/CrystalTree.js';
import { createStageEffects } from './scene/StageEffects.js';
import { createFireworkSystem } from './scene/FireworkSystem.js';
import { createSnowfall } from './scene/Snowfall.js';
import { createHandwritingText } from './scene/HandwritingText.js';

// ============================================================
// 渲染器、后处理与场景初始化
// ============================================================
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
const initialPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(initialPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = CFG.exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();

const BASE_FOV = 43;
const BASE_CAM_Y = 6.35;
const BASE_CAM_Z = 40.0;
const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 460);

function getTargetCamZ() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  return aspect < 1.35 ? BASE_CAM_Z * (1.35 / Math.max(0.75, aspect)) : BASE_CAM_Z;
}

// 初始近景聚焦底部光球（随后跟随螺旋升空，并在 2.65s 爆炸瞬间产生明显的电影级后撤运镜）
camera.position.set(0, 0.2, 16.8);
const currentLookAt = new THREE.Vector3(0, -0.35, 0);
camera.lookAt(currentLookAt);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  CFG.bloomStrength,
  CFG.bloomRadius,
  CFG.bloomThreshold
);
composer.addPass(bloomPass);

const sharedUniforms = {
  uTime: { value: 0 },
  uPixelRatio: { value: initialPR },
  uGroundY: { value: CFG.groundY },
  uAuroraIntensity: { value: 0 }
};

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  sharedUniforms.uPixelRatio.value = pr;
});

// 极轻微的鼠标视差微动（锁定对称机位后生效）
let mouseX = 0;
let mouseY = 0;
document.addEventListener('mousemove', (e) => {
  mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
  mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
});

// ============================================================
// 构建全部 3D 场景子系统
// ============================================================
const textures = createTextureBank();
const env = createEnvironment(scene, sharedUniforms, textures);
const tree = createCrystalTree(scene, sharedUniforms, textures);
const fx = createStageEffects(scene, sharedUniforms, textures);
const fireworks = createFireworkSystem(scene, sharedUniforms, textures);
const snow = createSnowfall(scene, sharedUniforms, textures);
const greeting = createHandwritingText(scene, sharedUniforms, textures);

// ============================================================
// 烟花时序编排：
// - 8.00s / 8.20s：全树点亮抵达树顶后，立刻在树顶绽放盛大庆祝烟花！
// - 9.00s – 19.5s：左右夜空交替与成对绽放多彩菊花烟花
// ============================================================
const apexY = CFG.treeBaseY + CFG.treeHeight + 0.55;
const fireworkSchedule = [
  // [秒数, x, y, z, 配色索引, 缩放]
  [7.86,  0.0,  apexY + 0.85,  0.0,  5, 1.05], // 全树点亮瞬间：树顶皇室香槟金星冠盛大烟花
  [8.08,  0.0,  apexY + 1.25,  0.0,  1, 0.88], // 树顶第二重银白冰蓝星雨绽放（到 8.3s-9.2s 时绚丽舒展全开）
  [9.00, -13.2, 14.5, -5.0, 1, 1.04],         // 左银白冰蓝闪爆
  [9.20,  13.8, 15.2, -6.5, 0, 1.15],         // 右暖鎏金翡翠大菊花
  [9.95,  13.4, 13.8, -5.5, 1, 1.06],         // 右银白新爆
  [10.3, -13.6, 15.0, -6.0, 2, 1.10],         // 左冰青蓝菊花
  [11.0, -12.6, 13.4, -5.0, 0, 1.06],         // 左暖鎏金
  [11.6,  14.2, 16.0, -6.5, 3, 1.15],         // 右薄荷翡翠绿大菊花
  [12.4, -14.0, 15.5, -6.0, 0, 1.12],         // 左暖金大朵
  [13.4,  13.2, 14.6, -5.8, 4, 1.12],         // 右淡紫罗兰
  [14.5, -13.0, 14.2, -5.5, 1, 1.08],         // 左银白
  [15.2,  14.0, 15.6, -6.5, 3, 1.10],         // 右翡翠绿
  [16.2, -13.8, 15.0, -6.0, 2, 1.12],         // 左冰青蓝
  [16.9,  12.8, 13.5, -5.2, 0, 1.05],         // 右暖鎏金
  [17.9, -12.4, 14.4, -5.5, 4, 1.08],         // 左柔雾淡紫
  [18.5,  13.6, 15.4, -6.2, 1, 1.12],         // 右银白冰蓝
  [19.4, -13.4, 14.8, -5.5, 0, 1.10]
];

let startTime = -1;
let prevTimestamp = 0;
let globalTime = 0;
let nextFwIdx = 0;
let loopFwTimer = 0.7;
let loopFwToggle = 0;

function resetTimeline() {
  startTime = -1;
  globalTime = 0;
  nextFwIdx = 0;
  loopFwTimer = 0.7;
  loopFwToggle = 0;

  camera.fov = BASE_FOV;
  camera.updateProjectionMatrix();
  camera.position.set(0, 0.2, 16.8);
  currentLookAt.set(0, -0.35, 0);
  camera.lookAt(currentLookAt);

  tree.treeGroup.rotation.y = 0;
  tree.reflectionGroup.rotation.y = 0;

  tree.treeUniforms.uVortexExpand.value = 0;
  tree.treeUniforms.uVortexCondense.value = 0;
  tree.treeUniforms.uVortexSpin.value = 0;
  tree.treeUniforms.uPillarLift.value = 0;
  tree.treeUniforms.uGatherTree.value = 0;
  tree.treeUniforms.uLightSweep.value = 0;
  tree.treeUniforms.uAlpha.value = 0;

  tree.fairyUniforms.uSweep.value = 0;
  tree.fairyUniforms.uAlpha.value = 0;
  tree.ribbonUniforms.uProgress.value = 0;
  tree.ribbonUniforms.uPreOutline.value = 0;
  tree.ribbonUniforms.uAlpha.value = 0;

  fx.orbFlareUniforms.uAlpha.value = 0;
  fx.orbFlareUniforms.uFlareAlpha.value = 0;
  fx.stage1LineUniforms.uHead.value = 0;
  fx.stage1LineUniforms.uAlpha.value = 0;
  fx.upperRingUniforms.uAlpha.value = 0;
  fx.vortexMistUniforms.uAlpha.value = 0;
  fx.pillarUniforms.uAlpha.value = 0;
  fx.sweepWaveUniforms.uAlpha.value = 0;
  fx.sweepWaveUniforms.uProgress.value = 0;
  fx.starUniforms.uAlpha.value = 0;
  fx.starUniforms.uBurstBoost.value = 0;
  fx.shockRingUniforms.uAlpha.value = 0;
  fx.dustLife.fill(0);
  fx.dustGeo.attributes.aLife.needsUpdate = true;

  env.groundUniforms.uTreeGlow.value = 0;
  env.groundUniforms.uVortexGlow.value = 0;
  sharedUniforms.uAuroraIntensity.value = 0.03;
  snow.snowUniforms.uIntensity.value = 0.12;

  fireworks.resetAll();
  greeting.reset();
}

document.getElementById('replay').addEventListener('click', resetTimeline);

// ============================================================
// 20 秒一镜到底主动画循环
// ============================================================
function animate(timestamp) {
  requestAnimationFrame(animate);

  if (startTime < 0) {
    resetTimeline();
    startTime = timestamp * 0.001;
    prevTimestamp = timestamp;
  }

  const dt = Math.min(0.05, Math.max(0.0001, (timestamp - prevTimestamp) * 0.001));
  prevTimestamp = timestamp;
  globalTime = timestamp * 0.001 - startTime;
  const T = globalTime;

  sharedUniforms.uTime.value = T;

  // ----------------------------------------------------------
  // 阶段 1 (0.0s – 2.65s)：近景光球启动并沿舒展弯曲螺旋轨道攀升
  // ----------------------------------------------------------
  let orbPoint = fx.stage1Curve.getPointAt(1.0);
  let camX = 0;
  let camY = 12.2;
  let camZ = 25.5;
  let lookX = 0;
  let lookY = 13.8;
  let lookZ = 0;

  if (T < 2.65) {
    const ignite = smoothPhase(T, 0.0, 0.34);
    const climbRaw = linearPhase(T, 0.34, 2.62);
    const climbP = easeInOutCubic(climbRaw);

    orbPoint = fx.stage1Curve.getPointAt(clamp01(climbP));
    fx.orbMesh.position.copy(orbPoint);

    fx.orbFlareUniforms.uAlpha.value = ignite;
    fx.orbFlareUniforms.uOrbScale.value = mixNum(1.30, 0.86, climbP);
    fx.orbFlareUniforms.uFlareAlpha.value = smoothPhase(T, 0.02, 0.34) * (1.0 - smoothPhase(T, 1.9, 2.62));

    fx.stage1LineUniforms.uHead.value = climbP;
    fx.stage1LineUniforms.uAlpha.value = smoothPhase(T, 0.24, 0.52);

    if (T > 0.34) {
      fx.emitStage1Dust(orbPoint.x, orbPoint.y, orbPoint.z, 15, 0.26);
    }

    // 相机近景跟踪小球螺旋升空
    camX = orbPoint.x * 0.56;
    camY = Math.max(0.2, orbPoint.y * 0.72 + 0.8);
    camZ = mixNum(16.8, 25.5, climbP) + orbPoint.z * 0.34;
    lookX = orbPoint.x * 0.42;
    lookY = Math.max(-0.35, orbPoint.y * 0.88);
    lookZ = orbPoint.z * 0.40;
  } else {
    const apexFade = 1.0 - smoothPhase(T, 2.65, 3.30);
    fx.orbMesh.position.set(0, CFG.treeBaseY + CFG.treeHeight + 0.25, 0);
    fx.orbFlareUniforms.uAlpha.value = apexFade;
    fx.orbFlareUniforms.uFlareAlpha.value = 0;
    fx.stage1LineUniforms.uHead.value = 1.0;
    fx.stage1LineUniforms.uAlpha.value = 1.0 - smoothPhase(T, 2.65, 3.35);
  }

  // ----------------------------------------------------------
  // 爆炸后撤运镜（2.65s 爆炸瞬间镜头向后退并微幅撑大广角 FOV，随后稳步回推至对称长镜头）
  // ----------------------------------------------------------
  const targetCamZ = getTargetCamZ();
  const parallaxInfluence = smoothPhase(T, 5.8, 7.5);
  const symCamX = mouseX * 0.85 * parallaxInfluence;
  const symCamY = BASE_CAM_Y - mouseY * 0.38 * parallaxInfluence;

  if (T >= 2.65) {
    // 2.65s -> 3.60s 爆炸瞬间强力后撤运镜（四次方缓出急速退到 targetCamZ + 6.5 = ~46.5）
    const recoilT = linearPhase(T, 2.65, 3.60);
    const recoilBack = 1.0 - Math.pow(1.0 - recoilT, 4);
    // 3.60s -> 6.10s 粒子汇聚成形时缓缓前推回落到对称定格机位 (~40.0)
    const settleIn = easeInOutCubic(linearPhase(T, 3.60, 6.10));

    const apexCamZ = 25.5;
    const peakRecoilZ = targetCamZ + 6.5;
    const zAfterBack = mixNum(apexCamZ, peakRecoilZ, recoilBack);
    camZ = mixNum(zAfterBack, targetCamZ, settleIn);

    const dropProgress = smoothPhase(T, 2.65, 4.05);
    camX = mixNum(0, symCamX, easeInOutQuint(linearPhase(T, 2.65, 5.2)));
    camY = mixNum(12.2, symCamY, dropProgress);
    lookX = 0;
    lookY = mixNum(13.8, BASE_CAM_Y, dropProgress);
    lookZ = 0;

    // 轻微爆炸冲击微震 + 广角瞬时呼吸（增强推后冲击张力）
    const pulseEnv = smoothPhase(T, 2.65, 3.00) * (1.0 - easeInOutCubic(linearPhase(T, 3.05, 5.30)));
    const shake = (T < 3.15) ? Math.sin(T * 46.0) * 0.14 * (1.0 - linearPhase(T, 2.65, 3.15)) : 0;
    camX += shake;
    camY += Math.cos(T * 52.0) * 0.10 * (T < 3.15 ? 1.0 - linearPhase(T, 2.65, 3.15) : 0);

    const desiredFov = BASE_FOV + pulseEnv * 5.6;
    if (Math.abs(camera.fov - desiredFov) > 0.01) {
      camera.fov += (desiredFov - camera.fov) * 0.22;
      camera.updateProjectionMatrix();
    }
  } else if (Math.abs(camera.fov - BASE_FOV) > 0.01) {
    camera.fov += (BASE_FOV - camera.fov) * 0.15;
    camera.updateProjectionMatrix();
  }

  const camLerp = T < 2.65 ? 0.16 : (T < 4.5 ? 0.14 : 0.08);
  camera.position.x += (camX - camera.position.x) * camLerp;
  camera.position.y += (camY - camera.position.y) * camLerp;
  camera.position.z += (camZ - camera.position.z) * camLerp;
  currentLookAt.x += (lookX - currentLookAt.x) * camLerp;
  currentLookAt.y += (lookY - currentLookAt.y) * camLerp;
  currentLookAt.z += (lookZ - currentLookAt.z) * camLerp;
  camera.lookAt(currentLookAt);

  // ----------------------------------------------------------
  // 阶段 2 (2.65s – 4.70s)：全屏边缘级粒子爆炸（高空粒子环 + 地面银河星云漩涡）
  // ----------------------------------------------------------
  if (T >= 2.65 && T < 4.55) {
    if (T < 3.60) {
      const ex = easeOutCubic((T - 2.65) / 0.90);
      fx.upperRingUniforms.uScale.value = 1.0 + ex * (CFG.upperRingRadius - 1.0); // 扩展至 22.8，近乎撑满屏幕边缘
      fx.upperRingUniforms.uAlpha.value = smoothPhase(T, 2.65, 2.98) * 0.98;
    } else {
      const ret = smoothPhase(T, 3.60, 4.50);
      fx.upperRingUniforms.uScale.value = CFG.upperRingRadius * (1.0 - ret * 0.56);
      fx.upperRingUniforms.uAlpha.value = (1.0 - ret) * 0.98;
    }
    fx.upperRingPoints.rotation.y += dt * 0.34;
  } else {
    fx.upperRingUniforms.uAlpha.value = 0;
  }

  // ----------------------------------------------------------
  // 阶段 2 -> 3a -> 3b：全屏爆炸 -> 向心聚雾 -> 先汇集成暗冰蓝树体 -> 再自下而上光浪点亮
  // ----------------------------------------------------------
  const vortexExpand = smoothPhase(T, 2.65, 3.55);
  const vortexCondense = smoothPhase(T, 3.60, 4.65);
  const pillarLift = smoothPhase(T, 4.60, 5.35);
  const gatherTree = smoothPhase(T, 4.95, 5.95);  // 到 5.95s 全树粒子已收敛成形（处于未完全点亮前状态）
  const lightSweep = smoothPhase(T, 5.95, 8.00);  // 5.95s -> 8.00s 光浪从树底一路向上点亮至树尖

  tree.treeUniforms.uVortexExpand.value = vortexExpand;
  tree.treeUniforms.uVortexCondense.value = vortexCondense;
  tree.treeUniforms.uPillarLift.value = pillarLift;
  tree.treeUniforms.uGatherTree.value = gatherTree;
  tree.treeUniforms.uLightSweep.value = lightSweep;

  const spinRate = (1.0 - gatherTree) * (3.5 * (1.0 - vortexCondense * 0.58) * smoothPhase(T, 2.65, 2.98) + 0.45 * pillarLift);
  tree.treeUniforms.uVortexSpin.value += dt * spinRate;
  tree.treeUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.15) * 0.96;

  // 银河星云漩涡体积雾团（00:03 扩展至屏幕边缘，00:04 聚雾，00:05 消散融入光柱）
  if (T >= 2.65 && T < 5.50) {
    fx.vortexMistUniforms.uScale.value = mixNum(0.08, 1.0, vortexExpand) * mixNum(1.0, 0.36, vortexCondense);
    fx.vortexMistUniforms.uSpin.value = tree.treeUniforms.uVortexSpin.value * 0.85;
    fx.vortexMistUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.10) * (1.0 - smoothPhase(T, 4.65, 5.45));
  } else {
    fx.vortexMistUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uVortexGlow.value = smoothPhase(T, 2.65, 3.25) * (1.0 - smoothPhase(T, 4.65, 5.65));

  // 阶段 3a：冰蓝幽灵光柱（辅助粒子上升汇入树体）
  if (T >= 4.60 && T < 6.45) {
    fx.pillarUniforms.uLift.value = pillarLift;
    fx.pillarUniforms.uAlpha.value = smoothPhase(T, 4.60, 5.05) * (1.0 - smoothPhase(T, 5.55, 6.40));
  } else {
    fx.pillarUniforms.uAlpha.value = 0;
  }

  // 阶段 3b：树体成形后的“自下而上点亮”上升星芒扫掠光环（5.95s – 8.00s）
  if (T >= 5.95 && T < 8.15) {
    fx.sweepWaveUniforms.uProgress.value = lightSweep;
    fx.sweepWaveUniforms.uAlpha.value = smoothPhase(T, 5.95, 6.20) * (1.0 - smoothPhase(T, 7.80, 8.15));
    // 沿点亮波前位置洒出细密星尘火星
    if (T < 7.98) {
      const waveR = CFG.treeBaseRadius * (1.0 - Math.pow(lightSweep, 0.94) * 0.92) + 0.15;
      const waveY = CFG.treeBaseY + lightSweep * CFG.treeHeight;
      const ang = T * 14.0;
      fx.emitStage1Dust(waveR * Math.cos(ang), waveY, waveR * Math.sin(ang), 5, 0.35);
      fx.emitStage1Dust(-waveR * Math.cos(ang), waveY, -waveR * Math.sin(ang), 5, 0.35);
    }
  } else {
    fx.sweepWaveUniforms.uAlpha.value = 0;
  }
  fx.updateStage1Dust(dt);

  // 彩灯与自然波浪丝带同步从下往上点亮
  tree.fairyUniforms.uSweep.value = lightSweep;
  tree.fairyUniforms.uAlpha.value = smoothPhase(T, 5.95, 6.40);

  tree.ribbonUniforms.uPreOutline.value = smoothPhase(T, 5.25, 5.95);
  tree.ribbonUniforms.uProgress.value = lightSweep;
  tree.ribbonUniforms.uAlpha.value = smoothPhase(T, 5.25, 5.95) * 0.92;

  if (T >= 7.35) {
    const rotRamp = smoothPhase(T, 7.35, 8.35);
    tree.treeGroup.rotation.y += dt * CFG.treeRotSpeed * rotRamp;
    tree.reflectionGroup.rotation.y = tree.treeGroup.rotation.y;
  }

  // ----------------------------------------------------------
  // 阶段 4 (7.95s – 9.20s)：全部点亮抵达树尖，触发树顶圣诞星爆发 + 顶冠烟花盛开
  // ----------------------------------------------------------
  if (T >= 7.86) {
    fx.starUniforms.uAlpha.value = smoothPhase(T, 7.86, 8.15);
    fx.starUniforms.uBurstBoost.value = smoothPhase(T, 7.86, 8.02) * (1.0 - smoothPhase(T, 8.06, 8.55));
  } else {
    fx.starUniforms.uAlpha.value = 0;
    fx.starUniforms.uBurstBoost.value = 0;
  }

  if (T >= 7.88 && T < 8.85) {
    const sp = easeOutCubic((T - 7.88) / 0.92);
    fx.shockRingUniforms.uInnerFade.value = sp;
    fx.shockRingUniforms.uAlpha.value = smoothPhase(T, 7.88, 8.00) * (1.0 - smoothPhase(T, 8.18, 8.85)) * 0.48;
  } else {
    fx.shockRingUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uTreeGlow.value = smoothPhase(T, 5.90, 7.95);

  // ----------------------------------------------------------
  // 阶段 5–6 (9.0s – 20.0s+)：极光、雪花、手写祝福、左右菊花烟花持续循环
  // ----------------------------------------------------------
  let auroraInt = 0.04;
  if (T < 3.8) {
    auroraInt = 0.03 + 0.09 * smoothPhase(T, 1.5, 3.8);
  } else if (T < 9.0) {
    auroraInt = 0.12 + 0.78 * smoothPhase(T, 3.8, 9.0);
  } else {
    auroraInt = 0.90 + 0.12 * Math.sin(T * 0.45);
  }
  sharedUniforms.uAuroraIntensity.value = auroraInt;

  let snowInt = 0.12;
  if (T < 6.0) {
    snowInt = 0.10 + 0.08 * smoothPhase(T, 0.0, 6.0);
  } else if (T < 10.0) {
    snowInt = 0.18 + 0.82 * smoothPhase(T, 6.0, 10.0);
  } else {
    snowInt = 1.0;
  }
  snow.snowUniforms.uIntensity.value = snowInt;

  if (T >= 8.95) {
    const writeP = linearPhase(T, 8.95, 12.45);
    const easedW = easeInOutCubic(writeP);
    greeting.renderProgress(easedW);

    const fadeIn = smoothPhase(T, 8.95, 9.40);
    const breath = T > 12.45 ? (0.90 + 0.10 * Math.sin((T - 12.45) * 1.6)) : 1.0;
    greeting.setOpacity(fadeIn * breath);

    if (writeP > 0.01 && writeP < 0.99) {
      greeting.emitPenSparkles(easedW, 10);
    }
  } else {
    greeting.setOpacity(0);
  }
  greeting.updateDust(dt);

  while (nextFwIdx < fireworkSchedule.length && T >= fireworkSchedule[nextFwIdx][0]) {
    const fw = fireworkSchedule[nextFwIdx];
    fireworks.launch(T, fw[1], fw[2], fw[3], fw[4], fw[5]);
    nextFwIdx++;
  }

  if (T >= CFG.animDuration) {
    loopFwTimer -= dt;
    if (loopFwTimer <= 0) {
      loopFwTimer = rnd(0.85, 1.55);
      const side = loopFwToggle % 2 === 0 ? -1 : 1;
      const paired = Math.random() > 0.56;
      const palA = Math.floor(Math.random() * fireworks.paletteCount);
      fireworks.launch(T, side * rnd(11.4, 15.2), rnd(12.2, 16.6), rnd(-7.2, -4.5), palA, rnd(0.96, 1.15));
      if (paired) {
        const palB = (palA + 1 + Math.floor(Math.random() * 3)) % fireworks.paletteCount;
        fireworks.launch(T, -side * rnd(11.4, 15.0), rnd(12.4, 16.4), rnd(-7.2, -4.5), palB, rnd(0.92, 1.12));
      }
      loopFwToggle++;
    }
  }
  fireworks.update(T);

  composer.render();
}

function mixNum(a, b, t) {
  return a + (b - a) * t;
}

requestAnimationFrame(animate);
