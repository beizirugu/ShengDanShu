import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 阶段 1–4 特效引擎（精准对应视觉需求）：
 * 1) 阶段 1 (0–2.7s): 光球 + 水平冰蓝炫光 + 弯曲螺旋星轨 + 更丰润向下散落的拖尾粒子 (~+5% 密度与留存)
 * 2) 阶段 2 (2.7–4.9s):
 *    - 画面上方：纯净丝滑、纯白不带粒子的 3D 光环扩展后消散（与后续阶段完全解耦）
 *    - 画面中下：可见内侧壁的 3D 镂空立体旋转圆柱漩涡（前透视后内壁 + 圆柱粒子云壁），绝非扁平椭圆盘
 * 3) 阶段 3 (4.9–12.6s): 冰蓝幽灵光柱 -> 从容聚树 -> 自下而上点亮扫描环
 * 4) 阶段 4 (12.4–14.5s): 树顶两圈齐发的同心扩散冲击光环波（一圈圈扩散，无乱炸线团）+ 璀璨星冠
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
  // 3. 阶段 1：光球下方拖尾散落微粒池（3,200 颗微粒，丰润垂落星尘拖尾）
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

  function emitStage1Dust(x, y, z, count = 20, spread = 0.28) {
    for (let k = 0; k < count; k++) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % dustCount;
      // 集中在小球正下方与微后方垂落出小束灵动星尘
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
  // 4. 阶段 2 上方：纯净丝滑白色空间光环（不带粒子颗粒！穿过即散，与后续无关）
  // ==========================================================
  const upperRingUniforms = {
    uScale: { value: 1.0 },
    uAlpha: { value: 0 }
  };
  const upperRingGeo = new THREE.PlaneGeometry(2.2, 2.2);
  const upperRingMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: upperRingUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv - 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        float r = length(vUv * 2.0); // 0..1 归一化半径
        float ringR = 0.88;
        float dist = abs(r - ringR);
        // 纤细纯净的丝滑纯白空间光环，无粒子也不过曝变粗
        float core = exp(-dist * 170.0) * 1.05;
        float glow = exp(-dist * 45.0) * 0.20;
        float outerCut = smoothstep(1.0, 0.90, r);
        float a = (core + glow) * outerCut * uAlpha;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vec3(0.98, 0.99, 1.0) * (1.02 + core * 0.15), a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  }), upperRingUniforms);

  const upperCleanRingMesh = new THREE.Mesh(upperRingGeo, upperRingMat);
  upperCleanRingMesh.position.set(0, CFG.treeBaseY + H * 0.72, 0);
  upperCleanRingMesh.rotation.set(Math.PI * 0.38, 0, 0);
  upperCleanRingMesh.renderOrder = 5;
  scene.add(upperCleanRingMesh);

  // ==========================================================
  // 5. 阶段 2 中下方：真正 3D 镂空圆柱漩涡壁（双面渲染看清凹面内侧，绝非平面椭圆！）
  // ==========================================================
  const cylHeight = 9.4;
  const cylWallGeo = new THREE.CylinderGeometry(16.2, 14.4, cylHeight, 96, 20, true);
  cylWallGeo.translate(0, cylHeight * 0.5 - 0.1, 0);

  const vortexCylUniforms = {
    uTime: sharedUniforms.uTime,
    uScale: { value: 1.0 },
    uSpin: { value: 0 },
    uAlpha: { value: 0 }
  };

  const cylWallMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: vortexCylUniforms,
    vertexShader: `
      uniform float uTime;
      uniform float uScale;
      uniform float uSpin;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec3 p = position;
        float angle = atan(p.z, p.x) + uSpin * 0.65;
        float rad = length(p.xz) * uScale * (1.0 + 0.022 * sin(uv.y * 5.0 - uTime * 3.0));
        p.x = rad * cos(angle);
        p.z = rad * sin(angle);
        p.y = position.y * (0.45 + 0.55 * clamp(uScale, 0.2, 1.0));

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vViewDir = normalize(cameraPosition - wp.xyz);
        vec3 nRot = vec3(cos(angle), normal.y, sin(angle));
        vWorldNormal = normalize(nRot);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSpin;
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // 螺旋斜纹与圆柱壁旋转云丝（清晰展现柱壁绕转透视感）
        float uWrap = vUv.x * 6.0 - uSpin * 0.45 + vUv.y * 1.4;
        float n1 = vnoise(vec2(uWrap * 2.5, vUv.y * 5.0 - uTime * 0.8));
        float n2 = vnoise(vec2(uWrap * 5.5 + 1.3, vUv.y * 9.0 + uTime * 1.1));
        float streaks = pow(n1 * 0.65 + n2 * 0.35, 1.35);

        // 上下口柔羽化 + 顶部敞口圆柱沿轻微亮环，凸显立体三维中空圆柱边缘
        float vMask = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float topRim = exp(-pow((vUv.y - 0.85) * 9.0, 2.0)) * 0.65;
        // 左右圆柱侧壁菲涅耳亮边，凸显立体的圆筒柱面弯曲感
        float ndv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
        float sideRim = pow(1.0 - clamp(ndv, 0.0, 1.0), 1.65);

        // 重点：背对相机的一侧即“圆柱体内部凹面侧壁” (!gl_FrontFacing)，
        // 前面半透明让视线穿透进去，直接清晰看见绚亮螺旋流转的圆柱内侧！
        float isInsideWall = gl_FrontFacing ? 0.44 : 1.08;
        vec3 outerCol = vec3(0.84, 0.93, 1.0);
        vec3 innerCol = vec3(0.92, 0.97, 1.0); // 内侧略微更透亮冷白
        vec3 col = mix(outerCol, innerCol, gl_FrontFacing ? 0.0 : 1.0);

        float density = (0.36 + 0.64 * streaks + topRim) * (0.42 + 0.68 * sideRim);
        float a = density * vMask * isInsideWall * uAlpha * 0.60;
        if (a < 0.004) discard;
        gl_FragColor = vec4(col * 1.18, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  }), vortexCylUniforms);

  const vortexCylinderMesh = new THREE.Mesh(cylWallGeo, cylWallMat);
  vortexCylinderMesh.position.set(0, CFG.groundY, 0);
  vortexCylinderMesh.renderOrder = 3;
  scene.add(vortexCylinderMesh);

  // 圆柱漩涡壁雾团云（沿中空高圆柱壁排列，不再压扁在地板上）
  const mistN = CFG.vortexMistPuffs;
  const mistPos = new Float32Array(mistN * 3);
  const mistSizes = new Float32Array(mistN);
  const mistPhases = new Float32Array(mistN);
  for (let i = 0; i < mistN; i++) {
    const hFrac = rnd(0, 1);
    const rad = rnd(11.0, 17.5) * (0.85 + 0.25 * hFrac);
    const ang = rnd(0, Math.PI * 2);
    mistPos[i * 3]     = rad * Math.cos(ang);
    mistPos[i * 3 + 1] = CFG.groundY + 0.4 + hFrac * 8.2;
    mistPos[i * 3 + 2] = rad * Math.sin(ang);
    mistSizes[i] = rnd(2.8, 5.8);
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
          p.y = uGroundY + (position.y - uGroundY) * (0.4 + 0.6 * clamp(uScale, 0.2, 1.0));
          p.y += sin(uTime * 2.5 + aPhase) * 0.25;
          vBright = 0.65 + 0.35 * sin(uTime * 3.0 + aPhase);
          vRefl = 1.0;
          if (uIsReflection > 0.5) {
            p.y = uGroundY - (p.y - uGroundY);
            float d = max(0.0, uGroundY - p.y);
            p.x += sin(p.z * 1.8 + uTime * 2.0) * 0.16;
            vRefl = step(p.y, uGroundY + 0.05) * exp(-d * 0.32) * 0.42;
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * uPixelRatio * (120.0 / max(1.0, -mv.z));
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
          float a = t.a * uAlpha * vBright * vRefl * 0.09;
          if (a < 0.002) discard;
          gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * 1.15, a);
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
  // 6. 阶段 3a：冰蓝幽灵光柱/锥体升腾聚树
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
  // 8. 阶段 4：树顶璀璨圣诞大星 + 两圈同心齐发扩散波纹光环（无炸开颗粒乱飞）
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

  // 两圈同心一起爆炸扩散的清透冲击波光环（一圈圈向四周扩散）
  const shockRingUniforms = {
    uAlpha: { value: 0 },
    uInnerFade: { value: 0 } // 0 -> 1 驱动双同心环一起由星核向四周极速优雅扩开
  };
  const shockRingGeo = new THREE.PlaneGeometry(34.0, 34.0);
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
        float r = length(vUv * 2.0); // 0..1

        // 第一圈（外前锋主环）与第二圈（内滞后副环）一前一后、双圈齐发扩散
        float r1 = mix(0.04, 0.94, uInnerFade);
        float r2 = mix(0.02, 0.72, uInnerFade);

        float d1 = abs(r - r1);
        float d2 = abs(r - r2);

        // 纤细轻灵的双同心光波环（清晰看到两圈一起扩张而不过曝成粗灯管）
        float ring1 = exp(-d1 * 185.0) * 1.10 + exp(-d1 * 48.0) * 0.18;
        float ring2 = (exp(-d2 * 210.0) * 0.96 + exp(-d2 * 56.0) * 0.15) * smoothstep(0.05, 0.22, uInnerFade);

        float mask = smoothstep(1.0, 0.85, r);
        float a = (ring1 + ring2) * mask * uAlpha;
        if (a < 0.003) discard;

        vec3 colOuter = mix(vec3(0.80, 0.94, 1.0), vec3(1.0, 0.98, 0.92), clamp(ring1 * 0.7, 0.0, 1.0));
        vec3 colInner = mix(vec3(1.0, 0.88, 0.94), vec3(1.0, 0.96, 0.82), clamp(ring2 * 0.7, 0.0, 1.0));
        vec3 col = colOuter * ring1 + colInner * ring2;
        gl_FragColor = vec4(col * 0.92 / max(0.001, ring1 + ring2), a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  }), shockRingUniforms);

  const shockRingMesh = new THREE.Mesh(shockRingGeo, shockRingMat);
  shockRingMesh.position.set(0, CFG.treeBaseY + H + 0.25, 0);
  shockRingMesh.rotation.set(Math.PI * 0.40, 0, -0.06);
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
    upperCleanRingMesh,
    upperRingUniforms,
    vortexCylinderMesh,
    vortexCylUniforms,
    vortexMistUniforms,
    pillarUniforms,
    sweepWaveUniforms,
    starUniforms,
    shockRingUniforms
  };
}
