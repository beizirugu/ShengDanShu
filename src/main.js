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
const BASE_CAM_Z = 40.5;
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
// 高空多形态火箭烟花编排（含明亮醒目浅黄色、樱粉、冰青等，全域天空纵深绽放；树顶采用双圈同心扩散波）
// [触发秒数, burstX, burstY, burstZ, 配色索引, 缩放, opts]
// ============================================================
const fireworkSchedule = [
  [13.40, -18.0, 17.5, -24.0, 0, 1.22, { climbDur: 0.72, launchX: -21.5, shellType: 0 }], // 明亮浅黄色菊花（左高远）
  [13.90,  16.0, 19.8, -20.0, 2, 1.18, { climbDur: 0.70, launchX:  18.5, shellType: 1 }], // 右高浅樱粉垂柳
  [14.70,  -9.0, 22.0, -34.0, 6, 1.28, { climbDur: 0.80, launchX:  -7.5, shellType: 2 }], // 远高浅黄柔金双环
  [15.60,  22.5, 14.5, -14.0, 3, 1.06, { climbDur: 0.62, launchX:  24.0, shellType: 3 }], // 右外侧冰青星雨
  [16.50, -24.0, 13.8, -18.0, 0, 1.12, { climbDur: 0.64, launchX: -25.5, shellType: 1 }], // 远左明亮浅黄流金垂柳
  [17.50,   9.8, 22.2, -36.0, 5, 1.28, { climbDur: 0.78, launchX:  11.5, shellType: 0 }], // 右远高空淡紫粉牡丹
  [18.50, -14.5, 19.0, -22.0, 4, 1.16, { climbDur: 0.68, launchX: -13.0, shellType: 2 }], // 左中极光翡翠双环
  [19.50,  19.2, 16.8, -26.0, 0, 1.22, { climbDur: 0.66, launchX:  21.0, shellType: 3 }], // 右远明亮浅黄星雨
  [20.60,  -6.2, 22.8, -38.0, 1, 1.32, { climbDur: 0.82, launchX:  -4.5, shellType: 1 }], // 极高银白冰蓝垂柳
  [21.70,  13.8, 19.2, -18.0, 6, 1.16, { climbDur: 0.65, launchX:  15.5, shellType: 0 }], // 右中浅黄流金牡丹
  [22.80, -21.0, 16.2, -28.0, 2, 1.20, { climbDur: 0.72, launchX: -19.5, shellType: 1 }], // 左远樱粉垂柳
  [23.90,   7.0, 22.5, -36.0, 0, 1.28, { climbDur: 0.78, launchX:   8.5, shellType: 2 }], // 右高浅黄双环
  [25.00, -12.5, 15.2, -16.0, 5, 1.10, { climbDur: 0.62, launchX: -14.0, shellType: 3 }]  // 左偏低粉紫星雨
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
  fx.upperRingUniforms.uScale.value = 1.0;
  fx.upperRingUniforms.uAlpha.value = 0;
  fx.vortexCylUniforms.uScale.value = 0;
  fx.vortexCylUniforms.uSpin.value = 0;
  fx.vortexCylUniforms.uAlpha.value = 0;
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
// 主动画循环：前段利落 -> 粒子汇树与点亮阶段充裕从容 -> 永久盛典循环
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
  // 阶段 1 (0.0s – 2.65s)：紧凑利落的光球引路升空（下方增加约 5% 细腻拖尾散落微粒）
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

    if (T > 0.25) {
      fx.emitStage1Dust(orbPoint.x, orbPoint.y, orbPoint.z, 22, 0.30);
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
  // 全片摄影机运镜：
  // 1) 2.65s – 4.90s：爆炸强力后撤运镜（保持略高俯角 ~10.2 以直视看见 3D 圆柱漩涡凹面内侧）
  // 2) 4.90s – 12.8s：专门放慢粒子聚树与逐层点亮阶段，搭配优雅低仰弧线摇臂运动看清细节
  // 3) 12.8s+：柔和宏大呼吸运镜
  // ----------------------------------------------------------
  const targetCamZ = getTargetCamZ();
  let desiredFov = BASE_FOV;

  if (T >= 2.65 && T < 4.90) {
    const recoilT = linearPhase(T, 2.65, 3.65);
    const recoilBack = 1.0 - Math.pow(1.0 - recoilT, 3.8);
    const apexCamZ = 25.5;
    const peakRecoilZ = targetCamZ + 6.0;
    camZ = mixNum(apexCamZ, peakRecoilZ, recoilBack);

    const dropProgress = smoothPhase(T, 2.65, 4.10);
    camX = 0;
    // 保持稍高机位 (y ≈ 10.2) 俯视敞口 3D 圆柱漩涡内壁（清晰看到圆柱内部！）
    camY = mixNum(12.2, 10.2, dropProgress);
    lookX = 0;
    lookY = mixNum(13.8, 3.8, dropProgress);
    lookZ = 0;

    if (T < 3.15) {
      const sh = 1.0 - linearPhase(T, 2.65, 3.15);
      camX += Math.sin(T * 46.0) * 0.14 * sh;
      camY += Math.cos(T * 52.0) * 0.10 * sh;
    }
    const pulseEnv = smoothPhase(T, 2.65, 3.05) * (1.0 - linearPhase(T, 3.30, 4.90) * 0.45);
    desiredFov = BASE_FOV + pulseEnv * 5.2;
  } else if (T >= 4.90 && T < 12.80) {
    // 慢节奏细赏阶段：汇树 (4.90->9.00) + 自下而上点亮 (9.00->12.60)
    if (T < 9.00) {
      const pGather = smoothPhase(T, 4.90, 9.00);
      camX = Math.sin(pGather * Math.PI * 0.72) * -7.2;
      camY = mixNum(10.2, 4.2, pGather);
      camZ = mixNum(targetCamZ + 6.0, targetCamZ - 4.8, pGather);
      lookX = 0;
      lookY = mixNum(3.8, 7.2, pGather);
      lookZ = 0;
      desiredFov = mixNum(BASE_FOV + 2.8, BASE_FOV - 1.5, pGather);
    } else {
      const pLight = smoothPhase(T, 9.00, 12.80);
      const startX = -7.2 * Math.sin(Math.PI * 0.72);
      camX = mixNum(startX, 0.0, easeInOutQuint(pLight)) + Math.sin(pLight * Math.PI) * 5.8;
      camZ = mixNum(targetCamZ - 4.8, targetCamZ, easeInOutCubic(pLight));
      camY = mixNum(4.2, BASE_CAM_Y, easeInOutCubic(pLight)) + Math.sin(pLight * Math.PI) * 1.2;
      lookX = 0;
      lookY = mixNum(7.2, BASE_CAM_Y, pLight);
      lookZ = 0;
      desiredFov = mixNum(BASE_FOV - 1.5, BASE_FOV, pLight);
    }
  } else if (T >= 12.80) {
    const settleP = smoothPhase(T, 12.80, 15.0);
    const driftT = T - 12.80;
    const breathX = Math.sin(driftT * 0.24) * 1.60 * settleP;
    const breathY = Math.cos(driftT * 0.20) * 0.34 * settleP;
    const breathZ = Math.sin(driftT * 0.17) * 1.20 * settleP;

    camX = breathX + mouseX * 0.90;
    camY = BASE_CAM_Y + breathY - mouseY * 0.38;
    camZ = targetCamZ + breathZ;
    lookX = breathX * 0.14;
    lookY = BASE_CAM_Y;
    lookZ = 0;
  }

  if (Math.abs(camera.fov - desiredFov) > 0.01) {
    camera.fov += (desiredFov - camera.fov) * 0.14;
    camera.updateProjectionMatrix();
  }

  const camLerp = T < 2.65 ? 0.16 : (T < 4.90 ? 0.14 : 0.085);
  camera.position.x += (camX - camera.position.x) * camLerp;
  camera.position.y += (camY - camera.position.y) * camLerp;
  camera.position.z += (camZ - camera.position.z) * camLerp;
  currentLookAt.x += (lookX - currentLookAt.x) * camLerp;
  currentLookAt.y += (lookY - currentLookAt.y) * camLerp;
  currentLookAt.z += (lookZ - currentLookAt.z) * camLerp;
  camera.lookAt(currentLookAt);

  // ----------------------------------------------------------
  // 阶段 2 上方：纯白丝滑光环（不带粒子！2.65s -> 4.85s 扩开穿过后即彻底消散与后续无关）
  // ----------------------------------------------------------
  if (T >= 2.65 && T < 4.90) {
    const pRing = easeOutCubic(linearPhase(T, 2.65, 4.75));
    const scaleR = mixNum(1.2, CFG.upperRingRadius, pRing);
    fx.upperCleanRingMesh.scale.setScalar(scaleR);
    fx.upperRingUniforms.uAlpha.value = smoothPhase(T, 2.65, 2.95) * (1.0 - smoothPhase(T, 3.85, 4.85)) * 0.96;
  } else {
    fx.upperRingUniforms.uAlpha.value = 0;
  }

  // ----------------------------------------------------------
  // 阶段 2 中下 -> 阶段 3 慢汇树 & 点亮：
  // - 2.65–4.90s：3D 镂空圆柱漩涡爆发（可直视凹面内壁）
  // - 4.90–8.95s：专门放慢！漩涡收拢升腾并缓慢汇集成完整树体
  // - 8.80–12.50s：专门放慢！长达 3.7 秒自下而上逐层点亮，下方水面同步亮起浓烈倒影反光
  // ----------------------------------------------------------
  const vortexExpand   = smoothPhase(T, 2.65, 3.50);
  const vortexCondense = smoothPhase(T, 4.70, 6.20);
  const pillarLift     = smoothPhase(T, 5.20, 6.80);
  const gatherTree     = smoothPhase(T, 5.80, 9.00);  // 缓慢沉稳汇集成圣诞树 (3.2 秒)
  const lightSweep     = smoothPhase(T, 8.85, 12.50); // 从容自下而上逐层点亮全树 (3.65 秒)

  tree.treeUniforms.uVortexExpand.value = vortexExpand;
  tree.treeUniforms.uVortexCondense.value = vortexCondense;
  tree.treeUniforms.uPillarLift.value = pillarLift;
  tree.treeUniforms.uGatherTree.value = gatherTree;
  tree.treeUniforms.uLightSweep.value = lightSweep;

  const spinRate = (1.0 - gatherTree) * (3.2 * (1.0 - vortexCondense * 0.56) * smoothPhase(T, 2.65, 2.98) + 0.42 * pillarLift);
  tree.treeUniforms.uVortexSpin.value += dt * spinRate;
  tree.treeUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.10) * 0.98;

  // 3D 圆柱漩涡壁 & 圆柱雾云联动
  if (T >= 2.65 && T < 6.45) {
    const cylScale = mixNum(0.10, 1.0, vortexExpand) * mixNum(1.0, 0.32, vortexCondense);
    fx.vortexCylUniforms.uScale.value = cylScale;
    fx.vortexCylUniforms.uSpin.value = tree.treeUniforms.uVortexSpin.value * 0.75;
    fx.vortexCylUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.05) * (1.0 - smoothPhase(T, 5.10, 6.40));

    fx.vortexMistUniforms.uScale.value = cylScale;
    fx.vortexMistUniforms.uSpin.value = tree.treeUniforms.uVortexSpin.value * 0.85;
    fx.vortexMistUniforms.uAlpha.value = smoothPhase(T, 2.65, 3.05) * (1.0 - smoothPhase(T, 5.10, 6.40));
  } else {
    fx.vortexCylUniforms.uAlpha.value = 0;
    fx.vortexMistUniforms.uAlpha.value = 0;
  }

  env.groundUniforms.uVortexGlow.value = smoothPhase(T, 2.65, 3.20) * (1.0 - smoothPhase(T, 5.20, 6.80));

  if (T >= 5.10 && T < 8.60) {
    fx.pillarUniforms.uLift.value = pillarLift;
    fx.pillarUniforms.uAlpha.value = smoothPhase(T, 5.10, 5.80) * (1.0 - smoothPhase(T, 7.10, 8.55));
  } else {
    fx.pillarUniforms.uAlpha.value = 0;
  }

  if (T >= 8.85 && T < 12.65) {
    fx.sweepWaveUniforms.uProgress.value = lightSweep;
    fx.sweepWaveUniforms.uAlpha.value = smoothPhase(T, 8.85, 9.35) * (1.0 - smoothPhase(T, 12.10, 12.65));
    if (T < 12.40) {
      const waveR = CFG.treeBaseRadius * (1.0 - Math.pow(lightSweep, 0.88) * 0.89) + 0.15;
      const waveY = CFG.treeBaseY + lightSweep * CFG.treeHeight;
      const ang = T * 10.0;
      fx.emitStage1Dust(waveR * Math.cos(ang), waveY, waveR * Math.sin(ang), 4, 0.32);
      fx.emitStage1Dust(-waveR * Math.cos(ang), waveY, -waveR * Math.sin(ang), 4, 0.32);
    }
  } else {
    fx.sweepWaveUniforms.uAlpha.value = 0;
  }
  fx.updateStage1Dust(dt);

  tree.fairyUniforms.uSweep.value = lightSweep;
  tree.fairyUniforms.uAlpha.value = smoothPhase(T, 8.85, 9.55);
  tree.ornamentMat.uniforms.uSweep.value = lightSweep;
  tree.ornamentMat.uniforms.uAlpha.value = smoothPhase(T, 8.85, 9.55);

  tree.ribbonUniforms.uPreOutline.value = smoothPhase(T, 7.20, 8.80);
  tree.ribbonUniforms.uProgress.value = lightSweep;
  tree.ribbonUniforms.uAlpha.value = smoothPhase(T, 7.20, 8.80) * 0.92;

  if (T >= 11.40) {
    const rotRamp = smoothPhase(T, 11.40, 13.40);
    tree.treeGroup.rotation.y += dt * CFG.treeRotSpeed * rotRamp;
    tree.reflectionGroup.rotation.y = tree.treeGroup.rotation.y;
  }

  // 灯光缓慢上升过程中，下方湖面水波反光强度同步强烈显现
  env.groundUniforms.uTreeGlow.value = smoothPhase(T, 8.85, 12.50);

  // ----------------------------------------------------------
  // 阶段 4 (12.40s – 14.35s)：光浪到达树顶 -> 两圈同心齐发向外扩散（不用乱炸线团！）
  // ----------------------------------------------------------
  if (T >= 12.40) {
    fx.starUniforms.uAlpha.value = smoothPhase(T, 12.40, 12.85);
    fx.starUniforms.uBurstBoost.value = smoothPhase(T, 12.40, 12.68) * (1.0 - smoothPhase(T, 12.90, 13.90));
  } else {
    fx.starUniforms.uAlpha.value = 0;
    fx.starUniforms.uBurstBoost.value = 0;
  }

  if (T >= 12.42 && T < 14.35) {
    const sp = easeOutCubic((T - 12.42) / 1.85);
    fx.shockRingUniforms.uInnerFade.value = sp;
    fx.shockRingUniforms.uAlpha.value = smoothPhase(T, 12.42, 12.62) * (1.0 - smoothPhase(T, 13.35, 14.35)) * 1.05;
  } else {
    fx.shockRingUniforms.uAlpha.value = 0;
  }

  // ----------------------------------------------------------
  // 阶段 5–6 (13.4s – 26.0s+)：极光、完整大中小雪花白点、手写祝福、全域烟花循环
  // ----------------------------------------------------------
  let auroraInt = 0.04;
  if (T < 5.0) {
    auroraInt = 0.04 + 0.10 * smoothPhase(T, 1.5, 5.0);
  } else if (T < 13.0) {
    auroraInt = 0.14 + 0.78 * smoothPhase(T, 5.0, 13.0);
  } else {
    auroraInt = 0.92 + 0.12 * Math.sin(T * 0.45);
  }
  sharedUniforms.uAuroraIntensity.value = auroraInt;

  let snowInt = 0.16;
  if (T < 8.5) {
    snowInt = 0.16 + 0.20 * smoothPhase(T, 0.0, 8.5);
  } else if (T < 14.0) {
    snowInt = 0.36 + 0.64 * smoothPhase(T, 8.5, 14.0);
  } else {
    snowInt = 1.0;
  }
  snow.snowUniforms.uIntensity.value = snowInt;

  if (T >= 13.60) {
    const writeP = linearPhase(T, 13.60, 17.80);
    const easedW = easeInOutCubic(writeP);
    greeting.renderProgress(easedW);

    const fadeIn = smoothPhase(T, 13.60, 14.30);
    const breath = T > 17.80 ? (0.90 + 0.10 * Math.sin((T - 17.80) * 1.4)) : 1.0;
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
      loopFwTimer = rnd(0.85, 1.50);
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
      // 增加明亮浅黄色出现权重
      const pal = Math.random() < 0.34 ? (Math.random() < 0.5 ? 0 : 6) : Math.floor(Math.random() * fireworks.paletteCount);
      const shellType = Math.floor(Math.random() * 4);
      fireworks.launch(T, bx, by, bz, pal, rnd(1.02, 1.35), {
        climbDur: rnd(0.58, 0.85),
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
