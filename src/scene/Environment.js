import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 创建极夜渐变天穹背景 + 远景冰川雪山剪影 + 星空 + 双层流动翡翠极光 +
 * 真 3D 分层松林群落 + 起伏冰原与冰封镜像湖面
 */
export function createEnvironment(scene, sharedUniforms, textures) {
  // ----------------------------------------------------------
  // 1. 极夜深空渐变天穹（线性空间精确映射 #01040a -> #040d1c -> #0c2240）
  // ----------------------------------------------------------
  const skyGeo = new THREE.PlaneGeometry(420, 240);
  const skyMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uAuroraIntensity: sharedUniforms.uAuroraIntensity,
      uColZenith:  { value: new THREE.Color('#01040a') },
      uColMidSky:  { value: new THREE.Color('#040d1c') },
      uColHorizon: { value: new THREE.Color('#0c2240') },
      uColGround:  { value: new THREE.Color('#020712') }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uAuroraIntensity;
      uniform vec3 uColZenith;
      uniform vec3 uColMidSky;
      uniform vec3 uColHorizon;
      uniform vec3 uColGround;
      varying vec2 vUv;
      void main() {
        float hDist = abs(vUv.y - 0.37);
        float mistBand = exp(-hDist * 8.5);
        vec3 col = mix(uColMidSky, uColZenith, smoothstep(0.37, 0.86, vUv.y));
        col = mix(col, uColHorizon, mistBand * 0.98);
        col = mix(uColGround, col, smoothstep(0.22, 0.38, vUv.y));

        float skyTint = smoothstep(0.45, 0.90, vUv.y) * uAuroraIntensity * 0.010;
        col += vec3(0.02, 0.18, 0.16) * skyTint;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthWrite: false,
    depthTest: false
  }), { uAuroraIntensity: sharedUniforms.uAuroraIntensity });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(0, 8, -130);
  skyMesh.renderOrder = -12;
  scene.add(skyMesh);

  // ----------------------------------------------------------
  // 2. 远景北极雪山剪影山脉（3D 网格层叠增加景深透视）
  // ----------------------------------------------------------
  const mountainMat = new THREE.ShaderMaterial({
    uniforms: {
      uPeakCol: { value: new THREE.Color('#08172c') },
      uBaseCol: { value: new THREE.Color('#0c213e') },
      uRidgeHighlight: { value: new THREE.Color('#183a63') }
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vH;
      void main() {
        vUv = uv;
        vH = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uPeakCol;
      uniform vec3 uBaseCol;
      uniform vec3 uRidgeHighlight;
      varying vec2 vUv;
      varying float vH;
      void main() {
        float t = clamp(vUv.y, 0.0, 1.0);
        vec3 col = mix(uBaseCol, uPeakCol, t);
        col = mix(col, uRidgeHighlight, smoothstep(0.75, 1.0, t) * 0.12);
        float alpha = smoothstep(0.0, 0.22, t) * 0.85;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false
  });

  function buildMountainRange(width, segs, baseH, amp, seedOff, zPos) {
    const shape = new THREE.Shape();
    shape.moveTo(-width * 0.5, 0);
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const x = (f - 0.5) * width;
      const ridge =
        Math.sin(f * 13.0 + seedOff) * 0.45 +
        Math.sin(f * 29.0 + seedOff * 1.7) * 0.25 +
        Math.cos(f * 61.0 + seedOff * 2.3) * 0.12;
      // 中心圣诞树后方山脊略低，两侧雄浑起伏
      const centerDip = 1.0 - 0.35 * Math.exp(-(x * x) / 380.0);
      const y = Math.max(1.2, (baseH + ridge * amp) * centerDip);
      shape.lineTo(x, y);
    }
    shape.lineTo(width * 0.5, 0);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    const mesh = new THREE.Mesh(geo, mountainMat);
    mesh.position.set(0, CFG.groundY - 0.4, zPos);
    mesh.renderOrder = -9;
    scene.add(mesh);
  }
  buildMountainRange(240, 140, 6.2, 4.6, 1.2, -92);
  buildMountainRange(210, 120, 4.2, 3.2, 5.4, -74);

  // ----------------------------------------------------------
  // 3. 微光星海 (1900 异步呼吸星辰)
  // ----------------------------------------------------------
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(CFG.starCount * 3);
  const starSizes = new Float32Array(CFG.starCount);
  const starPhases = new Float32Array(CFG.starCount);
  const starCols = new Float32Array(CFG.starCount * 3);

  for (let i = 0; i < CFG.starCount; i++) {
    const theta = rnd(-Math.PI * 0.48, Math.PI * 0.48);
    const elev = rnd(0.03, 0.88);
    const r = rnd(100, 175);
    const cosE = Math.cos(elev);
    starPos[i * 3]     = r * cosE * Math.sin(theta);
    starPos[i * 3 + 1] = r * Math.sin(elev) + CFG.groundY;
    starPos[i * 3 + 2] = -r * cosE * Math.cos(theta) + 15;

    starSizes[i] = rnd(0.28, 0.92) * (rnd(0, 1) > 0.92 ? 1.45 : 1.0);
    starPhases[i] = rnd(0, Math.PI * 2);

    const k = rnd(0, 1);
    if (k < 0.65) {
      starCols[i * 3] = 0.88; starCols[i * 3 + 1] = 0.93; starCols[i * 3 + 2] = 1.0;
    } else if (k < 0.9) {
      starCols[i * 3] = 0.66; starCols[i * 3 + 1] = 0.85; starCols[i * 3 + 2] = 1.0;
    } else {
      starCols[i * 3] = 1.0;  starCols[i * 3 + 1] = 0.92; starCols[i * 3 + 2] = 0.78;
    }
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCols, 3));

  const starMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uPixelRatio: sharedUniforms.uPixelRatio,
      uTex: { value: textures.glowSharp }
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vBright;
      void main() {
        vColor = aColor;
        float twinkle = 0.42 + 0.58 * sin(uTime * (0.55 + fract(aPhase) * 0.75) + aPhase);
        vBright = twinkle * smoothstep(-1.0, 14.0, position.y);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (135.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying vec3 vColor;
      varying float vBright;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        gl_FragColor = vec4(vColor * (0.78 + 0.55 * vBright), t.a * vBright * 0.92);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -8;
  scene.add(stars);

  // ----------------------------------------------------------
  // 4. 动态翡翠极光幕布（对应视频 00:02 渐起，00:09–00:19 绚丽舞动）
  // ----------------------------------------------------------
  function addAuroraRibbon({
    width, height, posX, posY, posZ, curveDepth, tiltX, tiltY, tiltZ, seedOffset, opacityScale
  }) {
    const geo = new THREE.PlaneGeometry(width, height, 150, 38);
    const pAttr = geo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const x = pAttr.getX(i);
      const nx = x / (width * 0.5);
      pAttr.setZ(i, nx * nx * curveDepth + Math.sin(nx * 2.5 + seedOffset) * 3.8);
    }
    geo.computeVertexNormals();

    const mat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uTime: sharedUniforms.uTime,
        uIntensity: sharedUniforms.uAuroraIntensity,
        uSeed: { value: seedOffset },
        uOpacityScale: { value: opacityScale }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uSeed;
        uniform float uOpacityScale;
        varying vec2 vUv;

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

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * vnoise(p);
            p = rot * p * 2.03 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          float t = uTime * 0.14 + uSeed;
          float warp = fbm(vec2(vUv.x * 2.3 - t * 0.24, t * 0.16));
          float ridge = fbm(vec2(vUv.x * 3.4 + warp * 1.45 + t * 0.16, t * 0.11 + 3.1));

          float lowerRim = 0.15 + ridge * 0.36;
          float distAboveRim = vUv.y - lowerRim;

          float rimGlow = smoothstep(-0.07, 0.06, distAboveRim) * exp(-max(0.0, distAboveRim) * 2.8);
          float upperVeil = smoothstep(lowerRim - 0.04, lowerRim + 0.16, vUv.y) * smoothstep(0.98, 0.32, vUv.y);

          float rayN1 = vnoise(vec2(vUv.x * 36.0 + warp * 3.6 + t * 0.34, vUv.y * 1.3 - t * 0.18));
          float rayN2 = vnoise(vec2(vUv.x * 84.0 - warp * 2.1 - t * 0.22, vUv.y * 2.0 + 4.7));
          float silkRays = pow(rayN1 * 0.66 + rayN2 * 0.34, 1.65);

          float hMask = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
          float vMask = smoothstep(0.02, 0.18, vUv.y) * smoothstep(0.99, 0.68, vUv.y);

          vec3 emerald  = vec3(0.094, 0.878, 0.608); // #18e09b
          vec3 cyan     = vec3(0.078, 0.600, 0.722); // #1499b8
          vec3 deepBlue = vec3(0.110, 0.260, 0.580);

          float heightGrad = clamp(distAboveRim * 1.85, 0.0, 1.0);
          vec3 col = mix(emerald, cyan, smoothstep(0.08, 0.55, heightGrad));
          col = mix(col, deepBlue, smoothstep(0.45, 0.95, heightGrad) * 0.62);

          float density = (rimGlow * (0.68 + 0.75 * silkRays) + upperVeil * (0.28 + 0.52 * silkRays));
          float alpha = density * hMask * vMask * uIntensity * uOpacityScale;
          gl_FragColor = vec4(col * (0.85 + 0.45 * rimGlow), alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    }), {
      uTime: sharedUniforms.uTime,
      uIntensity: sharedUniforms.uAuroraIntensity
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(posX, posY, posZ);
    mesh.rotation.set(tiltX, tiltY, tiltZ);
    mesh.renderOrder = -6;
    scene.add(mesh);
  }

  // 右上倾斜延伸主极光帷幕 + 左上延展次极光帷幕（对标视频 00:08–00:19 斜向飘逸极光）
  addAuroraRibbon({
    width: 86, height: 32, posX: 25, posY: 26.5, posZ: -58,
    curveDepth: 12, tiltX: 0.08, tiltY: -0.22, tiltZ: 0.06, seedOffset: 1.7, opacityScale: 0.36
  });
  addAuroraRibbon({
    width: 82, height: 30, posX: -25, posY: 28.0, posZ: -66,
    curveDepth: 10, tiltX: 0.06, tiltY: 0.20, tiltZ: -0.05, seedOffset: 8.4, opacityScale: 0.30
  });

  // ----------------------------------------------------------
  // 5. 真 3D 分层松林剪影群落 (3D Multi-Tiered Conifer Meshes)
  // ----------------------------------------------------------
  const forestGroup = new THREE.Group();
  const nearCol = new THREE.Color('#040a15');
  const fogCol  = new THREE.Color('#0c2240');

  // 预建 4 层堆叠 3D 圆锥松树几何体（带真实 3D 体积感与剪影层次）
  const coneTiers = [
    { r: 1.00, h: 0.38, y: 0.20 },
    { r: 0.80, h: 0.35, y: 0.42 },
    { r: 0.58, h: 0.32, y: 0.63 },
    { r: 0.36, h: 0.30, y: 0.84 }
  ];
  const tierGeos = coneTiers.map((t) => new THREE.ConeGeometry(t.r, t.h, 11, 1, false));

  function addPineTree3D(x, z, radius, height) {
    const depthMix = clamp01((Math.abs(z) - 11) / 42) * 0.76;
    const baseColor = nearCol.clone().lerp(fogCol, depthMix);
    const topRimColor = baseColor.clone().lerp(new THREE.Color('#1a3960'), 0.28);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uBaseCol: { value: baseColor },
        uRimCol:  { value: topRimColor },
        uFogCol:  { value: fogCol },
        uAlpha:   { value: 0.96 - depthMix * 0.22 }
      },
      vertexShader: `
        varying vec3 vNormalView;
        varying float vLocalY;
        void main() {
          vNormalView = normalize(normalMatrix * normal);
          vLocalY = position.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uBaseCol;
        uniform vec3 uRimCol;
        uniform vec3 uFogCol;
        uniform float uAlpha;
        varying vec3 vNormalView;
        varying float vLocalY;
        void main() {
          // 轻微边缘雪霜与环境冷蓝受光，让 3D 松树轮廓在夜色中富有立体体积感
          float rim = pow(1.0 - abs(vNormalView.z), 2.4);
          float topLight = smoothstep(-0.15, 0.2, vLocalY);
          vec3 col = mix(uBaseCol, uRimCol, rim * 0.55 + topLight * 0.18);
          gl_FragColor = vec4(col, uAlpha);
        }
      `,
      transparent: true,
      depthWrite: true
    });

    const tree = new THREE.Group();
    coneTiers.forEach((tier, idx) => {
      const m = new THREE.Mesh(tierGeos[idx], mat);
      m.position.y = tier.y * height;
      m.scale.set(radius, height, radius);
      m.rotation.y = idx * 0.55 + x * 0.3;
      m.renderOrder = -3;
      tree.add(m);
    });
    tree.position.set(x, CFG.groundY - 0.12, z);
    forestGroup.add(tree);
  }

  // 沿左右地平线前后错落分布 28 棵 3D 松树（避开正中央圣诞树与冰湖视角）
  const pinePlacements = [
    // 左侧前景、中景、远景
    [-11.8, -12, 1.85, 7.6], [-15.8, -18, 2.35, 10.2], [-19.6, -13, 2.15, 9.2],
    [-23.5, -24, 2.55, 11.4], [-27.8, -16, 2.20, 9.8], [-31.5, -29, 2.65, 11.8],
    [-36.0, -20, 2.40, 10.5], [-40.5, -34, 2.75, 12.2], [-14.2, -32, 2.10, 9.4],
    [-21.2, -37, 2.45, 10.8], [-29.0, -40, 2.60, 11.5], [-38.0, -44, 2.70, 11.8],
    [-10.2, -25, 1.65, 6.8], [-34.0, -14, 2.00, 8.8],
    // 右侧前景、中景、远景
    [11.8, -12, 1.85, 7.5], [15.9, -18, 2.40, 10.4], [19.8, -13, 2.15, 9.0],
    [23.8, -24, 2.55, 11.2], [28.0, -16, 2.25, 9.6], [31.8, -29, 2.65, 11.8],
    [36.2, -20, 2.40, 10.4], [40.8, -34, 2.75, 12.0], [14.4, -32, 2.10, 9.2],
    [21.5, -37, 2.45, 10.8], [29.2, -40, 2.60, 11.4], [38.2, -44, 2.70, 11.6],
    [10.4, -25, 1.65, 6.9], [34.2, -14, 2.00, 8.6]
  ];
  pinePlacements.forEach(([x, z, r, h]) => addPineTree3D(x, z, r, h));
  scene.add(forestGroup);

  // ----------------------------------------------------------
  // 6. 3D 冰封雪原地面 & 镜面波纹倒影湖面
  // ----------------------------------------------------------
  const groundUniforms = {
    uTime: sharedUniforms.uTime,
    uAuroraIntensity: sharedUniforms.uAuroraIntensity,
    uTreeGlow: { value: 0 },
    uVortexGlow: { value: 0 },
    uIceCenter: { value: new THREE.Color('#020711') },
    uIceSnow:   { value: new THREE.Color('#091930') }
  };

  const groundGeo = new THREE.PlaneGeometry(260, 140, 64, 40);
  // 边缘外围轻微隆起雪丘地形，中央平坦如镜面冰湖
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gy = gPos.getY(i); // 旋转后对应 -z
    const dist = Math.hypot(gx, gy + 8);
    if (dist > 14) {
      const bank = clamp01((dist - 14) / 28);
      const hill = (Math.sin(gx * 0.14) * Math.cos(gy * 0.16) * 0.5 + 0.5) * 1.15;
      gPos.setZ(i, hill * bank);
    }
  }
  groundGeo.computeVertexNormals();

  const groundMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: groundUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAuroraIntensity;
      uniform float uTreeGlow;
      uniform float uVortexGlow;
      uniform vec3 uIceCenter;
      uniform vec3 uIceSnow;
      varying vec3 vWorldPos;

      void main() {
        float dist = length(vWorldPos.xz);
        float wave1 = sin(vWorldPos.x * 1.2 + sin(vWorldPos.z * 0.72 + uTime * 0.55) * 1.5 + uTime * 0.45);
        float wave2 = sin(vWorldPos.z * 2.8 - uTime * 0.35 + vWorldPos.x * 0.45);
        float ripple = (wave1 * 0.62 + wave2 * 0.38) * 0.5 + 0.5;

        // 从中央暗面冰湖向外围冷蓝冻雪过渡
        float snowMask = smoothstep(7.0, 32.0, dist);
        float farMist  = smoothstep(6.0, 56.0, -vWorldPos.z + 8.0);
        vec3 col = mix(uIceCenter, uIceSnow, snowMask * 0.55 + farMist * 0.48);

        // 阶段 2 星云漩涡在冰面上的乳白镜面晕光
        float vortexRefl = exp(-dist * 0.12) * uVortexGlow;
        col += vec3(0.08, 0.12, 0.20) * vortexRefl * (0.75 + 0.25 * ripple);

        // 圣诞树底座冰面柔光（冷蓝 + 淡淡暖金）
        float treeAura = exp(-dist * 0.13) * uTreeGlow;
        col += vec3(0.025, 0.048, 0.095) * treeAura * (0.78 + 0.22 * ripple);
        col += vec3(0.032, 0.024, 0.010) * exp(-dist * 0.20) * uTreeGlow * 0.65;

        // 天空翡翠极光在冰面左右及远处的镜面反光（对标视频 00:14-00:19）
        float auroraBand = smoothstep(2.0, 22.0, abs(vWorldPos.x)) * exp(-abs(vWorldPos.z + 4.0) * 0.048);
        float auroraShimmer = 0.52 + 0.48 * sin(vWorldPos.x * 0.24 + uTime * 0.48 + ripple * 1.8);
        vec3 auroraRefl = mix(vec3(0.010, 0.115, 0.082), vec3(0.008, 0.068, 0.105), ripple);
        col += auroraRefl * auroraBand * auroraShimmer * uAuroraIntensity * 0.82;

        // 冰面微弱高光纹理
        col += vec3(0.003, 0.008, 0.018) * ripple * exp(-dist * 0.04);

        float alpha = smoothstep(74.0, 18.0, dist) * 0.94;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false
  }), groundUniforms);

  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(0, CFG.groundY, -10);
  groundMesh.renderOrder = -1;
  scene.add(groundMesh);

  return {
    groundUniforms,
    forestGroup
  };
}
