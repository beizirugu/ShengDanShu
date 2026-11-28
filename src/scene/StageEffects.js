import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 阶段 1–4 精准编排特效（对标参考视频 00:00 – 00:08 逐帧视觉）：
 * 1) 阶段 1 (0.0s–2.8s): 耀眼白色光球 + 水平冰蓝变形镜头炫光 + 连续光滑白光螺旋轨迹 + 抖落星尘
 * 2) 阶段 2 (2.8s–4.8s): 巨型高空 3D 白色粒子星环 + 底部庞大乳白银河星云雾团与镜面反光
 * 3) 阶段 3 (4.8s–7.2s): 冰蓝幽灵光柱升腾
 * 4) 阶段 4 (8.0s–9.0s): 树顶璀璨衍射圣诞大星（十字 + 45° 六/八芒射线）+ 倾斜实体白色冲击波光环
 */
export function createStageEffects(scene, sharedUniforms, textures) {
  const H = CFG.treeHeight;
  const R = CFG.treeBaseRadius;

  // ==========================================================
  // 1. 阶段 1：能量光球 + 水平冰蓝变形镜头炫光 (Anamorphic Flare)
  // ==========================================================
  const orbFlareUniforms = {
    uTime: sharedUniforms.uTime,
    uAlpha: { value: 0 },
    uFlareAlpha: { value: 0 },
    uOrbScale: { value: 1.0 }
  };

  const orbGeo = new THREE.PlaneGeometry(28.0, 5.4);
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
        vec2 cp = vec2(p.x * (28.0 / 5.4), p.y) / max(0.2, uOrbScale);
        float r = length(cp);

        float pulse = 1.0 + 0.12 * sin(uTime * 11.0);
        float core = exp(-r * 5.8 / pulse) * 2.4;
        float halo = exp(-r * 1.9 / pulse) * 0.78;

        // 贯穿视野的锐利水平冰蓝变形炫光（左右两端柔和淡出至 0，避免平面边缘裁切）
        float hEdge = smoothstep(1.0, 0.58, abs(p.x));
        float streakCore = exp(-abs(p.y) * 42.0) * exp(-abs(p.x) * 2.8) * hEdge * uFlareAlpha * 1.65;
        float streakGlow = exp(-abs(p.y) * 11.0) * exp(-abs(p.x) * 1.9) * hEdge * uFlareAlpha * 0.55;

        vec3 white   = vec3(1.0, 0.99, 0.96);
        vec3 iceBlue = vec3(0.42, 0.80, 1.0);

        vec3 col = white * (core + halo) + iceBlue * (streakCore + streakGlow);
        float a = clamp((core + halo + streakCore + streakGlow) * uAlpha, 0.0, 1.0);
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
  // 2. 阶段 1：丝滑连续白色螺旋轨迹光丝 (TubeGeometry 曲线)
  // ==========================================================
  const curvePts = [];
  const curveSamples = 180;
  for (let i = 0; i <= curveSamples; i++) {
    const t = i / curveSamples;
    const y = CFG.treeBaseY + 0.35 + t * (H - 0.1);
    const r = R * (1.0 - t * 0.95) * 0.92;
    const ang = t * CFG.stage1Turns * Math.PI * 2;
    curvePts.push(new THREE.Vector3(r * Math.cos(ang), y, r * Math.sin(ang)));
  }
  const stage1Curve = new THREE.CatmullRomCurve3(curvePts);
  const stage1TubeGeo = new THREE.TubeGeometry(stage1Curve, 420, 0.055, 6, false);

  const stage1LineUniforms = {
    uHead: { value: 0 },
    uAlpha: { value: 0 }
  };
  const stage1LineMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: stage1LineUniforms,
    vertexShader: `
      varying float vU;
      void main() {
        vU = uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uHead;
      uniform float uAlpha;
      varying float vU;
      void main() {
        if (vU > uHead) discard;
        float behind = uHead - vU;
        // 连续白光光丝：前端高亮纯白，尾端柔和淡出（还原视频 00:01-00:02）
        float fade = smoothstep(0.92, 0.0, behind);
        float headFlare = exp(-behind * 18.0);
        vec3 col = mix(vec3(0.75, 0.90, 1.0), vec3(1.0), clamp(fade + headFlare, 0.0, 1.0));
        float a = (0.28 + 0.72 * fade + 0.5 * headFlare) * uAlpha;
        gl_FragColor = vec4(col * 1.4, a);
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
  // 3. 阶段 1：光球轨迹抖落飘散星尘粒子池 (1600 细腻微粒)
  // ==========================================================
  const dustCount = 1600;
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
    dustSizes[i] = rnd(0.18, 0.48);
    const ice = rnd(0, 1) > 0.42;
    dustCols[i * 3]     = ice ? 0.68 : 1.0;
    dustCols[i * 3 + 1] = ice ? 0.88 : 0.98;
    dustCols[i * 3 + 2] = 1.0;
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
        gl_PointSize = aSize * (0.4 + 0.6 * aLife) * uPixelRatio * (64.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying float vLife;
      varying vec3 vColor;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * vLife * 0.90;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor * 1.4, a);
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

  function emitStage1Dust(x, y, z, count = 6) {
    for (let k = 0; k < count; k++) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % dustCount;
      dustPos[i * 3]     = x + rnd(-0.22, 0.22);
      dustPos[i * 3 + 1] = y + rnd(-0.22, 0.22);
      dustPos[i * 3 + 2] = z + rnd(-0.22, 0.22);
      dustVel[i].x = rnd(-1.4, 1.4);
      dustVel[i].y = rnd(-1.6, 0.35);
      dustVel[i].z = rnd(-1.4, 1.4);
      dustLife[i] = 1.0;
    }
  }

  function updateStage1Dust(dt) {
    for (let i = 0; i < dustCount; i++) {
      if (dustLife[i] > 0) {
        dustLife[i] = Math.max(0, dustLife[i] - dt * 0.56);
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
  // 4. 阶段 2：巨型高空 3D 白色粒子星环（对标视频 00:03）
  // ==========================================================
  const upperN = CFG.upperRingParticles;
  const upperPos = new Float32Array(upperN * 3);
  const upperSizes = new Float32Array(upperN);
  const upperPhases = new Float32Array(upperN);
  for (let i = 0; i < upperN; i++) {
    const a = rnd(0, Math.PI * 2);
    // 径向与高度采用近似高斯分布，消除环边缘生硬矩形切边
    const radialSpread = (rnd(-1, 1) + rnd(-1, 1)) * 0.085;
    const rBand = 1.0 + radialSpread;
    const yBand = (rnd(-1, 1) + rnd(-1, 1)) * 0.48;
    upperPos[i * 3]     = Math.cos(a) * rBand;
    upperPos[i * 3 + 1] = yBand;
    upperPos[i * 3 + 2] = Math.sin(a) * rBand;
    upperSizes[i] = rnd(0.20, 0.52);
    upperPhases[i] = rnd(0, Math.PI * 2);
  }
  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute('position', new THREE.BufferAttribute(upperPos, 3));
  upperGeo.setAttribute('aSize', new THREE.BufferAttribute(upperSizes, 1));
  upperGeo.setAttribute('aPhase', new THREE.BufferAttribute(upperPhases, 1));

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
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uScale;
      varying float vBright;
      void main() {
        vBright = 0.65 + 0.35 * sin(uTime * 4.5 + aPhase);
        vec3 p = vec3(position.x * uScale, position.y, position.z * uScale);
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
        gl_FragColor = vec4(vec3(0.92, 0.96, 1.0) * 1.45, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), upperRingUniforms);

  const upperRingPoints = new THREE.Points(upperGeo, upperMat);
  upperRingPoints.position.set(0, CFG.treeBaseY + H * 0.60, 0);
  // 0.28 rad 前倾角确保在透视相机下展开为清晰的 3D 立体椭圆星环（对标视频 00:03）
  upperRingPoints.rotation.x = 0.28;
  upperRingPoints.frustumCulled = false;
  upperRingPoints.renderOrder = 5;
  scene.add(upperRingPoints);

  // ==========================================================
  // 5. 阶段 2：底部庞大银河星云漩涡体积雾团 + 镜面反光 (对标 00:03-00:04)
  // ==========================================================
  const mistN = CFG.vortexMistPuffs;
  const mistPos = new Float32Array(mistN * 3);
  const mistSizes = new Float32Array(mistN);
  const mistPhases = new Float32Array(mistN);
  for (let i = 0; i < mistN; i++) {
    const arm = i % 5;
    const rad = 0.4 + Math.pow(rnd(0, 1), 1.15) * 14.2;
    const ang = (arm / 5) * Math.PI * 2 + rad * 0.46 + rnd(-0.72, 0.72);
    mistPos[i * 3]     = rad * Math.cos(ang);
    mistPos[i * 3 + 1] = CFG.treeBaseY + 0.50 + (1.0 - clamp01(rad / 14.5)) * 1.75 + rnd(-0.55, 0.55);
    mistPos[i * 3 + 2] = rad * Math.sin(ang);
    mistSizes[i] = rnd(3.2, 6.8);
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
        uIsReflection: { value: isReflection ? 1.0 : 0.0 }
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
        varying float vBright;
        varying float vRefl;
        void main() {
          float c = cos(uSpin);
          float s = sin(uSpin);
          vec3 p = position;
          p.xz = mat2(c, -s, s, c) * (p.xz * uScale);
          p.y += sin(uTime * 2.5 + aPhase) * 0.25;
          float rNorm = length(position.xz) / 14.5;
          vBright = (0.72 + 0.28 * sin(uTime * 3.0 + aPhase)) * smoothstep(1.05, 0.45, rNorm);
          vRefl = 1.0;
          if (uIsReflection > 0.5) {
            p.y = uGroundY - (p.y - uGroundY);
            float d = max(0.0, uGroundY - p.y);
            p.x += sin(p.z * 1.8 + uTime * 2.0) * 0.14;
            vRefl = step(p.y, uGroundY + 0.05) * exp(-d * 0.35) * 0.36;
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
          float a = t.a * uAlpha * vBright * vRefl * 0.105;
          if (a < 0.002) discard;
          gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), a);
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
  // 6. 阶段 3：冰蓝幽灵光柱/锥体升腾 (对标视频 00:05)
  // ==========================================================
  const pCount = CFG.pillarParticles;
  const pPos = new Float32Array(pCount * 3);
  const pTargetY = new Float32Array(pCount);
  const pSizes = new Float32Array(pCount);
  const pPhases = new Float32Array(pCount);
  for (let i = 0; i < pCount; i++) {
    const hFrac = rnd(0, 1);
    const r = R * (1.0 - hFrac * 0.88) * 0.56 * Math.sqrt(rnd(0, 1));
    const a = rnd(0, Math.PI * 2);
    pPos[i * 3]     = r * Math.cos(a);
    pPos[i * 3 + 1] = CFG.treeBaseY + 0.2;
    pPos[i * 3 + 2] = r * Math.sin(a);
    pTargetY[i] = CFG.treeBaseY + hFrac * H;
    pSizes[i] = rnd(0.55, 1.45);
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
        float swirl = uTime * 0.75 + aPhase;
        p.xz = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * p.xz;
        vBright = 0.65 + 0.35 * sin(uTime * 3.0 + aPhase);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (82.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uAlpha;
      varying float vBright;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * uAlpha * vBright * 0.24;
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
  // 7. 阶段 4：树顶璀璨圣诞大星 + 倾斜实体白色冲击波光环（对标视频 00:08）
  // ==========================================================
  const starUniforms = {
    uTime: sharedUniforms.uTime,
    uAlpha: { value: 0 },
    uBurstBoost: { value: 0 }
  };

  const starGeo = new THREE.PlaneGeometry(9.6, 9.6);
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
        float breath = 1.0 + 0.11 * sin(uTime * 2.8) + uBurstBoost * 0.72;

        float core = exp(-r * 34.0 / breath) * 2.4;
        float innerHalo = exp(-r * 12.5 / breath) * 0.48;
        float outerAura = exp(-r * 4.0) * 0.15 * smoothstep(1.0, 0.35, r);

        // 水平与垂直锐利主衍射射线
        float hSpike = exp(-abs(p.y) * 210.0) * exp(-abs(p.x) * (2.5 / breath)) * 1.95;
        float vSpike = exp(-abs(p.x) * 210.0) * exp(-abs(p.y) * (2.9 / breath)) * 1.85;

        // 清晰鲜明的 45° 斜向次级衍射射线（还原视频 00:08-00:12）
        float c45 = 0.70710678;
        vec2 d1 = vec2(p.x * c45 - p.y * c45, p.x * c45 + p.y * c45);
        float diagA = exp(-abs(d1.y) * 235.0) * exp(-abs(d1.x) * (5.2 / breath)) * 1.25;
        float diagB = exp(-abs(d1.x) * 235.0) * exp(-abs(d1.y) * (5.2 / breath)) * 1.25;

        float total = (core + innerHalo + outerAura + hSpike + vSpike + diagA + diagB)
                    * smoothstep(1.0, 0.65, r);

        vec3 warmWhite = vec3(1.0, 0.97, 0.90);
        vec3 iceAccent = vec3(0.84, 0.94, 1.0);
        vec3 col = mix(iceAccent, warmWhite, clamp(core + innerHalo * 1.4, 0.0, 1.0));

        float alpha = clamp(total * uAlpha, 0.0, 1.0);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(col * (1.08 + uBurstBoost * 0.75), alpha);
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

  // 实体发光椭圆冲击波环（直接复刻视频 00:08 中围绕星冠展开的明亮倾斜白色光环）
  const shockRingUniforms = {
    uAlpha: { value: 0 },
    uInnerFade: { value: 0 }
  };
  const shockRingGeo = new THREE.PlaneGeometry(16.0, 16.0);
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
        float r = length(vUv * 2.0); // 0 .. 1
        float ringR = mix(0.14, 0.88, uInnerFade);
        float dist = abs(r - ringR);
        float coreRing = exp(-dist * 34.0) * 2.15;
        float glowRing = exp(-dist * 10.0) * 0.65;
        float mask = smoothstep(1.0, 0.84, r);
        float a = (coreRing + glowRing) * mask * uAlpha;
        if (a < 0.003) discard;
        vec3 col = mix(vec3(0.84, 0.95, 1.0), vec3(1.0), clamp(coreRing, 0.0, 1.0));
        gl_FragColor = vec4(col * 1.55, a);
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
    starUniforms,
    shockRingUniforms
  };
}
