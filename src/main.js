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
// 全域高空真实火箭烟花时序编排（多弹型 + 纵深错落 + 非对称全域天空绽放）
// [触发秒数, burstX, burstY, burstZ, 配色索引, 缩放, opts]
// ============================================================
const apexY = CFG.treeBaseY + CFG.treeHeight + 0.55;
const fireworkSchedule = [
  // 全树点亮抵达树尖，火箭直射高出树顶星冠清晰绽放（避免和树尖强光黏连成白团）
  [7.68,   0.0,  apexY + 2.35,  0.0,  6, 1.02, { climbDur: 0.25, launchX: 0, launchY: apexY - 0.1, launchZ: 0, shellType: 1 }],
  [8.02,  -1.8,  apexY + 2.85, -2.5,  2, 0.86, { climbDur: 0.24, launchX: 0, launchY: apexY + 0.2, launchZ: 0, shellType: 3 }],

  // 庆典启动：全视野纵深多点升空（涵盖远景山谷升空、高位极光区、斜角双环与垂柳烟花）
  [8.55, -18.5, 17.5, -24.0, 2, 1.15, { climbDur: 0.72, launchX: -22.0, shellType: 0 }], // 远左樱粉牡丹
  [8.85,  15.2, 20.5, -18.0, 0, 1.18, { climbDur: 0.68, launchX:  17.5, shellType: 1 }], // 右高流金垂柳
  [9.40,  -8.4, 21.8, -32.0, 1, 1.25, { climbDur: 0.78, launchX:  -6.5, shellType: 2 }], // 树左上方远空银蓝双环
  [10.1,  22.5, 13.8, -14.0, 4, 1.02, { climbDur: 0.60, launchX:  24.0, shellType: 3 }], // 右偏外极光绿星雨
  [10.8, -24.5, 13.2, -16.0, 0, 1.06, { climbDur: 0.62, launchX: -26.0, shellType: 1 }], // 远外左垂柳
  [11.4,   9.6, 22.0, -34.0, 5, 1.26, { climbDur: 0.76, launchX:  11.0, shellType: 0 }], // 右上方高空浅紫粉牡丹
  [12.2, -14.0, 18.8, -22.0, 3, 1.14, { climbDur: 0.68, launchX: -12.5, shellType: 2 }], // 左高冰青双环
  [13.0,  18.8, 16.4, -26.0, 2, 1.16, { climbDur: 0.66, launchX:  20.5, shellType: 3 }], // 右远粉紫星雨
  [13.8,  -5.5, 22.8, -38.0, 0, 1.32, { climbDur: 0.80, launchX:  -4.0, shellType: 1 }], // 树偏左极高远处盛大金柳
  [14.7,  13.2, 19.2, -18.0, 1, 1.10, { climbDur: 0.64, launchX:  15.0, shellType: 0 }], // 右中银白牡丹
  [15.6, -21.0, 16.0, -28.0, 4, 1.18, { climbDur: 0.70, launchX: -19.5, shellType: 1 }], // 左远翡翠垂柳
  [16.5,   6.8, 22.5, -36.0, 2, 1.28, { climbDur: 0.78, launchX:   8.2, shellType: 2 }], // 右偏中极高浅粉双环
  [17.5, -11.5, 14.8, -15.0, 5, 1.05, { climbDur: 0.60, launchX: -13.0, shellType: 3 }], // 左低粉紫星雨
  [18.3,  23.5, 15.6, -22.0, 0, 1.14, { climbDur: 0.66, launchX:  25.0, shellType: 0 }], // 远右暖金牡丹
  [19.2, -16.8, 19.8, -26.0, 1, 1.22, { climbDur: 0.72, launchX: -15.0, shellType: 1 }]  // 左高银冰垂柳
];

let startTime = -1;
let prevTimestamp = 0;
let globalTime = 0;
let nextFwIdx = 0;
let loopFwTimer = 0.65;

