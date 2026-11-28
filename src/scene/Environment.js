import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 创建极夜深空背景 + 远景冰川山脊与连绵针叶林线 + 星空 + 流动翡翠极光 +
 * 高细节松针羽翼剪影多层次森林 + 岸边雪雾与柔和噪声水波冰面倒影
 */
export function createEnvironment(scene, sharedUniforms, textures) {
  // ----------------------------------------------------------
  // 1. 极夜深空渐变天穹（#01040a -> #040d1c -> #0b203d）
  // ----------------------------------------------------------
  const skyGeo = new THREE.PlaneGeometry(460, 260);
  const skyMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uAuroraIntensity: sharedUniforms.uAuroraIntensity,
      uColZenith:  { value: new THREE.Color('#01040a') },
      uColMidSky:  { value: new THREE.Color('#040d1c') },
      uColHorizon: { value: new THREE.Color('#0b203d') },
      uColGround:  { value: new THREE.Color('#02060f') }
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
        float mistBand = exp(-hDist * 8.2);
        vec3 col = mix(uColMidSky, uColZenith, smoothstep(0.37, 0.85, vUv.y));
        col = mix(col, uColHorizon, mistBand * 0.98);
        col = mix(uColGround, col, smoothstep(0.22, 0.38, vUv.y));

        float skyTint = smoothstep(0.45, 0.90, vUv.y) * uAuroraIntensity * 0.010;
        col += vec3(0.02, 0.18, 0.15) * skyTint;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthWrite: false,
    depthTest: false
  }), { uAuroraIntensity: sharedUniforms.uAuroraIntensity });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(0, 8, -138);
  skyMesh.renderOrder = -12;
  scene.add(skyMesh);

  // ----------------------------------------------------------
  // 2. 远景雪山剪影 & 连绵针叶林线剪影山脊
  // ----------------------------------------------------------
  function makeHorizonSilhouetteMat(baseHex, peakHex, rimHex, alphaBase) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uBaseCol: { value: new THREE.Color(baseHex) },
        uPeakCol: { value: new THREE.Color(peakHex) },
        uRimCol:  { value: new THREE.Color(rimHex) },
        uAlpha:   { value: alphaBase }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uBaseCol;
        uniform vec3 uPeakCol;
        uniform vec3 uRimCol;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float t = clamp(vUv.y, 0.0, 1.0);
          vec3 col = mix(uBaseCol, uPeakCol, t);
          col = mix(col, uRimCol, smoothstep(0.76, 1.0, t) * 0.12);
          float edgeSoft = smoothstep(0.0, 0.16, t);
          gl_FragColor = vec4(col, edgeSoft * uAlpha);
        }
      `,
      transparent: true,
      depthWrite: false
    });
  }

  const mtnShape = new THREE.Shape();
  mtnShape.moveTo(-140, 0);
  for (let i = 0; i <= 180; i++) {
    const f = i / 180;
    const x = (f - 0.5) * 280;
    const ridge =
      Math.sin(f * 11.5 + 1.1) * 2.8 +
      Math.sin(f * 27.0 + 2.4) * 1.6 +
      Math.cos(f * 59.0 + 0.7) * 0.75;
    const coveDip = 1.0 - 0.36 * Math.exp(-(x * x) / 480.0);
    const y = Math.max(1.4, (7.0 + ridge) * coveDip);
    mtnShape.lineTo(x, y);
  }
  mtnShape.lineTo(140, 0);
  mtnShape.closePath();
  const mtnMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(mtnShape),
    makeHorizonSilhouetteMat('#0c213e', '#08162a', '#183b66', 0.78)
  );
  mtnMesh.position.set(0, CFG.groundY - 0.5, -100);
  mtnMesh.renderOrder = -10;
  scene.add(mtnMesh);

  function buildTreelineBand(zPos, baseH, spireAmp, colBot, colTop, alphaVal, order, seedShift) {
    const segs = 360;
    const w = 240;
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.5, 0);
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const x = (f - 0.5) * w;
      const cove = 1.0 - 0.58 * Math.exp(-(x * x) / 145.0);
      const treeEnvelope =
        Math.sin(f * 18.0 + seedShift) * 0.75 +
        Math.cos(f * 41.0 + seedShift * 1.4) * 0.50;
      const spire = Math.abs(Math.sin(f * 185.0 + Math.sin(f * 37.0) * 1.6)) * 0.92
                  + Math.abs(Math.cos(f * 310.0 + seedShift)) * 0.45;
      const y = Math.max(0.55, (baseH + treeEnvelope + spire * spireAmp) * cove);
      shape.lineTo(x, y);
    }
    shape.lineTo(w * 0.5, 0);
    shape.closePath();

    const mesh = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      makeHorizonSilhouetteMat(colBot, colTop, '#122f52', alphaVal)
    );
    mesh.position.set(0, CFG.groundY - 0.25, zPos);
    mesh.renderOrder = order;
    scene.add(mesh);
  }
  buildTreelineBand(-72, 3.6, 2.3, '#08172c', '#051020', 0.88, -8, 1.3);
  buildTreelineBand(-54, 2.9, 2.6, '#061222', '#030b16', 0.94, -7, 4.9);

  // ----------------------------------------------------------
  // 3. 微光星海 (3000 异步闪烁星辰)
  // ----------------------------------------------------------
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(CFG.starCount * 3);
  const starSizes = new Float32Array(CFG.starCount);
  const starPhases = new Float32Array(CFG.starCount);
  const starCols = new Float32Array(CFG.starCount * 3);

  for (let i = 0; i < CFG.starCount; i++) {
    const theta = rnd(-Math.PI * 0.49, Math.PI * 0.49);
    const elev = rnd(0.03, 0.88);
    const r = rnd(104, 180);
    const cosE = Math.cos(elev);
    starPos[i * 3]     = r * cosE * Math.sin(theta);
    starPos[i * 3 + 1] = r * Math.sin(elev) + CFG.groundY;
    starPos[i * 3 + 2] = -r * cosE * Math.cos(theta) + 14;

    starSizes[i] = rnd(0.24, 0.86) * (rnd(0, 1) > 0.92 ? 1.45 : 1.0);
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
        gl_FragColor = vec4(vColor * (0.78 + 0.55 * vBright), t.a * vBright * 0.90);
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
  stars.renderOrder = -9;
  scene.add(stars);

  // ----------------------------------------------------------
  // 4. 动态翡翠极光幕布（偏左右延展，在中央树冠后方适当柔和虚化以免喧宾夺主染绿树尖）
  // ----------------------------------------------------------
  function addAuroraRibbon({
    width, height, posX, posY, posZ, curveDepth, tiltX, tiltY, tiltZ, seedOffset, opacityScale
  }) {
    const geo = new THREE.PlaneGeometry(width, height, 150, 40);
    const pAttr = geo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const x = pAttr.getX(i);
      const nx = x / (width * 0.5);
      pAttr.setZ(i, nx * nx * curveDepth + Math.sin(nx * 2.5 + seedOffset) * 4.0);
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
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uSeed;
        uniform float uOpacityScale;
        varying vec2 vUv;
        varying vec3 vWorldPos;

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
          float warp = fbm(vec2(vUv.x * 2.4 - t * 0.25, t * 0.16));
          float ridge = fbm(vec2(vUv.x * 3.5 + warp * 1.45 + t * 0.16, t * 0.12 + 3.1));

          float lowerRim = 0.16 + ridge * 0.36;
          float distAboveRim = vUv.y - lowerRim;

          float rimGlow = smoothstep(-0.07, 0.06, distAboveRim) * exp(-max(0.0, distAboveRim) * 2.7);
          float upperVeil = smoothstep(lowerRim - 0.04, lowerRim + 0.16, vUv.y) * smoothstep(0.98, 0.30, vUv.y);

          float rayN1 = vnoise(vec2(vUv.x * 38.0 + warp * 3.8 + t * 0.34, vUv.y * 1.2 - t * 0.18));
          float rayN2 = vnoise(vec2(vUv.x * 88.0 - warp * 2.2 - t * 0.22, vUv.y * 1.9 + 4.7));
          float silkRays = pow(rayN1 * 0.66 + rayN2 * 0.34, 1.6);

          float hMask = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
          float vMask = smoothstep(0.02, 0.18, vUv.y) * smoothstep(0.99, 0.66, vUv.y);

          // 圣诞树主轴后方略微柔减，确保洁白晶莹的树尖不受绿色叠加泛染，而两侧夜空极光更璀璨
          float centerAtten = mix(0.28, 1.0, smoothstep(2.0, 14.0, abs(vWorldPos.x)));

          vec3 emerald  = vec3(0.094, 0.878, 0.608);
          vec3 cyan     = vec3(0.078, 0.600, 0.722);
          vec3 deepBlue = vec3(0.110, 0.260, 0.580);

          float heightGrad = clamp(distAboveRim * 1.85, 0.0, 1.0);
          vec3 col = mix(emerald, cyan, smoothstep(0.08, 0.55, heightGrad));
          col = mix(col, deepBlue, smoothstep(0.45, 0.95, heightGrad) * 0.62);

          float density = (rimGlow * (0.68 + 0.75 * silkRays) + upperVeil * (0.28 + 0.52 * silkRays));
          float alpha = density * hMask * vMask * centerAtten * uIntensity * uOpacityScale;
          gl_FragColor = vec4(col * (0.88 + 0.45 * rimGlow), alpha);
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

  addAuroraRibbon({
    width: 90, height: 34, posX: 28, posY: 28.0, posZ: -62,
    curveDepth: 13, tiltX: 0.09, tiltY: -0.22, tiltZ: 0.08, seedOffset: 1.7, opacityScale: 0.42
  });
  addAuroraRibbon({
    width: 84, height: 32, posX: -27, posY: 29.0, posZ: -70,
    curveDepth: 11, tiltX: 0.07, tiltY: 0.20, tiltZ: -0.07, seedOffset: 8.4, opacityScale: 0.34
  });

  // ----------------------------------------------------------
  // 5. 高精细度松针羽翼剪影多层次北方松林（无塑料几何棱角）
  //    通过 512×768 Canvas 逐枝逐叶绘出真实云杉细密松针剪影，按 3D 纵深雾效错落排布
  // ----------------------------------------------------------
  function createSpruceSilhouetteTexture(variantSeed) {
    const W = 512;
    const H = 768;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 本地确定性随机函数
    let s = (variantSeed * 19937 + 9187) | 0;
    const rand = () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const cx = W * 0.5;
    ctx.clearRect(0, 0, W, H);

    // 主干
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.94)');
    grad.addColorStop(0.75, 'rgba(245,250,255,0.98)');
    grad.addColorStop(1.0, 'rgba(235,244,255,1.0)');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(cx - 2, H * 0.04);
    ctx.lineTo(cx + 2, H * 0.04);
    ctx.lineTo(cx + 10, H * 0.98);
    ctx.lineTo(cx - 10, H * 0.98);
    ctx.closePath();
    ctx.fill();

    // 绘制数十层自然下垂斜伸云杉枝丫与细碎参差松针簇
    const tierCount = 34;
    for (let t = 0; t < tierCount; t++) {
      const f = t / (tierCount - 1); // 0=树顶 -> 1=树底
      const baseY = H * (0.04 + f * 0.89);
      const maxSpan = W * (0.03 + Math.pow(f, 0.86) * 0.43) * (0.86 + rand() * 0.28);

      // 左右各自自然生长不对称松枝
      for (const dir of [-1, 1]) {
        const armLen = maxSpan * (0.78 + rand() * 0.32);
        const endX = cx + dir * armLen;
        const droopY = baseY + armLen * (0.18 + rand() * 0.20);
        const ctrlX = cx + dir * armLen * 0.55;
        const ctrlY = baseY + armLen * 0.05;

        // 枝条主体剪影
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = Math.max(2.0, 5.5 - f * 1.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, baseY - 4);
        ctx.quadraticCurveTo(ctrlX, ctrlY, endX, droopY);
        ctx.stroke();

        // 沿枝条长出羽状小松枝梢与细密针叶剪影
        const twigN = Math.max(5, Math.floor(6 + f * 12));
        for (let k = 0; k <= twigN; k++) {
          const u = k / twigN;
          const bx = (1 - u) * (1 - u) * cx + 2 * (1 - u) * u * ctrlX + u * u * endX;
          const by = (1 - u) * (1 - u) * (baseY - 4) + 2 * (1 - u) * u * ctrlY + u * u * droopY;
          const twigLen = (8 + (1 - Math.abs(u - 0.35)) * 18) * (0.4 + f * 0.85) * (0.7 + rand() * 0.6);

          ctx.lineWidth = 1.6 + rand() * 1.8;
          for (let sub = 0; sub < 3; sub++) {
            const subAng = dir * (0.25 + sub * 0.42 + rand() * 0.28);
            const sx = bx + Math.sin(subAng) * twigLen * 0.85 * dir;
            const sy = by + Math.cos(subAng) * twigLen * 0.92;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(sx, sy);
            ctx.stroke();
          }
        }
      }

      // 填充松树中芯浓密剪影体（边缘羽化柔和）
      const coreHalf = maxSpan * 0.42;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.moveTo(cx, baseY - 16);
      ctx.lineTo(cx + coreHalf, baseY + 14);
      ctx.lineTo(cx - coreHalf, baseY + 14);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  const pineTextures = [
    createSpruceSilhouetteTexture(101),
    createSpruceSilhouetteTexture(207),
    createSpruceSilhouetteTexture(319)
  ];

  const forestGroup = new THREE.Group();
  const nearCol = new THREE.Color('#02060f');
  const fogCol  = new THREE.Color('#091c36');
  const cardGeo = new THREE.PlaneGeometry(1.0, 1.0);
  // 锚点移动到底部 y=0
  cardGeo.translate(0, 0.5, 0);

  function makeConiferCardMat(tex, depthMix) {
    const colBase = nearCol.clone().lerp(fogCol, depthMix);
    const colRim = colBase.clone().lerp(new THREE.Color('#14355d'), 0.25);
    return bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uAuroraIntensity: sharedUniforms.uAuroraIntensity,
        uTex: { value: tex },
        uColBase: { value: colBase },
        uColRim:  { value: colRim },
        uAlpha:   { value: 0.96 - depthMix * 0.24 }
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
        uniform sampler2D uTex;
        uniform vec3 uColBase;
        uniform vec3 uColRim;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(uTex, vUv);
          float alpha = tex.a * uAlpha;
          // 底部柔和没入湖岸迷雾
          alpha *= smoothstep(0.0, 0.08, vUv.y);
          if (alpha < 0.015) discard;

          float topGlow = smoothstep(0.35, 1.0, vUv.y);
          vec3 col = mix(uColBase, uColRim, topGlow * 0.45);
          col += vec3(0.03, 0.16, 0.15) * uAuroraIntensity * topGlow * 0.22;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    }), { uAuroraIntensity: sharedUniforms.uAuroraIntensity });
  }

  // 预创建 5 档深度 × 3 变体的剪影材质（仅 15 个轻量着色器实例）
  const depthMatPool = [];
  for (let d = 0; d < 5; d++) {
    const dm = (d / 4) * 0.78;
    depthMatPool.push(pineTextures.map((tex) => makeConiferCardMat(tex, dm)));
  }

  function addPineTreeSilhouette(x, z, widthScale, heightScale, variantIdx) {
    const depthFrac = clamp01((Math.abs(z) - 10) / 38);
    const dIdx = Math.min(4, Math.floor(depthFrac * 4.99));
    const mat = depthMatPool[dIdx][variantIdx % 3];

    const mesh = new THREE.Mesh(cardGeo, mat);
    mesh.position.set(x, CFG.groundY - 0.18, z);
    mesh.scale.set(widthScale, heightScale, 1);
    mesh.rotation.z = ((variantIdx % 5) - 2) * 0.014;
    // 微倾面向相机并保留微弱透视错落
    mesh.rotation.y = x * -0.008;
    mesh.renderOrder = -3;
    forestGroup.add(mesh);
  }

  const leftForestLayout = [
    [-11.0, -11.5, 4.6,  8.8], [-13.4, -15.5, 5.8, 11.4], [-15.8, -11.2, 4.4,  8.2],
    [-17.8, -20.0, 6.4, 12.6], [-19.8, -13.5, 5.2, 10.2], [-22.4, -25.5, 6.8, 13.4],
    [-24.0, -15.0, 5.0,  9.6], [-26.2, -21.0, 6.0, 12.0], [-28.4, -12.5, 5.4, 10.8],
    [-30.5, -29.0, 7.0, 13.8], [-32.8, -17.5, 5.8, 11.2], [-35.2, -24.5, 6.5, 12.6],
    [-37.8, -14.2, 5.4, 10.8], [-40.6, -31.5, 7.2, 14.0], [-43.2, -20.0, 6.2, 12.0],
    [-12.4, -27.5, 5.2, 10.0], [-15.8, -34.0, 5.8, 11.4], [-20.2, -37.5, 6.4, 12.6],
    [-26.5, -39.0, 6.8, 13.2], [-33.4, -41.0, 7.0, 13.6], [-41.4, -42.0, 7.4, 14.2],
    [-9.4,  -24.0, 4.0,  7.4], [-10.8, -32.0, 4.6,  8.6], [-18.4, -30.5, 5.6, 11.0],
    [-24.4, -33.5, 6.2, 12.2], [-35.8, -35.5, 6.6, 12.8], [-46.0, -28.0, 7.0, 13.4],
    [-8.2,  -38.0, 4.4,  8.0], [-14.8, -22.5, 5.4, 10.4], [-28.8, -35.0, 6.6, 12.8]
  ];
  leftForestLayout.forEach(([x, z, w, h], idx) => {
    addPineTreeSilhouette(x, z, w, h, idx);
    const rx = -x + ((idx % 3) - 1) * 0.5;
    const rz = z + ((idx % 2) === 0 ? -0.9 : 0.7);
    const rw = w * (0.94 + ((idx * 7) % 5) * 0.03);
    const rh = h * (0.93 + ((idx * 11) % 5) * 0.035);
    addPineTreeSilhouette(rx, rz, rw, rh, idx + 1);
  });
  scene.add(forestGroup);

  // ----------------------------------------------------------
  // 6. 岸边雪雾散带
  // ----------------------------------------------------------
  const shoreMistGeo = new THREE.PlaneGeometry(180, 24);
  const shoreMistMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uAuroraIntensity: sharedUniforms.uAuroraIntensity,
      uMistCol: { value: new THREE.Color('#0c213e') }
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
      uniform vec3 uMistCol;
      varying vec2 vUv;
      void main() {
        float xNorm = (vUv.x - 0.5) * 2.0;
        float coveClear = smoothstep(0.06, 0.24, abs(xNorm));
        float sideFade = smoothstep(1.0, 0.72, abs(xNorm));
        float vBell = sin(vUv.y * 3.14159265);
        vec3 col = uMistCol + vec3(0.02, 0.10, 0.10) * uAuroraIntensity * 0.20;
        float a = coveClear * sideFade * vBell * vBell * 0.38;
        if (a < 0.004) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false
  }), { uAuroraIntensity: sharedUniforms.uAuroraIntensity });
  const shoreMist = new THREE.Mesh(shoreMistGeo, shoreMistMat);
  shoreMist.position.set(0, CFG.groundY + 1.8, -14.5);
  shoreMist.renderOrder = -2;
  scene.add(shoreMist);

  // ----------------------------------------------------------
  // 7. 3D 冰封雪原地面 & 自然噪声波纹冰面倒影（彻底消除机械横向条纹/激光线条）
  // ----------------------------------------------------------
  const groundUniforms = {
    uTime: sharedUniforms.uTime,
    uAuroraIntensity: sharedUniforms.uAuroraIntensity,
    uTreeGlow: { value: 0 },
    uVortexGlow: { value: 0 },
    uIceCenter: { value: new THREE.Color('#020711') },
    uIceSnow:   { value: new THREE.Color('#0a1c36') }
  };

  const groundGeo = new THREE.PlaneGeometry(280, 160, 72, 44);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gy = gPos.getY(i);
    const dist = Math.hypot(gx, gy + 8);
    if (dist > 14) {
      const bank = clamp01((dist - 14) / 30);
      const hill = (Math.sin(gx * 0.13) * Math.cos(gy * 0.15) * 0.5 + 0.5) * 1.25;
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

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float iceNoise(vec2 p) {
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
        float dist = length(vWorldPos.xz);
        // 采用有机多尺度横向微澜噪声替代周期正弦波，彻底杜绝斑马线横纹
        float n1 = iceNoise(vec2(vWorldPos.x * 0.35 + uTime * 0.18, vWorldPos.z * 0.95 - uTime * 0.12));
        float n2 = iceNoise(vec2(vWorldPos.x * 0.85 - uTime * 0.14, vWorldPos.z * 2.20 + uTime * 0.16));
        float shimmerTex = n1 * 0.62 + n2 * 0.38;

        float snowMask = smoothstep(7.5, 34.0, dist);
        float farMist  = smoothstep(6.0, 56.0, -vWorldPos.z + 8.0);
        vec3 col = mix(uIceCenter, uIceSnow, snowMask * 0.50 + farMist * 0.45);

        // 阶段 2：全屏级星云爆炸在冰面铺开的宽广乳白倒影柔光
        float vortexRefl = exp(-dist * 0.062) * uVortexGlow;
        col += vec3(0.10, 0.14, 0.22) * vortexRefl * (0.76 + 0.24 * shimmerTex);

        // 圣诞树底部在冰面上形成的柔和弥散光泽（顺滑细腻，无生硬线条或横条斑）
        float underTreeX = exp(-(vWorldPos.x * vWorldPos.x) / 18.0);
        float underTreeZ = exp(-max(0.0, vWorldPos.z) * 0.18) * smoothstep(-8.5, 0.5, vWorldPos.z);
        float softIceGloss = 0.72 + 0.28 * shimmerTex;
        vec3 treeIceCool = vec3(0.028, 0.058, 0.115);
        vec3 treeIceWarm = vec3(0.045, 0.034, 0.014);
        col += (treeIceCool + treeIceWarm * exp(-(vWorldPos.x * vWorldPos.x) / 9.0))
             * underTreeX * underTreeZ * softIceGloss * uTreeGlow;

        // 翡翠极光在冰湖左右表面的动态波光倒影
        float auroraBand = smoothstep(2.0, 24.0, abs(vWorldPos.x)) * exp(-abs(vWorldPos.z + 4.0) * 0.045);
        float auroraShimmer = 0.52 + 0.48 * iceNoise(vec2(vWorldPos.x * 0.22 + uTime * 0.24, vWorldPos.z * 0.55));
        vec3 auroraRefl = mix(vec3(0.010, 0.110, 0.078), vec3(0.008, 0.065, 0.102), shimmerTex);
        col += auroraRefl * auroraBand * auroraShimmer * uAuroraIntensity * 0.85;

        col += vec3(0.003, 0.008, 0.018) * shimmerTex * exp(-dist * 0.04);

        float alpha = smoothstep(82.0, 18.0, dist) * 0.94;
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
