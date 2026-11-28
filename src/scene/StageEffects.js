import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 阶段 1–4 精准编排特效（全面对标参考视频 00:00 – 00:08 每一帧视觉）：
 * 1) 阶段 1 (0.0s–2.65s): 耀眼白金能量球 + 宽幅冰蓝变形炫光 + 舒展弯曲连续星轨 + 飘落星尘
 * 2) 阶段 2 (2.65s–4.75s): 接近全屏边缘的巨型高空粒子星环 + 宽幅银河星云漩涡 + 镜面水波倒影
 * 3) 阶段 3a (4.75s–5.95s): 冰蓝幽灵光柱升腾汇聚成圣诞树轮廓
 * 4) 阶段 3b (5.90s–8.00s): 自下而上攀升的点亮光浪粒子环（逐层唤醒雪晶与彩灯）
 * 5) 阶段 4 (7.95s–9.10s): 全部点亮后树顶圣诞大星爆发 + 锐利晶体冲击波光环 + 顶部四散星芒粒子
 */
export function createStageEffects(scene, sharedUniforms, textures) {
  const H = CFG.treeHeight;
  const R = CFG.treeBaseRadius;

  // ==========================================================
  // 1. 阶段 1：能量光球 + 水平冰蓝变形镜头炫光
  // ==========================================================
  const orbFlareUniforms = {
    uTime: sharedUniforms.uTime,
    uAlpha: { value: 0 },
    uFlareAlpha: { value: 0 },
    uOrbScale: { value: 1.0 }
  };

  const orbGeo = new THREE.PlaneGeometry(30.0, 6.2);
  const orbMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: orbFlareUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv - 0.5;
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mvCenter.xy += position.xy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAlpha;
      uniform float uFlareAlpha;
      uniform float uOrbScale;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0;
        vec2 cp = vec2(p.x * (30.0 / 6.2), p.y) / max(0.2, uOrbScale);
        float r = length(cp);

        float pulse = 1.0 + 0.10 * sin(uTime * 11.0);
        float core = exp(-r * 8.6 / pulse) * 2.25;
        float halo = exp(-r * 2.45 / pulse) * 0.68;

        // 水平与垂直平面边缘均平滑羽化至 0，彻底避免任何边角裁剪痕
        float edgeMask = smoothstep(1.0, 0.56, abs(p.x)) * smoothstep(1.0, 0.62, abs(p.y));
        float streakCore = exp(-abs(p.y) * 46.0) * exp(-abs(p.x) * 2.6) * edgeMask * uFlareAlpha * 1.65;
        float streakGlow = exp(-abs(p.y) * 12.0) * exp(-abs(p.x) * 1.85) * edgeMask * uFlareAlpha * 0.54;

        vec3 white   = vec3(1.0, 0.99, 0.96);
        vec3 iceBlue = vec3(0.42, 0.80, 1.0);

        vec3 col = white * (core + halo) + iceBlue * (streakCore + streakGlow);
        float a = clamp((core + halo + streakCore + streakGlow) * edgeMask * uAlpha, 0.0, 1.0);
        if (a < 0.004) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), orbFlareUniforms);

  const orbMesh = new THREE.Mesh(orbGeo, orbMat);
  orbMesh.renderOrder = 6;
  scene.add(orbMesh);

  // ==========================================================
  // 2. 阶段 1：优雅自然弯曲的白色螺旋光丝 (柔和截面丝带 + 高密飘散星尘)
  // ==========================================================
  const curvePts = [];
  const curveSamples = 200;
  for (let i = 0; i <= curveSamples; i++) {
    const t = i / curveSamples;
    const y = CFG.treeBaseY + 0.25 + t * (H + 0.05) + Math.sin(t * Math.PI * 5.0) * 0.22 * (1.0 - t);
    const waveR = 1.0 + 0.09 * Math.sin(t * Math.PI * 6.0);
    const r = Math.max(0.06, R * (1.0 - Math.pow(t, 0.92) * 0.95) * 1.06 * waveR);
    const ang = t * CFG.stage1Turns * Math.PI * 2 + Math.sin(t * 7.0) * 0.14;
    curvePts.push(new THREE.Vector3(r * Math.cos(ang), y, r * Math.sin(ang)));
  }
  const stage1Curve = new THREE.CatmullRomCurve3(curvePts);
  const stage1TubeGeo = new THREE.TubeGeometry(stage1Curve, 460, 0.062, 8, false);

  const stage1LineUniforms = {
    uHead: { value: 0 },
    uAlpha: { value: 0 }
  };
  const stage1LineMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: stage1LineUniforms,
    vertexShader: `
      varying float vU;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vU = uv.x;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uHead;
      uniform float uAlpha;
      varying float vU;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        if (vU > uHead) discard;
        float behind = uHead - vU;
        float ndv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
        float softEdge = pow(ndv, 1.45);
        float fade = smoothstep(0.92, 0.0, behind);
        float headFlare = exp(-behind * 18.0);
        vec3 col = mix(vec3(0.74, 0.90, 1.0), vec3(1.0), clamp(fade + headFlare, 0.0, 1.0));
        float a = softEdge * (0.28 + 0.72 * fade + 0.55 * headFlare) * uAlpha;
        if (a < 0.004) discard;
        gl_FragColor = vec4(col * 1.45, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), stage1LineUniforms);

  const stage1Tube = new THREE.Mesh(stage1TubeGeo, stage1LineMat);
  stage1Tube.renderOrder = 5;
  scene.add(stage1Tube);

  // ==========================================================
  // 3. 阶段 1：光球与光浪抖落星尘粒子池 (2,400 细腻微粒)
  // ==========================================================
  const dustCount = 2400;
  const dustPos = new Float32Array(dustCount * 3);
  const dustVel = [];
  const dustLife = new Float32Array(dustCount);
  const dustSizes = new Float32Array(dustCount);
  const dustCols = new Float32Array(dustCount * 3);
  let dustCursor = 0;

  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = dustPos[i * 3 + 1] = dustPos[i * 3 + 2] = -999;
    dustVel.push({ x: 0, y: 0, z: 0 });
    dustLife[i] = 0;
    dustSizes[i] = rnd(0.16, 0.42);
    const ice = rnd(0, 1) > 0.40;
    dustCols[i * 3]     = ice ? 0.68 : 1.0;
    dustCols[i * 3 + 1] = ice ? 0.88 : 0.96;
    dustCols[i * 3 + 2] = ice ? 1.0 : 0.88;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aLife', new THREE.BufferAttribute(dustLife, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
  dustGeo.setAttribute('aColor', new THREE.BufferAttribute(dustCols, 3));

  const dustMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: sharedUniforms.uPixelRatio,
      uTex: { value: textures.glow }
    },
    vertexShader: `
      attribute float aLife;
      attribute float aSize;
      attribute vec3 aColor;
      uniform float uPixelRatio;
      varying float vLife;
      varying vec3 vColor;
      void main() {
        vLife = aLife;
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (0.4 + 0.6 * aLife) * uPixelRatio * (62.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying float vLife;
      varying vec3 vColor;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * vLife * 0.92;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor * 1.42, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), { uPixelRatio: sharedUniforms.uPixelRatio });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 5;
  scene.add(dustPoints);

  function emitStage1Dust(x, y, z, count = 8, spread = 0.25) {
    for (let k = 0; k < count; k++) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % dustCount;
      dustPos[i * 3]     = x + rnd(-spread, spread);
      dustPos[i * 3 + 1] = y + rnd(-spread * 0.7, spread * 0.7);
      dustPos[i * 3 + 2] = z + rnd(-spread, spread);
      dustVel[i].x = rnd(-1.5, 1.5);
      dustVel[i].y = rnd(-1.6, 0.55);
      dustVel[i].z = rnd(-1.5, 1.5);
      dustLife[i] = 1.0;
    }
  }

  function updateStage1Dust(dt) {
    for (let i = 0; i < dustCount; i++) {
      if (dustLife[i] > 0) {
        dustLife[i] = Math.max(0, dustLife[i] - dt * 0.58);
        dustVel[i].y -= dt * 1.25;
        dustPos[i * 3]     += dustVel[i].x * dt;
        dustPos[i * 3 + 1] += dustVel[i].y * dt;
        dustPos[i * 3 + 2] += dustVel[i].z * dt;
      }
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.aLife.needsUpdate = true;
  }

  // ==========================================================
  // 4. 阶段 2：全屏边界级 3D 白色粒子爆炸星环 (9,500 微粒，含 ~6% 四散游离粒子)
  // ==========================================================
  const upperN = CFG.upperRingParticles;
  const upperPos = new Float32Array(upperN * 3);
  const upperSizes = new Float32Array(upperN);
  const upperPhases = new Float32Array(upperN);
  const upperRogue = new Float32Array(upperN * 3);
  for (let i = 0; i < upperN; i++) {
    const a = rnd(0, Math.PI * 2);
    const isRogue = rnd(0, 1) < 0.06;
    const cluster = Math.sin(a * 6.0) * 0.04;
    const isStray = rnd(0, 1) > 0.85;
    const radialSpread = isStray ? rnd(-0.22, 0.16) : (rnd(-1, 1) + rnd(-1, 1)) * 0.095;
    const rBand = 1.0 + radialSpread + cluster;
    const yBand = isStray ? rnd(-1.65, 1.65) : (rnd(-1, 1) + rnd(-1, 1)) * 0.52;
    upperPos[i * 3]     = Math.cos(a) * rBand;
    upperPos[i * 3 + 1] = yBand;
    upperPos[i * 3 + 2] = Math.sin(a) * rBand;
    upperSizes[i] = isRogue ? rnd(0.24, 0.56) : (isStray ? rnd(0.24, 0.54) : rnd(0.16, 0.42));
    upperPhases[i] = rnd(0, Math.PI * 2);

    if (isRogue) {
      upperRogue[i * 3]     = rnd(-7.5, 7.5);
      upperRogue[i * 3 + 1] = rnd(-5.5, 8.5);
      upperRogue[i * 3 + 2] = rnd(-7.5, 7.5);
    }
  }
  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute('position', new THREE.BufferAttribute(upperPos, 3));
  upperGeo.setAttribute('aSize', new THREE.BufferAttribute(upperSizes, 1));
  upperGeo.setAttribute('aPhase', new THREE.BufferAttribute(upperPhases, 1));
  upperGeo.setAttribute('aRogue', new THREE.BufferAttribute(upperRogue, 3));

  const upperRingUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uScale: { value: 0 },
    uAlpha: { value: 0 }
  };
  const upperMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      ...upperRingUniforms,
      uTex: { value: textures.glow }
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aRogue;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uScale;
      varying float vBright;
      void main() {
        vBright = 0.62 + 0.38 * sin(uTime * 4.8 + aPhase);
        vec3 p = vec3(position.x * uScale, position.y, position.z * uScale);
        // 约 6% 游离粒子突破环面束缚自由上下斜飞乱跑
        p += aRogue * (uScale / 26.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (70.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uAlpha;
      varying float vBright;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * uAlpha * vBright;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * 1.68, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), upperRingUniforms);

  const upperRingPoints = new THREE.Points(upperGeo, upperMat);
  upperRingPoints.position.set(0, CFG.treeBaseY + H * 0.66, 0);
  upperRingPoints.rotation.x = 0.25;
  upperRingPoints.frustumCulled = false;
  upperRingPoints.renderOrder = 5;
  scene.add(upperRingPoints);

  // ==========================================================
  // 5. 阶段 2：全屏尺度银河星云漩涡体积雾团 + 冰面反光 (2,200 雾团)
  // ==========================================================
  const mistN = CFG.vortexMistPuffs;
  const mistPos = new Float32Array(mistN * 3);
  const mistSizes = new Float32Array(mistN);
  const mistPhases = new Float32Array(mistN);
  const maxExpR = CFG.explosionRadius;
  for (let i = 0; i < mistN; i++) {
    const arm = i % 5;
    const rad = 0.4 + Math.pow(rnd(0, 1), 1.02) * maxExpR;
    const ang = (arm / 5) * Math.PI * 2 + rad * 0.34 + rnd(-0.74, 0.74);
    mistPos[i * 3]     = rad * Math.cos(ang);
    mistPos[i * 3 + 1] = CFG.treeBaseY + 0.48 + (1.0 - clamp01(rad / maxExpR)) * 2.1 + rnd(-0.55, 0.65);
    mistPos[i * 3 + 2] = rad * Math.sin(ang);
    mistSizes[i] = rnd(3.2, 7.2);
    mistPhases[i] = rnd(0, Math.PI * 2);
  }
  const vortexMistGeo = new THREE.BufferGeometry();
  vortexMistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  vortexMistGeo.setAttribute('aSize', new THREE.BufferAttribute(mistSizes, 1));
  vortexMistGeo.setAttribute('aPhase', new THREE.BufferAttribute(mistPhases, 1));

  const vortexMistUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uGroundY: sharedUniforms.uGroundY,
    uScale: { value: 0 },
    uSpin: { value: 0 },
    uAlpha: { value: 0 }
  };

  function makeVortexMistMat(isReflection) {
    return bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        ...vortexMistUniforms,
        uTex: { value: textures.mist },
        uIsReflection: { value: isReflection ? 1.0 : 0.0 },
        uMaxR: { value: maxExpR }
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uGroundY;
        uniform float uScale;
        uniform float uSpin;
        uniform float uIsReflection;
        uniform float uMaxR;
        varying float vBright;
        varying float vRefl;
        void main() {
          float c = cos(uSpin);
          float s = sin(uSpin);
          vec3 p = position;
          p.xz = mat2(c, -s, s, c) * (p.xz * uScale);
          p.y += sin(uTime * 2.5 + aPhase) * 0.25;
          float rNorm = length(position.xz) / max(1.0, uMaxR);
          vBright = (0.72 + 0.28 * sin(uTime * 3.0 + aPhase)) * smoothstep(1.06, 0.42, rNorm);
          vRefl = 1.0;
          if (uIsReflection > 0.5) {
            p.y = uGroundY - (p.y - uGroundY);
            float d = max(0.0, uGroundY - p.y);
            p.x += sin(p.z * 1.8 + uTime * 2.0) * 0.16;
            vRefl = step(p.y, uGroundY + 0.05) * exp(-d * 0.36) * 0.34;
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * uPixelRatio * (135.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uAlpha;
        varying float vBright;
        varying float vRefl;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float a = t.a * uAlpha * vBright * vRefl * 0.155;
          if (a < 0.002) discard;
          gl_FragColor = vec4(vec3(0.96, 0.98, 1.0) * 1.25, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), vortexMistUniforms);
  }

  const vortexMistPts = new THREE.Points(vortexMistGeo, makeVortexMistMat(false));
  vortexMistPts.frustumCulled = false;
  vortexMistPts.renderOrder = 2;
  scene.add(vortexMistPts);

  const reflVortexMistPts = new THREE.Points(vortexMistGeo, makeVortexMistMat(true));
  reflVortexMistPts.frustumCulled = false;
  reflVortexMistPts.renderOrder = 0;
  scene.add(reflVortexMistPts);

  // ==========================================================
  // 6. 阶段 3a：冰蓝幽灵光柱/锥体升腾聚树 (6,200 微粒)
  // ==========================================================
  const pCount = CFG.pillarParticles;
  const pPos = new Float32Array(pCount * 3);
  const pTargetY = new Float32Array(pCount);
  const pSizes = new Float32Array(pCount);
  const pPhases = new Float32Array(pCount);
  for (let i = 0; i < pCount; i++) {
    const hFrac = rnd(0, 1);
    const r = R * (1.0 - hFrac * 0.88) * 0.62 * Math.sqrt(rnd(0, 1));
    const a = rnd(0, Math.PI * 2);
    pPos[i * 3]     = r * Math.cos(a);
    pPos[i * 3 + 1] = CFG.treeBaseY + 0.2;
    pPos[i * 3 + 2] = r * Math.sin(a);
    pTargetY[i] = CFG.treeBaseY + hFrac * H;
    pSizes[i] = rnd(0.45, 1.25);
    pPhases[i] = rnd(0, Math.PI * 2);
  }
  const pillarGeo = new THREE.BufferGeometry();
  pillarGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pillarGeo.setAttribute('aTargetY', new THREE.BufferAttribute(pTargetY, 1));
  pillarGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));
  pillarGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhases, 1));

  const pillarUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uLift: { value: 0 },
    uAlpha: { value: 0 },
    uBaseY: { value: CFG.treeBaseY }
  };
  const pillarMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      ...pillarUniforms,
      uTex: { value: textures.mist }
    },
    vertexShader: `
      attribute float aTargetY;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uLift;
      uniform float uBaseY;
      varying float vBright;
      void main() {
        vec3 p = position;
        p.y = mix(uBaseY + 0.2, aTargetY, uLift);
        float swirl = uTime * 0.78 + aPhase;
        p.xz = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * p.xz;
        vBright = 0.65 + 0.35 * sin(uTime * 3.0 + aPhase);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (80.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uAlpha;
      varying float vBright;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * uAlpha * vBright * 0.22;
        if (a < 0.002) discard;
        gl_FragColor = vec4(vec3(0.62, 0.86, 1.0) * 1.25, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), pillarUniforms);
  const mistPillar = new THREE.Points(pillarGeo, pillarMat);
  mistPillar.renderOrder = 2;
  scene.add(mistPillar);

  // ==========================================================
  // 7. 阶段 3b：自下而上点亮圣诞树时的环形上升星芒扫描波
  // ==========================================================
  const sweepN = 1600;
  const swAng = new Float32Array(sweepN);
  const swRadOff = new Float32Array(sweepN);
  const swYOff = new Float32Array(sweepN);
  const swSizes = new Float32Array(sweepN);
  const swDummy = new Float32Array(sweepN * 3);
  for (let i = 0; i < sweepN; i++) {
    swAng[i] = rnd(0, Math.PI * 2);
    swRadOff[i] = rnd(0.84, 1.14);
    swYOff[i] = rnd(-0.65, 0.55);
    swSizes[i] = rnd(0.22, 0.54);
  }
  const sweepGeo = new THREE.BufferGeometry();
  sweepGeo.setAttribute('position', new THREE.BufferAttribute(swDummy, 3));
  sweepGeo.setAttribute('aAng', new THREE.BufferAttribute(swAng, 1));
  sweepGeo.setAttribute('aRadOff', new THREE.BufferAttribute(swRadOff, 1));
  sweepGeo.setAttribute('aYOff', new THREE.BufferAttribute(swYOff, 1));
  sweepGeo.setAttribute('aSize', new THREE.BufferAttribute(swSizes, 1));

  const sweepWaveUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uProgress: { value: 0 },
    uAlpha: { value: 0 },
    uBaseY: { value: CFG.treeBaseY },
    uHeight: { value: H },
    uRadius: { value: R }
  };
  const sweepWaveMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      ...sweepWaveUniforms,
      uTex: { value: textures.glow }
    },
    vertexShader: `
      attribute float aAng;
      attribute float aRadOff;
      attribute float aYOff;
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uProgress;
      uniform float uBaseY;
      uniform float uHeight;
      uniform float uRadius;
      varying float vBright;
      void main() {
        float t = clamp(uProgress, 0.0, 1.0);
        float curR = uRadius * (1.0 - pow(t, 0.94) * 0.92) * aRadOff + 0.12;
        float ang = aAng + uTime * 2.4;
        vec3 p = vec3(
          curR * cos(ang),
          uBaseY + t * uHeight + aYOff * (1.0 - t * 0.5),
          curR * sin(ang)
        );
        vBright = 0.65 + 0.35 * sin(uTime * 8.0 + aAng * 3.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (74.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uAlpha;
      varying float vBright;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * uAlpha * vBright;
        if (a < 0.004) discard;
        vec3 col = mix(vec3(0.68, 0.92, 1.0), vec3(1.0, 0.92, 0.72), vBright * 0.5);
        gl_FragColor = vec4(col * 1.45, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), sweepWaveUniforms);

  const sweepWavePts = new THREE.Points(sweepGeo, sweepWaveMat);
  sweepWavePts.frustumCulled = false;
  sweepWavePts.renderOrder = 5;
  scene.add(sweepWavePts);

  // ==========================================================
  // 8. 阶段 4：树顶璀璨圣诞大星 + 锐利晶体星爆冲击波环（搭配真 3D 顶部烟花）
  // ==========================================================
  const starUniforms = {
    uTime: sharedUniforms.uTime,
    uAlpha: { value: 0 },
    uBurstBoost: { value: 0 }
  };

  const starGeo = new THREE.PlaneGeometry(10.0, 10.0);
  const starMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv - 0.5;
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mvCenter.xy += position.xy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAlpha;
      uniform float uBurstBoost;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0;
        float r = length(p);
        float breath = 1.0 + 0.11 * sin(uTime * 2.8) + uBurstBoost * 0.80;

        float core = exp(-r * 34.0 / breath) * 2.5;
        float innerHalo = exp(-r * 13.0 / breath) * 0.48;
        float outerAura = exp(-r * 4.2) * 0.14 * smoothstep(1.0, 0.35, r);

        float hSpike = exp(-abs(p.y) * 215.0) * exp(-abs(p.x) * (2.4 / breath)) * 2.0;
        float vSpike = exp(-abs(p.x) * 215.0) * exp(-abs(p.y) * (2.8 / breath)) * 1.9;

        float c45 = 0.70710678;
        vec2 d1 = vec2(p.x * c45 - p.y * c45, p.x * c45 + p.y * c45);
        float diagA = exp(-abs(d1.y) * 240.0) * exp(-abs(d1.x) * (5.0 / breath)) * 1.28;
        float diagB = exp(-abs(d1.x) * 240.0) * exp(-abs(d1.y) * (5.0 / breath)) * 1.28;

        float total = (core + innerHalo + outerAura + hSpike + vSpike + diagA + diagB)
                    * smoothstep(1.0, 0.65, r);

        vec3 warmWhite = vec3(1.0, 0.97, 0.90);
        vec3 iceAccent = vec3(0.84, 0.94, 1.0);
        vec3 col = mix(iceAccent, warmWhite, clamp(core + innerHalo * 1.4, 0.0, 1.0));

        float alpha = clamp(total * uAlpha, 0.0, 1.0);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(col * (1.08 + uBurstBoost * 0.78), alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), starUniforms);

  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.position.set(0, CFG.treeBaseY + H + 0.25, 0);
  starMesh.renderOrder = 6;
  scene.add(starMesh);

  // 锐利细洁晶体光环冲击波（纤细清透不过曝，避免遮挡树顶烟花绽放）
  const shockRingUniforms = {
    uAlpha: { value: 0 },
    uInnerFade: { value: 0 }
  };
  const shockRingGeo = new THREE.PlaneGeometry(13.0, 13.0);
  const shockRingMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: shockRingUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv - 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      uniform float uInnerFade;
      varying vec2 vUv;
      void main() {
        float r = length(vUv * 2.0);
        float ringR = mix(0.10, 0.90, uInnerFade);
        float dist = abs(r - ringR);
        float coreRing = exp(-dist * 96.0) * 0.92;
        float glowRing = exp(-dist * 26.0) * 0.16;
        float mask = smoothstep(1.0, 0.84, r);
        float a = (coreRing + glowRing) * mask * uAlpha;
        if (a < 0.003) discard;
        vec3 col = mix(vec3(0.78, 0.92, 1.0), vec3(1.0, 0.98, 0.92), clamp(coreRing, 0.0, 1.0));
        gl_FragColor = vec4(col * 0.95, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  }), shockRingUniforms);

  const shockRingMesh = new THREE.Mesh(shockRingGeo, shockRingMat);
  shockRingMesh.position.set(0, CFG.treeBaseY + H + 0.25, 0);
  shockRingMesh.rotation.set(Math.PI * 0.42, 0, -0.15);
  shockRingMesh.renderOrder = 6;
  scene.add(shockRingMesh);

  return {
    orbMesh,
    orbFlareUniforms,
    stage1Curve,
    stage1LineUniforms,
    emitStage1Dust,
    updateStage1Dust,
    dustLife,
    dustGeo,
    upperRingPoints,
    upperRingUniforms,
    vortexMistUniforms,
    pillarUniforms,
    sweepWaveUniforms,
    starUniforms,
    shockRingUniforms
  };
}
