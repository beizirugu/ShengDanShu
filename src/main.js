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

const BASE_CAM_Y = 6.2;
const BASE_CAM_Z = 42.5;
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 450);

function getTargetCamZ() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  return aspect < 1.35 ? BASE_CAM_Z * (1.35 / Math.max(0.75, aspect)) : BASE_CAM_Z;
}
// 初始视角贴近底部光球，随后跟随小球螺旋升空并回拉锁定对称机位
camera.position.set(0, 0.8, 22.5);
const currentLookAt = new THREE.Vector3(0, -0.5, 0);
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

// 极轻微的鼠标视差微动（保持整体对称构图）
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
// 精准对齐视频 00:09–00:19 烟花节奏编排
// ============================================================
const fireworkSchedule = [
  // [秒数, x, y, z, 配色索引, 缩放]
  [8.95, -13.2, 14.5, -5.0, 1, 1.02], // 00:09 左亮白银闪爆
  [9.10,  13.8, 15.2, -6.5, 0, 1.15], // 00:09 右大朵鎏金翡翠
  [9.85,  13.4, 13.8, -5.5, 1, 1.06], // 00:10 右银白新爆
  [10.2, -13.6, 15.0, -6.0, 2, 1.10], // 00:10 左冰蓝菊花
  [11.0, -12.6, 13.4, -5.0, 0, 1.06], // 00:11 左暖鎏金
  [11.6,  14.2, 16.0, -6.5, 3, 1.15], // 00:12 右薄荷翡翠绿大菊花
  [12.4, -14.0, 15.5, -6.0, 0, 1.12], // 00:13–00:14 左暖金大朵
  [13.4,  13.2, 14.6, -5.8, 4, 1.12], // 00:15 右淡紫罗兰
  [14.5, -13.0, 14.2, -5.5, 1, 1.08], // 00:16 左银白
  [15.2,  14.0, 15.6, -6.5, 3, 1.10], // 00:16 右翡翠绿
  [16.2, -13.8, 15.0, -6.0, 2, 1.12], // 00:17 左冰青蓝
  [16.9,  12.8, 13.5, -5.2, 0, 1.05], // 00:18 右暖鎏金
  [17.9, -12.4, 14.4, -5.5, 4, 1.08], // 00:19 左柔雾淡紫
  [18.5,  13.6, 15.4, -6.2, 1, 1.12], // 00:19 右银白冰蓝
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

  camera.position.set(0, 0.8, 22.5);
  currentLookAt.set(0, -0.5, 0);
  camera.lookAt(currentLookAt);

  tree.treeGroup.rotation.y = 0;
  tree.reflectionGroup.rotation.y = 0;

  tree.treeUniforms.uVortexExpand.value = 0;
  tree.treeUniforms.uVortexCondense.value = 0;
  tree.treeUniforms.uVortexSpin.value = 0;
  tree.treeUniforms.uPillarLift.value = 0;
  tree.treeUniforms.uCrystalSweep.value = 0;
  tree.treeUniforms.uAlpha.value = 0;

  tree.fairyUniforms.uSweep.value = 0;
  tree.fairyUniforms.uAlpha.value = 0;
  tree.ribbonUniforms.uProgress.value = 0;
  tree.ribbonUniforms.uAlpha.value = 0;

  fx.orbFlareUniforms.uAlpha.value = 0;
  fx.orbFlareUniforms.uFlareAlpha.value = 0;
  fx.stage1LineUniforms.uHead.value = 0;
  fx.stage1LineUniforms.uAlpha.value = 0;
  fx.upperRingUniforms.uAlpha.value = 0;
  fx.vortexMistUniforms.uAlpha.value = 0;
  fx.pillarUniforms.uAlpha.value = 0;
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
// 20 秒连续一镜到底主动画循环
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
  // 阶段 1 (0.0s – 2.7s)：极夜启幕与螺旋星轨升空 (00:00–00:02)
  // ----------------------------------------------------------
  let orbPoint = fx.stage1Curve.getPointAt(1.0);
  let followCamX = 0;
  let followCamY = 12.6;
  let followCamZ = 34.5;
  let followLookX = 0;
  let followLookY = 14.2;
  let followLookZ = 0;

  if (T < 2.7) {
    const ignite = smoothPhase(T, 0.0, 0.35);
    const climbRaw = linearPhase(T, 0.35, 2.65);
    const climbP = easeInOutCubic(climbRaw);

    orbPoint = fx.stage1Curve.getPointAt(clamp01(climbP));
    fx.orbMesh.position.copy(orbPoint);

    fx.orbFlareUniforms.uAlpha.value = ignite;
    fx.orbFlareUniforms.uOrbScale.value = mixNum(1.25, 0.85, climbP);
    fx.orbFlareUniforms.uFlareAlpha.value = smoothPhase(T, 0.02, 0.35) * (1.0 - smoothPhase(T, 1.9, 2.65));

    fx.stage1LineUniforms.uHead.value = climbP;
    fx.stage1LineUniforms.uAlpha.value = smoothPhase(T, 0.25, 0.55);

    if (T > 0.35) {
      fx.emitStage1Dust(orbPoint.x, orbPoint.y, orbPoint.z, 13);
    }

    // 视角随小球螺旋爬升跟随移动
    followCamX = orbPoint.x * 0.62;
    followCamY = Math.max(0.8, orbPoint.y * 0.72 + 1.15);
    followCamZ = mixNum(22.5, 34.5, climbP) + orbPoint.z * 0.32;
    followLookX = orbPoint.x * 0.40;
    followLookY = Math.max(-0.5, orbPoint.y * 0.88);
    followLookZ = orbPoint.z * 0.40;
  } else {
    const apexFade = 1.0 - smoothPhase(T, 2.7, 3.35);
    fx.orbMesh.position.set(0, CFG.treeBaseY + CFG.treeHeight + 0.25, 0);
    fx.orbFlareUniforms.uAlpha.value = apexFade;
    fx.orbFlareUniforms.uFlareAlpha.value = 0;
    fx.stage1LineUniforms.uHead.value = 1.0;
    fx.stage1LineUniforms.uAlpha.value = 1.0 - smoothPhase(T, 2.7, 3.4);
  }
  fx.updateStage1Dust(dt);

  // 相机平滑过渡并锁定到正平视对称机位（2.65s -> 5.1s 回拉固定）
  const lockWeight = easeInOutQuint(linearPhase(T, 2.65, 5.10));
  const fixedCamZ = getTargetCamZ();
  const fixedCamX = mouseX * 0.85;
  const fixedCamY = BASE_CAM_Y - mouseY * 0.38;

  const desiredCamX = mixNum(followCamX, fixedCamX, lockWeight);
  const desiredCamY = mixNum(followCamY, fixedCamY, lockWeight);
  const desiredCamZ = mixNum(followCamZ, fixedCamZ, lockWeight);
  const desiredLookX = mixNum(followLookX, 0, lockWeight);
  const desiredLookY = mixNum(followLookY, BASE_CAM_Y, lockWeight);
  const desiredLookZ = mixNum(followLookZ, 0, lockWeight);

  const camLerp = T < 2.7 ? 0.14 : 0.065;
  camera.position.x += (desiredCamX - camera.position.x) * camLerp;
  camera.position.y += (desiredCamY - camera.position.y) * camLerp;
  camera.position.z += (desiredCamZ - camera.position.z) * camLerp;
  currentLookAt.x += (desiredLookX - currentLookAt.x) * camLerp;
  currentLookAt.y += (desiredLookY - currentLookAt.y) * camLerp;
  currentLookAt.z += (desiredLookZ - currentLookAt.z) * camLerp;
  camera.lookAt(currentLookAt);

  // ----------------------------------------------------------
  // 阶段 2 (2.7s – 4.8s)：顶点星爆、巨型星环与银河漩涡 (00:03–00:04)
  // ----------------------------------------------------------
  if (T >= 2.65 && T < 4.55) {
    if (T < 3.65) {
      const ex = easeOutCubic((T - 2.65) / 0.95);
      fx.upperRingUniforms.uScale.value = 0.8 + ex * 12.7; // 扩至 13.5 宽幅星环
      fx.upperRingUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.0) * 0.96;
    } else {
      const ret = smoothPhase(T, 3.65, 4.5);
      fx.upperRingUniforms.uScale.value = 13.5 * (1.0 - ret * 0.45);
      fx.upperRingUniforms.uAlpha.value = (1.0 - ret) * 0.96;
    }
    fx.upperRingPoints.rotation.y += dt * 0.32;
  } else {
    fx.upperRingUniforms.uAlpha.value = 0;
  }

  // 底部银河雾团与树体粒子状态同步
  const vortexExpand = smoothPhase(T, 2.65, 3.55);
  const vortexCondense = smoothPhase(T, 3.65, 4.75);
  const pillarLift = smoothPhase(T, 4.75, 5.75);
  const crystalSweep = smoothPhase(T, 5.75, 7.25);

  tree.treeUniforms.uVortexExpand.value = vortexExpand;
  tree.treeUniforms.uVortexCondense.value = vortexCondense;
  tree.treeUniforms.uPillarLift.value = pillarLift;
  tree.treeUniforms.uCrystalSweep.value = crystalSweep;

  const spinRate = (1.0 - crystalSweep) * (3.4 * (1.0 - vortexCondense * 0.6) * smoothPhase(T, 2.65, 3.0) + 0.35 * pillarLift);
  tree.treeUniforms.uVortexSpin.value += dt * spinRate;
  tree.treeUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.2) * 0.96;

  // 阶段 2 乳白体积星云雾团（00:03 最庞大，00:04 聚拢白雾，00:05 升腾消融）
  if (T >= 2.65 && T < 5.65) {
    fx.vortexMistUniforms.uScale.value = mixNum(0.1, 1.0, vortexExpand) * mixNum(1.0, 0.58, vortexCondense);
    fx.vortexMistUniforms.uSpin.value = tree.treeUniforms.uVortexSpin.value * 0.85;
    fx.vortexMistUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.15) * (1.0 - smoothPhase(T, 4.75, 5.6));
  } else {
    fx.vortexMistUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uVortexGlow.value = smoothPhase(T, 2.65, 3.3) * (1.0 - smoothPhase(T, 4.75, 5.8));

  // ----------------------------------------------------------
  // 阶段 3 (4.75s – 7.25s)：冰蓝雾柱升腾与自下而上凝固 (00:05–00:06)
  // ----------------------------------------------------------
  if (T >= 4.7 && T < 7.2) {
    fx.pillarUniforms.uLift.value = smoothPhase(T, 4.75, 5.75);
    fx.pillarUniforms.uAlpha.value = smoothPhase(T, 4.75, 5.2) * (1.0 - smoothPhase(T, 6.0, 7.15));
  } else {
    fx.pillarUniforms.uAlpha.value = 0;
  }

  // ----------------------------------------------------------
  // 阶段 4 (7.25s – 9.0s)：满树华彩、自转、星爆与倾斜光环 (00:07–00:08)
  // ----------------------------------------------------------
  tree.fairyUniforms.uSweep.value = smoothPhase(T, 5.75, 7.45);
  tree.fairyUniforms.uAlpha.value = smoothPhase(T, 5.75, 6.35);

  tree.ribbonUniforms.uProgress.value = smoothPhase(T, 5.85, 7.95);
  tree.ribbonUniforms.uAlpha.value = smoothPhase(T, 5.85, 6.45) * 0.92;

  if (T >= 7.2) {
    const rotRamp = smoothPhase(T, 7.2, 8.2);
    tree.treeGroup.rotation.y += dt * CFG.treeRotSpeed * rotRamp;
    tree.reflectionGroup.rotation.y = tree.treeGroup.rotation.y;
  }

  if (T >= 7.9) {
    fx.starUniforms.uAlpha.value = smoothPhase(T, 7.9, 8.22);
    fx.starUniforms.uBurstBoost.value = smoothPhase(T, 7.9, 8.12) * (1.0 - smoothPhase(T, 8.2, 8.95));
  } else {
    fx.starUniforms.uAlpha.value = 0;
    fx.starUniforms.uBurstBoost.value = 0;
  }

  // 视频 00:08 树顶倾斜实体发光光环冲击波
  if (T >= 7.9 && T < 9.05) {
    const sp = easeOutCubic((T - 7.9) / 1.08);
    fx.shockRingUniforms.uInnerFade.value = sp;
    fx.shockRingUniforms.uAlpha.value = smoothPhase(T, 7.9, 8.06) * (1.0 - smoothPhase(T, 8.35, 9.05)) * 1.15;
  } else {
    fx.shockRingUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uTreeGlow.value = smoothPhase(T, 5.6, 7.6);

  // ----------------------------------------------------------
  // 阶段 5–6 (9.0s – 20.0s+)：极光、雪花、手写祝福、3D 菊花烟花盛典
  // ----------------------------------------------------------
  let auroraInt = 0.04;
  if (T < 3.8) {
    auroraInt = 0.03 + 0.09 * smoothPhase(T, 1.5, 3.8);
  } else if (T < 9.0) {
    auroraInt = 0.12 + 0.76 * smoothPhase(T, 3.8, 9.0);
  } else {
    auroraInt = 0.88 + 0.12 * Math.sin(T * 0.45);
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

  if (T >= 8.9) {
    const writeP = linearPhase(T, 8.9, 12.4);
    const easedW = easeInOutCubic(writeP);
    greeting.renderProgress(easedW);

    const fadeIn = smoothPhase(T, 8.9, 9.35);
    const breath = T > 12.4 ? (0.90 + 0.10 * Math.sin((T - 12.4) * 1.6)) : 1.0;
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
      const paired = Math.random() > 0.58;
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
