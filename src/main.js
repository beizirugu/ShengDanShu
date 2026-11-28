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
// 从容 36 秒节奏的烟花编排（全树约 20.4s 点亮后树顶放烟花，21.6s 起全域持续盛放）
// [触发秒数, burstX, burstY, burstZ, 配色索引, 缩放, opts]
// ============================================================
const apexY = CFG.treeBaseY + CFG.treeHeight + 0.55;
const fireworkSchedule = [
  // 全树点亮抵达树尖 -> 火箭直冲树冠正上方绚丽绽放
  [20.20,   0.0,  apexY + 2.40,  0.0,  6, 1.04, { climbDur: 0.30, launchX: 0, launchY: apexY - 0.1, launchZ: 0, shellType: 1 }],
  [20.68,  -1.6,  apexY + 2.90, -2.5,  2, 0.88, { climbDur: 0.28, launchX: 0, launchY: apexY + 0.2, launchZ: 0, shellType: 3 }],

  // 全域天空多点火箭升空与丰富弹型交错
  [21.60, -18.5, 17.8, -24.0, 2, 1.15, { climbDur: 0.78, launchX: -22.0, shellType: 0 }],
  [22.25,  15.6, 20.5, -18.0, 0, 1.18, { climbDur: 0.74, launchX:  17.5, shellType: 1 }],
  [23.20,  -8.4, 22.0, -32.0, 1, 1.25, { climbDur: 0.82, launchX:  -6.5, shellType: 2 }],
  [24.30,  22.5, 14.2, -14.0, 4, 1.04, { climbDur: 0.68, launchX:  24.0, shellType: 3 }],
  [25.35, -24.5, 13.6, -16.0, 0, 1.08, { climbDur: 0.68, launchX: -26.0, shellType: 1 }],
  [26.50,   9.6, 22.2, -34.0, 5, 1.26, { climbDur: 0.80, launchX:  11.0, shellType: 0 }],
  [27.70, -14.0, 18.8, -22.0, 3, 1.14, { climbDur: 0.72, launchX: -12.5, shellType: 2 }],
  [28.90,  18.8, 16.8, -26.0, 2, 1.16, { climbDur: 0.70, launchX:  20.5, shellType: 3 }],
  [30.10,  -5.5, 22.8, -38.0, 0, 1.32, { climbDur: 0.85, launchX:  -4.0, shellType: 1 }],
  [31.40,  13.2, 19.2, -18.0, 1, 1.12, { climbDur: 0.68, launchX:  15.0, shellType: 0 }],
  [32.60, -21.0, 16.2, -28.0, 4, 1.18, { climbDur: 0.74, launchX: -19.5, shellType: 1 }],
  [33.80,   6.8, 22.5, -36.0, 2, 1.28, { climbDur: 0.82, launchX:   8.2, shellType: 2 }],
  [35.00, -12.5, 15.2, -16.0, 5, 1.08, { climbDur: 0.66, launchX: -14.0, shellType: 3 }]
];

let startTime = -1;
let prevTimestamp = 0;
let globalTime = 0;
let nextFwIdx = 0;
let loopFwTimer = 0.75;

function resetTimeline() {
  startTime = -1;
  globalTime = 0;
  nextFwIdx = 0;
  loopFwTimer = 0.75;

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
  tree.ornamentMat.uniforms.uSweep.value = 0;
  tree.ornamentMat.uniforms.uAlpha.value = 0;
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
  sharedUniforms.uAuroraIntensity.value = 0.04;
  snow.snowUniforms.uIntensity.value = 0.16;

  fireworks.resetAll();
  greeting.reset();
}

document.getElementById('replay').addEventListener('click', resetTimeline);