function resetTimeline() {
  startTime = -1;
  globalTime = 0;
  nextFwIdx = 0;
  loopFwTimer = 0.65;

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
  sharedUniforms.uAuroraIntensity.value = 0.03;
  snow.snowUniforms.uIntensity.value = 0.14;

  fireworks.resetAll();
  greeting.reset();
}

document.getElementById('replay').addEventListener('click', resetTimeline);

// ============================================================
// 20 秒电影级连贯运镜与视觉主循环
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
  // 阶段 1 (0.0s – 2.65s)：近景光球螺旋攀升与镜头追踪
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
  // 全片摄影机运镜编排：
  // 1) 2.65s–4.10s：爆炸后强力后撤运镜（25.5 -> ~47.0 + FOV呼吸）
  // 2) 4.10s–8.35s：粒子汇树及点亮全程摇臂环绕推拉镜头运动（扫掠左弧低仰推近 -> 随光浪爬升右摇归位）
  // 3) 8.35s+：柔和宏大电影空气呼吸缓漂 + 轻鼠标视差
  // ----------------------------------------------------------
  const targetCamZ = getTargetCamZ();
  let desiredFov = BASE_FOV;

  if (T >= 2.65 && T < 4.10) {
    // 爆炸强力后撤期
    const recoilT = linearPhase(T, 2.65, 3.60);
    const recoilBack = 1.0 - Math.pow(1.0 - recoilT, 4);
    const apexCamZ = 25.5;
    const peakRecoilZ = targetCamZ + 6.8;
    camZ = mixNum(apexCamZ, peakRecoilZ, recoilBack);

    const dropProgress = smoothPhase(T, 2.65, 4.05);
    camX = 0;
    camY = mixNum(12.2, 7.6, dropProgress);
    lookX = 0;
    lookY = mixNum(13.8, 6.2, dropProgress);
    lookZ = 0;

    if (T < 3.15) {
      const sh = 1.0 - linearPhase(T, 2.65, 3.15);
      camX += Math.sin(T * 46.0) * 0.14 * sh;
      camY += Math.cos(T * 52.0) * 0.10 * sh;
    }
    const pulseEnv = smoothPhase(T, 2.65, 3.05) * (1.0 - linearPhase(T, 3.30, 4.10) * 0.5);
    desiredFov = BASE_FOV + pulseEnv * 5.6;
  } else if (T >= 4.10 && T < 8.40) {
    // 汇集成树 & 自下而上点亮期间：大电影感摇臂弧线运镜
    const pGather = smoothPhase(T, 4.10, 6.00); // 4.1s->6.0s 汇成树阶段：左弧推近微仰
    const pLight  = smoothPhase(T, 6.00, 8.40); // 6.0s->8.4s 点亮阶段：从左下绕正前方滑向右侧再优雅归位

    if (T < 6.00) {
      // 左侧绕树弧线推近并压低机位仰望成形树体
      camX = Math.sin(pGather * Math.PI * 0.65) * -8.6;
      camY = mixNum(7.6, 3.8, pGather);
      camZ = mixNum(targetCamZ + 6.8, targetCamZ - 5.2, pGather);
      lookX = 0;
      lookY = mixNum(6.2, 7.6, pGather);
      lookZ = 0;
      desiredFov = mixNum(BASE_FOV + 2.8, BASE_FOV - 2.0, pGather);
    } else {
      // 随着光浪自下而上点亮，镜头从左下跨过中景轻摇至微偏右再稳落全景
      const arcAngle = mixNum(-0.26, 0.0, easeInOutQuint(pLight)) + Math.sin(pLight * Math.PI) * 0.16;
      const orbitR = mixNum(targetCamZ - 5.2, targetCamZ, easeInOutCubic(pLight));
      camX = Math.sin(arcAngle) * orbitR;
      camZ = Math.cos(arcAngle) * orbitR;
      camY = mixNum(3.8, BASE_CAM_Y, easeInOutCubic(pLight)) + Math.sin(pLight * Math.PI) * 1.4;
      lookX = 0;
      lookY = mixNum(7.6, BASE_CAM_Y, pLight);
      lookZ = 0;
      desiredFov = mixNum(BASE_FOV - 2.0, BASE_FOV, pLight);
    }
  } else if (T >= 8.40) {
    // 盛典期间极柔和的呼吸漂浮运镜（告别死锁）+ 鼠标轻微视差
    const settleP = smoothPhase(T, 8.40, 10.2);
    const driftT = T - 8.40;
    const breathX = Math.sin(driftT * 0.25) * 1.65 * settleP;
    const breathY = Math.cos(driftT * 0.21) * 0.35 * settleP;
    const breathZ = Math.sin(driftT * 0.18) * 1.20 * settleP;

    camX = breathX + mouseX * 0.90;
    camY = BASE_CAM_Y + breathY - mouseY * 0.38;
    camZ = targetCamZ + breathZ;
    lookX = breathX * 0.15;
    lookY = BASE_CAM_Y;
    lookZ = 0;
  }

  if (Math.abs(camera.fov - desiredFov) > 0.01) {
    camera.fov += (desiredFov - camera.fov) * 0.16;
    camera.updateProjectionMatrix();
  }

  const camLerp = T < 2.65 ? 0.16 : (T < 4.10 ? 0.14 : 0.09);
  camera.position.x += (camX - camera.position.x) * camLerp;
  camera.position.y += (camY - camera.position.y) * camLerp;
  camera.position.z += (camZ - camera.position.z) * camLerp;
  currentLookAt.x += (lookX - currentLookAt.x) * camLerp;
  currentLookAt.y += (lookY - currentLookAt.y) * camLerp;
  currentLookAt.z += (lookZ - currentLookAt.z) * camLerp;
  camera.lookAt(currentLookAt);

  // ----------------------------------------------------------
  // 阶段 2 (2.65s – 4.70s)：全屏级粒子爆炸（高空粒子环 + 地面银河星云漩涡）
  // ----------------------------------------------------------
  if (T >= 2.65 && T < 4.55) {
    if (T < 3.60) {
      const ex = easeOutCubic((T - 2.65) / 0.90);
      fx.upperRingUniforms.uScale.value = 1.0 + ex * (CFG.upperRingRadius - 1.0);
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
  // 阶段 2 -> 3a -> 3b：全屏爆炸 -> 向心聚雾 -> 先汇树（约5%乱跑游离）-> 再从下而上点亮
  // ----------------------------------------------------------
  const vortexExpand = smoothPhase(T, 2.65, 3.55);
  const vortexCondense = smoothPhase(T, 3.60, 4.65);
  const pillarLift = smoothPhase(T, 4.60, 5.35);
  const gatherTree = smoothPhase(T, 4.95, 5.95);
  const lightSweep = smoothPhase(T, 5.95, 7.95);

  tree.treeUniforms.uVortexExpand.value = vortexExpand;
  tree.treeUniforms.uVortexCondense.value = vortexCondense;
  tree.treeUniforms.uPillarLift.value = pillarLift;
  tree.treeUniforms.uGatherTree.value = gatherTree;
  tree.treeUniforms.uLightSweep.value = lightSweep;

  const spinRate = (1.0 - gatherTree) * (3.5 * (1.0 - vortexCondense * 0.58) * smoothPhase(T, 2.65, 2.98) + 0.45 * pillarLift);
  tree.treeUniforms.uVortexSpin.value += dt * spinRate;
  tree.treeUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.15) * 0.98;

  if (T >= 2.65 && T < 5.50) {
    fx.vortexMistUniforms.uScale.value = mixNum(0.08, 1.0, vortexExpand) * mixNum(1.0, 0.36, vortexCondense);
    fx.vortexMistUniforms.uSpin.value = tree.treeUniforms.uVortexSpin.value * 0.85;
    fx.vortexMistUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.10) * (1.0 - smoothPhase(T, 4.65, 5.45));
  } else {
    fx.vortexMistUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uVortexGlow.value = smoothPhase(T, 2.65, 3.25) * (1.0 - smoothPhase(T, 4.65, 5.65));

  if (T >= 4.60 && T < 6.45) {
    fx.pillarUniforms.uLift.value = pillarLift;
    fx.pillarUniforms.uAlpha.value = smoothPhase(T, 4.60, 5.05) * (1.0 - smoothPhase(T, 5.55, 6.40));
  } else {
    fx.pillarUniforms.uAlpha.value = 0;
  }

  if (T >= 5.95 && T < 8.10) {
    fx.sweepWaveUniforms.uProgress.value = lightSweep;
    fx.sweepWaveUniforms.uAlpha.value = smoothPhase(T, 5.95, 6.20) * (1.0 - smoothPhase(T, 7.75, 8.10));
    if (T < 7.92) {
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

  // 彩灯、立体浅粉/金装饰球、星尘丝带同步从下往上点亮
  tree.fairyUniforms.uSweep.value = lightSweep;
  tree.fairyUniforms.uAlpha.value = smoothPhase(T, 5.95, 6.40);
  tree.ornamentMat.uniforms.uSweep.value = lightSweep;
  tree.ornamentMat.uniforms.uAlpha.value = smoothPhase(T, 5.95, 6.40);

  tree.ribbonUniforms.uPreOutline.value = smoothPhase(T, 5.25, 5.95);
  tree.ribbonUniforms.uProgress.value = lightSweep;
  tree.ribbonUniforms.uAlpha.value = smoothPhase(T, 5.25, 5.95) * 0.92;

  if (T >= 7.35) {
    const rotRamp = smoothPhase(T, 7.35, 8.35);
    tree.treeGroup.rotation.y += dt * CFG.treeRotSpeed * rotRamp;
    tree.reflectionGroup.rotation.y = tree.treeGroup.rotation.y;
  }

  // ----------------------------------------------------------
  // 阶段 4 (7.80s – 9.10s)：全树点亮顶冠爆发
  // ----------------------------------------------------------
  if (T >= 7.82) {
    fx.starUniforms.uAlpha.value = smoothPhase(T, 7.82, 8.12);
    fx.starUniforms.uBurstBoost.value = smoothPhase(T, 7.82, 8.00) * (1.0 - smoothPhase(T, 8.06, 8.60));
  } else {
    fx.starUniforms.uAlpha.value = 0;
    fx.starUniforms.uBurstBoost.value = 0;
  }

  if (T >= 7.85 && T < 8.85) {
    const sp = easeOutCubic((T - 7.85) / 0.92);
    fx.shockRingUniforms.uInnerFade.value = sp;
    fx.shockRingUniforms.uAlpha.value = smoothPhase(T, 7.85, 7.98) * (1.0 - smoothPhase(T, 8.16, 8.85)) * 0.48;
  } else {
    fx.shockRingUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uTreeGlow.value = smoothPhase(T, 5.90, 7.95);

  // ----------------------------------------------------------
  // 阶段 5–6 (9.0s – 20.0s+)：弯曲 S 型极光、海量微雪点+少量彩尘、手写祝福、全域高空火箭烟花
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

  let snowInt = 0.14;
  if (T < 6.0) {
    snowInt = 0.12 + 0.12 * smoothPhase(T, 0.0, 6.0);
  } else if (T < 10.5) {
    snowInt = 0.24 + 0.76 * smoothPhase(T, 6.0, 10.5);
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
    fireworks.launch(T, fw[1], fw[2], fw[3], fw[4], fw[5], fw[6]);
    nextFwIdx++;
  }

  // 20 秒后的盛典循环：随机位置、随机高度纵深与多弹型的火箭烟花持续发射
  if (T >= CFG.animDuration) {
    loopFwTimer -= dt;
    if (loopFwTimer <= 0) {
      loopFwTimer = rnd(0.75, 1.45);
      // 覆盖全天空（左/右/高中部远景），不再局限于固定两点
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
        bz = rnd(-44.0, -24.0); // 远天顶高位越过树顶绽放
      }
      const pal = Math.floor(Math.random() * fireworks.paletteCount);
      const shellType = Math.floor(Math.random() * 4);
      fireworks.launch(T, bx, by, bz, pal, rnd(0.95, 1.32), {
        climbDur: rnd(0.55, 0.85),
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
