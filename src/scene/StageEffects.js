import * as THREE from 'three';
import { CFG, rnd, bindSharedUniforms } from '../config.js';

/**
 * 阶段 1–4 纯 3D 粒子特效引擎：
 * 1) 阶段 1 (0–2.7s): 光球 + 水平冰蓝炫光 + 弯曲螺旋星轨 + 丰润向下垂落拖尾粒子
 * 2) 阶段 2 (2.7–4.9s):
 *    - 画面上方：纯 3D 粒子水平光环 (rotation.x = 0.16 扁平俯视环)，初发凝如纯白纤环，扩开渐化满天散星后退场
 *    - 画面中下：回滚纯颗粒星尘主宰的 3D 立体螺旋旋涡（绝无死白墙/白缸感，微光底雾仅 0.028 烘托纵深）
 * 3) 阶段 3 (4.9–12.5s): 慢汇树 -> 自下而上点亮扫掠星环
 * 4) 阶段 4 (12.4–14.5s): 树顶两圈同心扩散波纹粒子环 — 初发紧簇如双圆环，扩散途中渐散为晶莹 3D 颗粒星雨！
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
  // 2. 阶段 1：自然弯曲的白色螺旋光丝
  // ==========================================================
  const curvePts = [];
  const curveSamples = 200;
  for (let i = 0; i <= curveSamples; i++) {
    const t = i / curveSamples;
    const y = CFG.treeBaseY + 0.25 + t * (H + 0.05) + Math.sin(t * Math.PI * 5.0) * 0.22 * (1.0 - t);
    const waveR = 1.0 + 0.09 * Math.sin(t * Math.PI * 6.0);
    const r = Math.max(0.06, R * (1.0 - Math.pow(t, 0.92) * 0.95) * 0.94 * waveR);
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
  // 3. 阶段 1：光球下方拖尾散落微粒池（3,200 颗微粒）
  // ==========================================================
  const dustCount = 3200;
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
    dustSizes[i] = rnd(0.20, 0.50);
    const ice = rnd(0, 1) > 0.38;
    dustCols[i * 3]     = ice ? 0.72 : 1.0;
    dustCols[i * 3 + 1] = ice ? 0.90 : 0.95;
    dustCols[i * 3 + 2] = ice ? 1.0  : 0.86;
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
        gl_PointSize = aSize * (0.45 + 0.55 * aLife) * uPixelRatio * (68.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying float vLife;
      varying vec3 vColor;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * vLife * 0.94;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor * 1.45, a);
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

  function emitStage1Dust(x, y, z, count = 22, spread = 0.30) {
    for (let k = 0; k < count; k++) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % dustCount;
      dustPos[i * 3]     = x + rnd(-spread, spread);
      dustPos[i * 3 + 1] = y - rnd(0.05, spread * 1.35);
      dustPos[i * 3 + 2] = z + rnd(-spread, spread);
      dustVel[i].x = rnd(-1.1, 1.1);
      dustVel[i].y = rnd(-1.95, 0.25);
      dustVel[i].z = rnd(-1.1, 1.1);
      dustLife[i] = 1.0;
    }
  }

  function updateStage1Dust(dt) {
    for (let i = 0; i < dustCount; i++) {
      if (dustLife[i] > 0) {
        dustLife[i] = Math.max(0, dustLife[i] - dt * 0.44);
        dustVel[i].y -= dt * 1.15;
        dustPos[i * 3]     += dustVel[i].x * dt;
        dustPos[i * 3 + 1] += dustVel[i].y * dt;
        dustPos[i * 3 + 2] += dustVel[i].z * dt;
      }
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.aLife.needsUpdate = true;
  }

  // ==========================================================
  // 4. 阶段 2 上方：水平广角 3D 白色光环粒子（初发凝如纯白纤环 -> 扩开化作繁星微散后消失，不再抢镜后续）
  // ==========================================================
  const upperN = CFG.upperRingParticles;
  const upperPos = new Float32Array(upperN * 3);
  const upperDisp = new Float32Array(upperN * 3);
  const upperSizes = new Float32Array(upperN);
  const upperPhases = new Float32Array(upperN);
  for (let i = 0; i < upperN; i++) {
    const a = (i / upperN) * Math.PI * 2 + rnd(-0.02, 0.02);
    // 紧密初始圆环坐标 (r≈1.0, y≈0)
    upperPos[i * 3]     = Math.cos(a) * (1.0 + rnd(-0.008, 0.008));
    upperPos[i * 3 + 1] = rnd(-0.04, 0.04);
    upperPos[i * 3 + 2] = Math.sin(a) * (1.0 + rnd(-0.008, 0.008));

    // 展开后的粒子散开三维矢量（使之从洁白圆环渐显现出粒子颗粒本质）
    const dAng = a + rnd(-0.35, 0.35);
    const dRad = rnd(-2.8, 3.2);
    upperDisp[i * 3]     = Math.cos(dAng) * dRad;
    upperDisp[i * 3 + 1] = rnd(-1.4, 1.4);
    upperDisp[i * 3 + 2] = Math.sin(dAng) * dRad;

    upperSizes[i] = rnd(0.18, 0.44);
    upperPhases[i] = rnd(0, Math.PI * 2);
  }
  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute('position', new THREE.BufferAttribute(upperPos, 3));
  upperGeo.setAttribute('aDisperseVec', new THREE.BufferAttribute(upperDisp, 3));
  upperGeo.setAttribute('aSize', new THREE.BufferAttribute(upperSizes, 1));
  upperGeo.setAttribute('aPhase', new THREE.BufferAttribute(upperPhases, 1));

  const upperRingUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uScale: { value: 1.0 },
    uDisperse: { value: 0 },
    uAlpha: { value: 0 }
  };
  const upperMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      ...upperRingUniforms,
      uTex: { value: textures.glow }
    },
    vertexShader: `
      attribute vec3 aDisperseVec;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uScale;
      uniform float uDisperse;
      varying float vBright;
      void main() {
        vBright = mix(0.95, 0.55 + 0.45 * sin(uTime * 5.2 + aPhase), uDisperse);
        vec3 p = vec3(position.x * uScale, position.y, position.z * uScale);
        p += aDisperseVec * uDisperse;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * mix(0.85, 1.05, uDisperse) * uPixelRatio * (68.0 / max(1.0, -mv.z));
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
        gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * 1.35, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), upperRingUniforms);

  // 水平方向微俯仰（rotation.x = 0.16 扁平宽幅椭圆透视，绝非竖立圆环！）
  const upperRingPoints = new THREE.Points(upperGeo, upperMat);
  upperRingPoints.position.set(0, CFG.treeBaseY + H * 0.65, 0);
  upperRingPoints.rotation.x = 0.16;
  upperRingPoints.frustumCulled = false;
  upperRingPoints.renderOrder = 5;
  scene.add(upperRingPoints);

  // ==========================================================
  // 5. 阶段 2 底部漩涡微雾（极克制清透仅 0.028 透度衬托粒子星流，绝无死白墙）
  // ==========================================================
  const mistN = CFG.vortexMistPuffs;
  const mistPos = new Float32Array(mistN * 3);
  const mistSizes = new Float32Array(mistN);
  const mistPhases = new Float32Array(mistN);
  const maxExpR = CFG.explosionRadius;
  for (let i = 0; i < mistN; i++) {
    const hCyl = rnd(0, 1);
    const rad = rnd(6.0, maxExpR * 0.85);
    const ang = rnd(0, Math.PI * 2);
    mistPos[i * 3]     = rad * Math.cos(ang);
    mistPos[i * 3 + 1] = CFG.groundY + 0.35 + hCyl * 4.2;
    mistPos[i * 3 + 2] = rad * Math.sin(ang);
    mistSizes[i] = rnd(2.2, 4.4);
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
          p.y = uGroundY + (position.y - uGroundY) * (0.35 + 0.65 * clamp(uScale, 0.2, 1.0));
          p.y += sin(uTime * 2.5 + aPhase) * 0.22;
          vBright = 0.65 + 0.35 * sin(uTime * 3.0 + aPhase);
          vRefl = 1.0;
          if (uIsReflection > 0.5) {
            p.y = uGroundY - (p.y - uGroundY);
            float d = max(0.0, uGroundY - p.y);
            p.x += sin(p.z * 1.8 + uTime * 2.0) * 0.16;
            vRefl = step(p.y, uGroundY + 0.05) * exp(-d * 0.34) * 0.35;
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * uPixelRatio * (110.0 / max(1.0, -mv.z));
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
          // 保持极轻清透微雾（0.028），让主角回归一粒粒晶莹星尘
          float a = t.a * uAlpha * vBright * vRefl * 0.028;
          if (a < 0.002) discard;
          gl_FragColor = vec4(vec3(0.88, 0.94, 1.0), a);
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
  // 6. 阶段 3a：冰蓝幽灵光柱升腾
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
  // 7. 阶段 3b：自下而上缓慢点亮时的上升星芒扫掠光环
  // ==========================================================
  const sweepN = 1800;
  const swAng = new Float32Array(sweepN);
  const swRadOff = new Float32Array(sweepN);
  const swYOff = new Float32Array(sweepN);
  const swSizes = new Float32Array(sweepN);
  const swDummy = new Float32Array(sweepN * 3);
  for (let i = 0; i < sweepN; i++) {
    swAng[i] = rnd(0, Math.PI * 2);
    swRadOff[i] = rnd(0.84, 1.14);
    swYOff[i] = rnd(-0.65, 0.55);
    swSizes[i] = rnd(0.24, 0.56);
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
        float curR = uRadius * (1.0 - pow(t, 0.89) * 0.90) * aRadOff + 0.14;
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
  // 8. 阶段 4：树顶璀璨圣诞星 + 两圈同心纯 3D 粒子扩散环
  //    (初发紧簇如双圆环 -> 扩散过程中逐步散开成绚亮立体粒子的真 3D 效果，非 2D 平面贴片圈！)
  // ==========================================================
  const starUniforms = {
    uTime: sharedUniforms.uTime,
    uAlpha: { value: 0 },
    uBurstBoost: { value: 0 }
  };

  const starGeo = new THREE.PlaneGeometry(10.5, 10.5);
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
        gl_FragColor = vec4(col * (1.08 + uBurstBoost * 0.68), alpha);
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

  // 两圈 3D 粒子扩开散星环
  const dcN = CFG.dualCrownParticles;
  const dcPos = new Float32Array(dcN * 3);
  const dcScatter = new Float32Array(dcN * 3);
  const dcRingIdx = new Float32Array(dcN); // 0=外环, 1=内环
  const dcSizes = new Float32Array(dcN);
  const dcCols = new Float32Array(dcN * 3);
  const dcPhases = new Float32Array(dcN);

  const dcColOut1 = new THREE.Color('#ffffff');
  const dcColOut2 = new THREE.Color('#a8e2ff');
  const dcColIn1  = new THREE.Color('#ffe9a6');
  const dcColIn2  = new THREE.Color('#ffc4df');

  for (let i = 0; i < dcN; i++) {
    const isInner = i % 2 === 1 ? 1.0 : 0.0;
    const ang = rnd(0, Math.PI * 2);
    // 初发时刻几乎全贴合在圆环上，保证开始时一眼像清晰的双圆环
    dcPos[i * 3]     = Math.cos(ang) * (1.0 + rnd(-0.015, 0.015));
    dcPos[i * 3 + 1] = rnd(-0.04, 0.04);
    dcPos[i * 3 + 2] = Math.sin(ang) * (1.0 + rnd(-0.015, 0.015));

    // 随扩张渐散开成真正的三维星星粒子的扰动矢量
    const sAng = ang + rnd(-0.45, 0.45);
    const sRad = rnd(-2.2, 3.4);
    dcScatter[i * 3]     = Math.cos(sAng) * sRad;
    dcScatter[i * 3 + 1] = rnd(-2.4, 2.2);
    dcScatter[i * 3 + 2] = Math.sin(sAng) * sRad;

    dcRingIdx[i] = isInner;
    dcSizes[i] = rnd(0.28, 0.62);
    dcPhases[i] = rnd(0, Math.PI * 2);

    const c = isInner > 0.5
      ? dcColIn1.clone().lerp(dcColIn2, rnd(0, 1))
      : dcColOut1.clone().lerp(dcColOut2, rnd(0, 1));
    dcCols[i * 3] = c.r; dcCols[i * 3 + 1] = c.g; dcCols[i * 3 + 2] = c.b;
  }

  const dcGeo = new THREE.BufferGeometry();
  dcGeo.setAttribute('position', new THREE.BufferAttribute(dcPos, 3));
  dcGeo.setAttribute('aScatter', new THREE.BufferAttribute(dcScatter, 3));
  dcGeo.setAttribute('aRingIdx', new THREE.BufferAttribute(dcRingIdx, 1));
  dcGeo.setAttribute('aSize', new THREE.BufferAttribute(dcSizes, 1));
  dcGeo.setAttribute('aColor', new THREE.BufferAttribute(dcCols, 3));
  dcGeo.setAttribute('aPhase', new THREE.BufferAttribute(dcPhases, 1));

  const dualCrownUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uExpand: { value: 0 },   // 0 -> 1 驱动双圈同时向外扩张
    uDisperse: { value: 0 }, // 0 -> 1 从紧凑圆环逐渐分解散开成满天 3D 粒子
    uAlpha: { value: 0 }
  };

  const dcMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      ...dualCrownUniforms,
      uTex: { value: textures.glow }
    },
    vertexShader: `
      attribute vec3 aScatter;
      attribute float aRingIdx;
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uExpand;
      uniform float uDisperse;
      varying vec3 vColor;
      varying float vBright;
      void main() {
        vColor = aColor;
        vBright = mix(1.0, 0.52 + 0.48 * sin(uTime * 6.5 + aPhase), uDisperse);

        // 两圈一齐扩开：外圈半径 0.8 -> 15.5，内圈半径 0.5 -> 11.2
        float rScale = aRingIdx < 0.5
          ? mix(0.8, 15.5, uExpand)
          : mix(0.5, 11.2, uExpand);

        vec3 p = vec3(position.x * rScale, position.y, position.z * rScale);
        // 扩张越往后，颗粒散裂成真 3D 飞散星尘的幅度越大
        p += aScatter * pow(uDisperse, 1.25);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * mix(0.80, 1.12, uDisperse) * uPixelRatio * (74.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uAlpha;
      varying vec3 vColor;
      varying float vBright;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * uAlpha * vBright;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor * 1.65, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), dualCrownUniforms);

  // 负 X 倾角 (-0.18 rad) 让仰视视角 (~+0.25 rad) 正好与环面形成 ~24° 立体倾角，
  // 清晰看见水平双同心粒子波纹一齐扩散并散作漫天星尘，绝不再切边成横线！
  const dualCrownPoints = new THREE.Points(dcGeo, dcMat);
  dualCrownPoints.position.set(0, CFG.treeBaseY + H + 0.25, 0);
  dualCrownPoints.rotation.x = -0.18;
  dualCrownPoints.frustumCulled = false;
  dualCrownPoints.renderOrder = 6;
  scene.add(dualCrownPoints);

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
    dualCrownPoints,
    dualCrownUniforms
  };
}