// ============================================================
// 从容细腻一镜到底主动画循环 (~36 秒诞生历程 + 无限盛典循环)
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
  // 阶段 1 (0.0s – 4.65s)：近景能量光球唤醒，缓慢螺旋上升并洒下星尘
  // ----------------------------------------------------------
  let orbPoint = fx.stage1Curve.getPointAt(1.0);
  let camX = 0;
  let camY = 12.2;
  let camZ = 25.5;
  let lookX = 0;
  let lookY = 13.8;
  let lookZ = 0;

  if (T < 4.65) {
    const ignite = smoothPhase(T, 0.0, 0.65);
    const climbRaw = linearPhase(T, 0.65, 4.60);
    const climbP = easeInOutCubic(climbRaw);

    orbPoint = fx.stage1Curve.getPointAt(clamp01(climbP));
    fx.orbMesh.position.copy(orbPoint);

    fx.orbFlareUniforms.uAlpha.value = ignite;
    fx.orbFlareUniforms.uOrbScale.value = mixNum(1.30, 0.86, climbP);
    fx.orbFlareUniforms.uFlareAlpha.value = smoothPhase(T, 0.04, 0.65) * (1.0 - smoothPhase(T, 3.4, 4.60));

    fx.stage1LineUniforms.uHead.value = climbP;
    fx.stage1LineUniforms.uAlpha.value = smoothPhase(T, 0.45, 0.90);

    if (T > 0.65) {
      fx.emitStage1Dust(orbPoint.x, orbPoint.y, orbPoint.z, 12, 0.25);
    }

    camX = orbPoint.x * 0.56;
    camY = Math.max(0.2, orbPoint.y * 0.72 + 0.8);
    camZ = mixNum(16.8, 25.5, climbP) + orbPoint.z * 0.34;
    lookX = orbPoint.x * 0.42;
    lookY = Math.max(-0.35, orbPoint.y * 0.88);
    lookZ = orbPoint.z * 0.40;
  } else {
    const apexFade = 1.0 - smoothPhase(T, 4.65, 5.80);
    fx.orbMesh.position.set(0, CFG.treeBaseY + CFG.treeHeight + 0.25, 0);
    fx.orbFlareUniforms.uAlpha.value = apexFade;
    fx.orbFlareUniforms.uFlareAlpha.value = 0;
    fx.stage1LineUniforms.uHead.value = 1.0;
    fx.stage1LineUniforms.uAlpha.value = 1.0 - smoothPhase(T, 4.65, 6.00);
  }

  // ----------------------------------------------------------
  // 全片舒缓从容运镜：
  // 1) 4.65s – 9.20s：爆炸后强力后撤运镜（从 25.5 从容后退至 ~47.0，完整看清全屏星云与约 5% 乱跑粒子）
  // 2) 9.20s – 21.0s：粒子聚树及长达 6 秒自下而上点亮期间，镜头环绕弧线推进细赏枝叶细节
  // 3) 21.0s+：柔和宏大空气感呼吸微移，无缝永续循环
  // ----------------------------------------------------------
  const targetCamZ = getTargetCamZ();
  let desiredFov = BASE_FOV;

  if (T >= 4.65 && T < 9.20) {
    // 爆炸后从容后撤运镜
    const recoilT = linearPhase(T, 4.65, 6.35);
    const recoilBack = 1.0 - Math.pow(1.0 - recoilT, 3.6);
    const apexCamZ = 25.5;
    const peakRecoilZ = targetCamZ + 7.0;
    camZ = mixNum(apexCamZ, peakRecoilZ, recoilBack);

    const dropProgress = smoothPhase(T, 4.65, 7.20);
    camX = Math.sin(smoothPhase(T, 6.5, 9.2) * Math.PI * 0.5) * -2.2;
    camY = mixNum(12.2, 7.8, dropProgress);
    lookX = 0;
    lookY = mixNum(13.8, 6.2, dropProgress);
    lookZ = 0;

    if (T < 5.35) {
      const sh = 1.0 - linearPhase(T, 4.65, 5.35);
      camX += Math.sin(T * 42.0) * 0.14 * sh;
      camY += Math.cos(T * 48.0) * 0.10 * sh;
    }
    const pulseEnv = smoothPhase(T, 4.65, 5.25) * (1.0 - linearPhase(T, 5.60, 9.20) * 0.45);
    desiredFov = BASE_FOV + pulseEnv * 5.6;
  } else if (T >= 9.20 && T < 21.2) {
    // 汇集成树 (9.2s -> 14.3s) & 自下而上点亮 (14.3s -> 20.5s)：充裕优雅的电影级弧线推进
    if (T < 14.30) {
      const pGather = smoothPhase(T, 9.20, 14.30);
      camX = mixNum(-2.2, -6.4, Math.sin(pGather * Math.PI * 0.72));
      camY = mixNum(7.8, 4.2, pGather);
      camZ = mixNum(targetCamZ + 7.0, targetCamZ - 5.4, pGather);
      lookX = 0;
      lookY = mixNum(6.2, 7.8, pGather);
      lookZ = 0;
      desiredFov = mixNum(BASE_FOV + 3.0, BASE_FOV - 2.0, pGather);
    } else {
      const pLight = smoothPhase(T, 14.30, 21.20);
      const startX = -6.4 * Math.sin(Math.PI * 0.72);
      const arcSweep = mixNum(startX, 0.0, easeInOutQuint(pLight)) + Math.sin(pLight * Math.PI) * 5.8;
      camX = arcSweep;
      camZ = mixNum(targetCamZ - 5.4, targetCamZ, easeInOutCubic(pLight));
      camY = mixNum(4.2, BASE_CAM_Y, easeInOutCubic(pLight)) + Math.sin(pLight * Math.PI) * 1.4;
      lookX = 0;
      lookY = mixNum(7.8, BASE_CAM_Y, pLight);
      lookZ = 0;
      desiredFov = mixNum(BASE_FOV - 2.0, BASE_FOV, pLight);
    }
  } else if (T >= 21.20) {
    const settleP = smoothPhase(T, 21.20, 24.0);
    const driftT = T - 21.20;
    const breathX = Math.sin(driftT * 0.22) * 1.65 * settleP;
    const breathY = Math.cos(driftT * 0.18) * 0.35 * settleP;
    const breathZ = Math.sin(driftT * 0.16) * 1.25 * settleP;

    camX = breathX + mouseX * 0.90;
    camY = BASE_CAM_Y + breathY - mouseY * 0.38;
    camZ = targetCamZ + breathZ;
    lookX = breathX * 0.14;
    lookY = BASE_CAM_Y;
    lookZ = 0;
  }

  if (Math.abs(camera.fov - desiredFov) > 0.01) {
    camera.fov += (desiredFov - camera.fov) * 0.12;
    camera.updateProjectionMatrix();
  }

  const camLerp = T < 4.65 ? 0.14 : (T < 9.20 ? 0.10 : 0.065);
  camera.position.x += (camX - camera.position.x) * camLerp;
  camera.position.y += (camY - camera.position.y) * camLerp;
  camera.position.z += (camZ - camera.position.z) * camLerp;
  currentLookAt.x += (lookX - currentLookAt.x) * camLerp;
  currentLookAt.y += (lookY - currentLookAt.y) * camLerp;
  currentLookAt.z += (lookZ - currentLookAt.z) * camLerp;
  camera.lookAt(currentLookAt);

  // ----------------------------------------------------------
  // 阶段 2 (4.65s – 9.6s)：慢节奏细赏全屏爆炸、星环漫展与银河漩涡
  // ----------------------------------------------------------
  if (T >= 4.65 && T < 9.20) {
    if (T < 7.20) {
      const ex = easeOutCubic((T - 4.65) / 1.95);
      fx.upperRingUniforms.uScale.value = 1.0 + ex * (CFG.upperRingRadius - 1.0);
      fx.upperRingUniforms.uAlpha.value = smoothPhase(T, 4.65, 5.45) * 0.98;
    } else {
      const ret = smoothPhase(T, 7.20, 9.15);
      fx.upperRingUniforms.uScale.value = CFG.upperRingRadius * (1.0 - ret * 0.58);
      fx.upperRingUniforms.uAlpha.value = (1.0 - ret) * 0.98;
    }
    fx.upperRingPoints.rotation.y += dt * 0.24;
  } else {
    fx.upperRingUniforms.uAlpha.value = 0;
  }

  // ----------------------------------------------------------
  // 阶段 2 -> 3a -> 3b：爆发(4.65–7.2s) -> 聚雾(7.2–10.0s) -> 升腾汇树(9.8–14.3s) -> 自下而上点亮(14.3–20.4s)
  // ----------------------------------------------------------
  const vortexExpand   = smoothPhase(T, 4.65, 6.75);
  const vortexCondense = smoothPhase(T, 7.20, 9.95);
  const pillarLift     = smoothPhase(T, 9.70, 12.10);
  const gatherTree     = smoothPhase(T, 10.60, 14.30); // 到 14.3s 完整汇集成树，留足视野细看
  const lightSweep     = smoothPhase(T, 14.30, 20.40); // 整整 6.1 秒缓慢自下而上逐层点亮全树！

  tree.treeUniforms.uVortexExpand.value = vortexExpand;
  tree.treeUniforms.uVortexCondense.value = vortexCondense;
  tree.treeUniforms.uPillarLift.value = pillarLift;
  tree.treeUniforms.uGatherTree.value = gatherTree;
  tree.treeUniforms.uLightSweep.value = lightSweep;

  const spinRate = (1.0 - gatherTree) * (2.6 * (1.0 - vortexCondense * 0.56) * smoothPhase(T, 4.65, 5.45) + 0.38 * pillarLift);
  tree.treeUniforms.uVortexSpin.value += dt * spinRate;
  tree.treeUniforms.uAlpha.value = smoothPhase(T, 4.65, 5.75) * 0.98;

  if (T >= 4.65 && T < 11.80) {
    fx.vortexMistUniforms.uScale.value = mixNum(0.08, 1.0, vortexExpand) * mixNum(1.0, 0.36, vortexCondense);
    fx.vortexMistUniforms.uSpin.value = tree.treeUniforms.uVortexSpin.value * 0.82;
    fx.vortexMistUniforms.uAlpha.value = smoothPhase(T, 4.65, 5.50) * (1.0 - smoothPhase(T, 9.60, 11.70));
  } else {
    fx.vortexMistUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uVortexGlow.value = smoothPhase(T, 4.65, 5.80) * (1.0 - smoothPhase(T, 9.60, 12.0));

  if (T >= 9.60 && T < 14.80) {
    fx.pillarUniforms.uLift.value = pillarLift;
    fx.pillarUniforms.uAlpha.value = smoothPhase(T, 9.60, 10.60) * (1.0 - smoothPhase(T, 12.60, 14.70));
  } else {
    fx.pillarUniforms.uAlpha.value = 0;
  }

  if (T >= 14.30 && T < 20.65) {
    fx.sweepWaveUniforms.uProgress.value = lightSweep;
    fx.sweepWaveUniforms.uAlpha.value = smoothPhase(T, 14.30, 14.95) * (1.0 - smoothPhase(T, 19.90, 20.65));
    if (T < 20.30) {
      const waveR = CFG.treeBaseRadius * (1.0 - Math.pow(lightSweep, 0.94) * 0.92) + 0.15;
      const waveY = CFG.treeBaseY + lightSweep * CFG.treeHeight;
      const ang = T * 9.5;
      fx.emitStage1Dust(waveR * Math.cos(ang), waveY, waveR * Math.sin(ang), 4, 0.32);
      fx.emitStage1Dust(-waveR * Math.cos(ang), waveY, -waveR * Math.sin(ang), 4, 0.32);
    }
  } else {
    fx.sweepWaveUniforms.uAlpha.value = 0;
  }
  fx.updateStage1Dust(dt);

  // 彩灯、立体浅粉/金装饰球、丝带随 6 秒点亮浪潮同步自下而上依次点亮
  tree.fairyUniforms.uSweep.value = lightSweep;
  tree.fairyUniforms.uAlpha.value = smoothPhase(T, 14.30, 15.20);
  tree.ornamentMat.uniforms.uSweep.value = lightSweep;
  tree.ornamentMat.uniforms.uAlpha.value = smoothPhase(T, 14.30, 15.20);

  tree.ribbonUniforms.uPreOutline.value = smoothPhase(T, 12.20, 14.20);
  tree.ribbonUniforms.uProgress.value = lightSweep;
  tree.ribbonUniforms.uAlpha.value = smoothPhase(T, 12.20, 14.20) * 0.92;

  if (T >= 18.80) {
    const rotRamp = smoothPhase(T, 18.80, 21.50);
    tree.treeGroup.rotation.y += dt * CFG.treeRotSpeed * rotRamp;
    tree.reflectionGroup.rotation.y = tree.treeGroup.rotation.y;
  }

  // ----------------------------------------------------------
  // 阶段 4 (20.25s – 23.0s)：光浪登顶，星冠闪耀，冲击光环散开，树顶皇室烟花爆发
  // ----------------------------------------------------------
  if (T >= 20.25) {
    fx.starUniforms.uAlpha.value = smoothPhase(T, 20.25, 20.90);
    fx.starUniforms.uBurstBoost.value = smoothPhase(T, 20.25, 20.60) * (1.0 - smoothPhase(T, 20.80, 22.10));
  } else {
    fx.starUniforms.uAlpha.value = 0;
    fx.starUniforms.uBurstBoost.value = 0;
  }

  if (T >= 20.30 && T < 22.30) {
    const sp = easeOutCubic((T - 20.30) / 1.75);
    fx.shockRingUniforms.uInnerFade.value = sp;
    fx.shockRingUniforms.uAlpha.value = smoothPhase(T, 20.30, 20.60) * (1.0 - smoothPhase(T, 21.10, 22.30)) * 0.48;
  } else {
    fx.shockRingUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uTreeGlow.value = smoothPhase(T, 14.20, 20.40);

  // ----------------------------------------------------------
  // 阶段 5–6 (21.5s – 36.0s+)：极光、漫天白雪圆点+彩尘、手写祝福与全域烟花盛典
  // ----------------------------------------------------------
  let auroraInt = 0.04;
  if (T < 8.5) {
    auroraInt = 0.04 + 0.14 * smoothPhase(T, 2.5, 8.5);
  } else if (T < 21.0) {
    auroraInt = 0.18 + 0.74 * smoothPhase(T, 8.5, 21.0);
  } else {
    auroraInt = 0.92 + 0.12 * Math.sin(T * 0.45);
  }
  sharedUniforms.uAuroraIntensity.value = auroraInt;

  // 雪花密度：全程存在，自 14s 起逐步加深到 22s 满天大中小纯白雪点飘落，且永久维持不再消失
  let snowInt = 0.16;
  if (T < 14.0) {
    snowInt = 0.16 + 0.22 * smoothPhase(T, 0.0, 14.0);
  } else if (T < 22.0) {
    snowInt = 0.38 + 0.62 * smoothPhase(T, 14.0, 22.0);
  } else {
    snowInt = 1.0;
  }
  snow.snowUniforms.uIntensity.value = snowInt;

  if (T >= 22.00) {
    const writeP = linearPhase(T, 22.00, 28.40);
    const easedW = easeInOutCubic(writeP);
    greeting.renderProgress(easedW);

    const fadeIn = smoothPhase(T, 22.00, 23.00);
    const breath = T > 28.40 ? (0.90 + 0.10 * Math.sin((T - 28.40) * 1.4)) : 1.0;
    greeting.setOpacity(fadeIn * breath);

    if (writeP > 0.01 && writeP < 0.99) {
      greeting.emitPenSparkles(easedW, 9);
    }
  } else {
    greeting.setOpacity(0);
  }
  greeting.updateDust(dt);

  while (nextFwIdx < fireworkSchedule.length && T >= fireworkSchedule[nextFwIdx][0]) {
    const fw = fireworkSchedule[nextFwIdx];
    fireworks.launch(T, fw[1], fw[2], fw[3], fw[4], fw[5], fw[6]);
    nextFwIdx++;
  }

  if (T >= CFG.animDuration) {
    loopFwTimer -= dt;
    if (loopFwTimer <= 0) {
      loopFwTimer = rnd(0.85, 1.55);
      const zone = Math.random();
      let bx, by, bz;
      if (zone < 0.36) {
        bx = rnd(-25.5, -8.5);
        by = rnd(13.5, 22.0);
        bz = rnd(-34.0, -12.0);
      } else if (zone < 0.72) {
        bx = rnd(8.5, 25.5);
        by = rnd(13.5, 22.0);
        bz = rnd(-34.0, -12.0);
      } else {
        bx = rnd(-11.0, 11.0);
        by = rnd(19.5, 24.5);
        bz = rnd(-44.0, -24.0);
      }
      const pal = Math.floor(Math.random() * fireworks.paletteCount);
      const shellType = Math.floor(Math.random() * 4);
      fireworks.launch(T, bx, by, bz, pal, rnd(0.95, 1.32), {
        climbDur: rnd(0.58, 0.88),
        shellType
      });
    }
  }
  fireworks.update(T);

  composer.render();
}

function mixNum(a, b, t) {
  return a + (b - a) * t;
}

requestAnimationFrame(animate);
