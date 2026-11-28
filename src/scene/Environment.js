import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 创建极夜渐变天穹 + 远景冰川山脉与连绵林线 + 星空 +
 * 强烈弯曲折叠的 3D S型极光帷幕 +
 * 真实多层次森林生态（雪坡丘陵地形 + 岩石/倒木岸线 + 矮松灌木下木层 + 冬日白桦枯枝 + 三景深针叶乔木 + 林间薄雾）+
 * 冰封湖面柔化水波倒影
 */
export function createEnvironment(scene, sharedUniforms, textures) {
  // 真实几何细节使用独立的冷月/暖灯照明，粒子材质仍由自己的 shader 控制。
  // 这样晶体、挂球和冰台会有明确的明暗面，不会继续像平面的发光贴纸。
  const moonFill = new THREE.HemisphereLight(0x8fc9ff, 0x01040a, 0.62);
  scene.add(moonFill);

  const warmTreeLight = new THREE.PointLight(0xffc66e, 13.0, 42.0, 2.0);
  warmTreeLight.position.set(3.5, 5.5, 10.5);
  scene.add(warmTreeLight);

  const iceRimLight = new THREE.PointLight(0x54c9ff, 10.0, 38.0, 2.0);
  iceRimLight.position.set(-8.5, 2.6, 1.0);
  scene.add(iceRimLight);

  // ----------------------------------------------------------
  // 1. 极夜深空渐变天穹（#01040a -> #040e1f -> #0b203d）
  // ----------------------------------------------------------
  const skyGeo = new THREE.PlaneGeometry(460, 260);
  const skyMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uAuroraIntensity: sharedUniforms.uAuroraIntensity,
      uColZenith:  { value: new THREE.Color('#01040a') },
      uColMidSky:  { value: new THREE.Color('#040e1f') },
      uColHorizon: { value: new THREE.Color('#0c213f') },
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

        float skyTint = smoothstep(0.45, 0.90, vUv.y) * uAuroraIntensity * 0.012;
        col += vec3(0.02, 0.16, 0.18) * skyTint;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthWrite: false,
    depthTest: false
  }), { uAuroraIntensity: sharedUniforms.uAuroraIntensity });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(0, 8, -140);
  skyMesh.renderOrder = -12;
  scene.add(skyMesh);

  // ----------------------------------------------------------
  // 2. 远景雪山 & 连绵森林天际线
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
          col = mix(col, uRimCol, smoothstep(0.76, 1.0, t) * 0.14);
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
    const y = Math.max(1.4, (7.4 + ridge) * coveDip);
    mtnShape.lineTo(x, y);
  }
  mtnShape.lineTo(140, 0);
  mtnShape.closePath();
  const mtnMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(mtnShape),
    makeHorizonSilhouetteMat('#0c213e', '#08162a', '#183b66', 0.78)
  );
  mtnMesh.position.set(0, CFG.groundY - 0.5, -104);
  mtnMesh.renderOrder = -10;
  scene.add(mtnMesh);

  function buildTreelineBand(zPos, baseH, spireAmp, colBot, colTop, alphaVal, order, seedShift) {
    const segs = 380;
    const w = 245;
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.5, 0);
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const x = (f - 0.5) * w;
      const cove = 1.0 - 0.56 * Math.exp(-(x * x) / 145.0);
      const treeEnvelope =
        Math.sin(f * 18.0 + seedShift) * 0.8 +
        Math.cos(f * 41.0 + seedShift * 1.4) * 0.55;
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
  buildTreelineBand(-74, 3.8, 2.4, '#08172c', '#051020', 0.88, -8, 1.3);
  buildTreelineBand(-55, 3.1, 2.7, '#061222', '#030b16', 0.94, -7, 4.9);

  // ----------------------------------------------------------
  // 3. 微光星海 (3,200 闪烁星辰)
  // ----------------------------------------------------------
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(CFG.starCount * 3);
  const starSizes = new Float32Array(CFG.starCount);
  const starPhases = new Float32Array(CFG.starCount);
  const starCols = new Float32Array(CFG.starCount * 3);

  for (let i = 0; i < CFG.starCount; i++) {
    const theta = rnd(-Math.PI * 0.49, Math.PI * 0.49);
    const elev = rnd(0.03, 0.88);
    const r = rnd(106, 182);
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
  // 4. 强烈弯曲盘旋、折褶飘动的 3D S型弧形极光帷幕（彻底告别平直横带！）
  // ----------------------------------------------------------
  function buildCurvedAuroraCurtain({ controlPts, curtainHeight, seedOffset, opacityScale }) {
    const curve = new THREE.CatmullRomCurve3(controlPts);
    const uSegs = 160;
    const vSegs = 26;

    const positions = [];
    const uvs = [];
    const indices = [];

    for (let j = 0; j <= vSegs; j++) {
      const v = j / vSegs;
      for (let i = 0; i <= uSegs; i++) {
        const u = i / uSegs;
        const basePt = curve.getPointAt(u);
        // 极光随高度向上略微向北/向天顶倾斜摇曳，形成立体折叠感
        const leanX = Math.sin(u * Math.PI * 3.0 + seedOffset) * v * 4.5;
        const leanZ = Math.cos(u * Math.PI * 2.5 + seedOffset) * v * 3.5;
        positions.push(
          basePt.x + leanX,
          basePt.y + v * curtainHeight,
          basePt.z + leanZ
        );
        uvs.push(u, v);
      }
    }
    const stride = uSegs + 1;
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < uSegs; i++) {
        const a = j * stride + i;
        const b = a + 1;
        const c = (j + 1) * stride + i;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uTime: sharedUniforms.uTime,
        uIntensity: sharedUniforms.uAuroraIntensity,
        uSeed: { value: seedOffset },
        uOpacityScale: { value: opacityScale }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uSeed;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vViewDir;
        varying vec3 vWorldNormal;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(uv.x * 9.0 - uTime * 0.35 + uSeed) * 2.2
                     + cos(uv.x * 15.0 + uTime * 0.24) * 1.1;
          p.x += wave * (0.35 + 0.65 * uv.y);
          p.z += cos(uv.x * 7.5 + uTime * 0.28 + uSeed) * 2.8 * (0.4 + 0.6 * uv.y);
          p.y += sin(uv.x * 6.0 - uTime * 0.22 + uSeed) * 1.4;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vViewDir = normalize(cameraPosition - wp.xyz);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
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
        varying vec3 vViewDir;
        varying vec3 vWorldNormal;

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
          float t = uTime * 0.16 + uSeed;
          float warp = fbm(vec2(vUv.x * 2.6 - t * 0.26, t * 0.16));
          float ridge = fbm(vec2(vUv.x * 3.8 + warp * 1.5 + t * 0.18, t * 0.12 + 3.1));

          float lowerRim = 0.10 + ridge * 0.26;
          float distAboveRim = vUv.y - lowerRim;

          float rimGlow = smoothstep(-0.08, 0.07, distAboveRim) * exp(-max(0.0, distAboveRim) * 2.65);
          float upperVeil = smoothstep(lowerRim - 0.04, lowerRim + 0.18, vUv.y) * smoothstep(0.99, 0.28, vUv.y);

          float rayN1 = vnoise(vec2(vUv.x * 46.0 + warp * 4.0 + t * 0.36, vUv.y * 1.15 - t * 0.18));
          float rayN2 = vnoise(vec2(vUv.x * 96.0 - warp * 2.2 - t * 0.24, vUv.y * 1.85 + 4.7));
          float silkRays = pow(rayN1 * 0.65 + rayN2 * 0.35, 1.55);

          float hMask = smoothstep(0.0, 0.20, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
          float vMask = smoothstep(0.01, 0.14, vUv.y) * smoothstep(1.0, 0.65, vUv.y);

          // 树尖正后方柔化透出微光，两侧极光绚烂折叠
          float centerAtten = mix(0.24, 1.0, smoothstep(2.5, 13.0, abs(vWorldPos.x)));

          vec3 emerald = vec3(0.10, 0.88, 0.62); // 底部明亮翡翠绿
          vec3 cyan    = vec3(0.09, 0.62, 0.78); // 中层冰青色
          vec3 violet  = vec3(0.56, 0.36, 0.82); // 顶端极淡梦幻极光紫粉边缘（与树体色调呼应）

          float heightGrad = clamp(distAboveRim * 1.75, 0.0, 1.0);
          vec3 col = mix(emerald, cyan, smoothstep(0.06, 0.50, heightGrad));
          col = mix(col, violet, smoothstep(0.48, 0.94, heightGrad) * 0.52);

          float density = (rimGlow * (0.72 + 0.78 * silkRays) + upperVeil * (0.30 + 0.55 * silkRays));
          // 柔和衰减极其锐利的掠射角防止过曝折痕，同时保持最低 0.55 底限绝不切出黑缝
          float ndv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
          float grazeSoft = mix(0.55, 1.0, smoothstep(0.0, 0.30, ndv));
          float alpha = density * hMask * vMask * centerAtten * grazeSoft * uIntensity * uOpacityScale;
          gl_FragColor = vec4(col * (0.90 + 0.45 * rimGlow), alpha);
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
    mesh.renderOrder = -6;
    scene.add(mesh);
  }

  // 主 S 型弯曲大波浪极光彩带（左高谷弯向中低凹弧、再大幅弓起延展向右上苍穹，转折平滑无生硬折叠缝）
  buildCurvedAuroraCurtain({
    controlPts: [
      new THREE.Vector3(-64, 17.5, -54),
      new THREE.Vector3(-38, 22.8, -68),
      new THREE.Vector3(-16, 13.0, -54),
      new THREE.Vector3( 4,  17.5, -62),
      new THREE.Vector3( 22, 12.6, -50),
      new THREE.Vector3( 42, 22.5, -62),
      new THREE.Vector3( 66, 16.0, -52)
    ],
    curtainHeight: 24.0,
    seedOffset: 1.5,
    opacityScale: 0.44
  });

  // 副错位波浪弧形极光帷幕（Z 转折平缓流畅，彻底消除背折黑条）
  buildCurvedAuroraCurtain({
    controlPts: [
      new THREE.Vector3(-58, 13.5, -64),
      new THREE.Vector3(-30, 20.5, -52),
      new THREE.Vector3(-6,  14.8, -66),
      new THREE.Vector3( 16, 21.5, -56),
      new THREE.Vector3( 36, 15.0, -68),
      new THREE.Vector3( 60, 21.2, -58)
    ],
    curtainHeight: 22.0,
    seedOffset: 7.2,
    opacityScale: 0.34
  });

  // ----------------------------------------------------------
  // 5. 地形函数：森林丘陵坡度（中央冰湖低平，两侧与后方起伏林坡）
  // ----------------------------------------------------------
  function getTerrainY(x, z) {
    const absX = Math.abs(x);
    const backFactor = clamp01((-z - 7.5) / 28.0);
    const sideFactor = clamp01((absX - 7.5) / 22.0);
    const ridgeNoise =
      Math.sin(x * 0.14 + z * 0.09) * 0.55 +
      Math.cos(x * 0.29 - z * 0.22) * 0.30 + 0.85;
    const hill = ridgeNoise * 2.15 * sideFactor * (0.25 + 0.75 * backFactor);
    return CFG.groundY + hill;
  }

  // ----------------------------------------------------------
  // 6. 丰富森林生态系统资产贴图生成器
  //    (3 种高细密云杉 + 2 种林下矮松常绿灌木丛 + 2 种冬日枝桠白桦/灌枝 + 石块/枯木剪影)
  // ----------------------------------------------------------
  function makeSeededRand(seedVal) {
    let s = (seedVal * 19937 + 9187) | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createSpruceSilhouetteTexture(variantSeed) {
    const W = 512, H = 768;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rand = makeSeededRand(variantSeed);
    const cx = W * 0.5;

    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.beginPath();
    ctx.moveTo(cx - 2, H * 0.04);
    ctx.lineTo(cx + 2, H * 0.04);
    ctx.lineTo(cx + 12, H * 0.99);
    ctx.lineTo(cx - 12, H * 0.99);
    ctx.closePath();
    ctx.fill();

    const tierCount = 34;
    for (let t = 0; t < tierCount; t++) {
      const f = t / (tierCount - 1);
      const baseY = H * (0.04 + f * 0.90);
      const maxSpan = W * (0.03 + Math.pow(f, 0.86) * 0.43) * (0.85 + rand() * 0.30);

      for (const dir of [-1, 1]) {
        const armLen = maxSpan * (0.76 + rand() * 0.34);
        const endX = cx + dir * armLen;
        const droopY = baseY + armLen * (0.18 + rand() * 0.22);
        const ctrlX = cx + dir * armLen * 0.54;
        const ctrlY = baseY + armLen * 0.05;

        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = Math.max(2.0, 5.5 - f * 1.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, baseY - 4);
        ctx.quadraticCurveTo(ctrlX, ctrlY, endX, droopY);
        ctx.stroke();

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

      const coreHalf = maxSpan * 0.44;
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
    return tex;
  }

  // 林下常绿矮松、刺柏灌木丛与林地苔原草丛贴图（让林底有地被和厚度）
  function createUndergrowthBushTexture(variantSeed) {
    const W = 512, H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rand = makeSeededRand(variantSeed);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.fillStyle = 'rgba(255,255,255,0.90)';

    // 画多簇横向隆起的矮灌木/雪灌团
    const mounds = 7;
    for (let m = 0; m < mounds; m++) {
      const mx = W * (0.14 + (m / (mounds - 1)) * 0.72) + (rand() - 0.5) * 36;
      const mh = H * (0.34 + (1.0 - Math.abs(m / (mounds - 1) - 0.5) * 1.6) * 0.42) * (0.75 + rand() * 0.4);
      const mr = 38 + rand() * 48;

      // 底部实体灌丛核
      ctx.beginPath();
      ctx.ellipse(mx, H * 0.96, mr, mh * 0.65, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      // 放射状茂密灌木细枝与针叶毛刺
      const sprigs = 28;
      for (let s = 0; s < sprigs; s++) {
        const ang = -Math.PI + (s / (sprigs - 1)) * Math.PI + (rand() - 0.5) * 0.14;
        const len = mr * (0.75 + rand() * 0.75);
        const sx = mx + Math.cos(ang) * len;
        const sy = H * 0.96 + Math.sin(ang) * mh * (0.85 + rand() * 0.5);
        ctx.lineWidth = 2.0 + rand() * 2.5;
        ctx.beginPath();
        ctx.moveTo(mx + (rand() - 0.5) * 20, H * 0.96);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        // 二级灌木分叉叶梢
        for (let f = 0; f < 2; f++) {
          const fa = ang + (rand() - 0.5) * 0.7;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sx * 0.75 + mx * 0.25, sy * 0.75 + H * 0.24);
          ctx.lineTo(sx + Math.cos(fa) * 14, sy + Math.sin(fa) * 12);
          ctx.stroke();
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  // 冬日阔叶/白桦枯枝树丛剪影（打破“全都是同一种针叶松”的单调感）
  function createWinterBirchTexture(variantSeed) {
    const W = 512, H = 640;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rand = makeSeededRand(variantSeed);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineCap = 'round';

    function drawBranch(x, y, len, angle, width, depth) {
      if (depth <= 0 || len < 6) return;
      const ex = x + Math.cos(angle) * len;
      const ey = y + Math.sin(angle) * len;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      const branches = depth > 3 ? 2 : 3;
      for (let i = 0; i < branches; i++) {
        const t = 0.45 + rand() * 0.55;
        const bx = x + (ex - x) * t;
        const by = y + (ey - y) * t;
        const spread = (i === 0 ? -1 : i === 1 ? 1 : (rand() - 0.5) * 2) * (0.28 + rand() * 0.36);
        drawBranch(bx, by, len * (0.58 + rand() * 0.22), angle + spread, width * 0.62, depth - 1);
      }
    }

    // 丛生多茎白桦/冷冬树灌
    const stems = 3;
    for (let k = 0; k < stems; k++) {
      const baseX = W * 0.5 + (k - 1) * 18;
      const lean = (k - 1) * 0.14 + (rand() - 0.5) * 0.08;
      drawBranch(baseX, H * 0.98, H * (0.28 + rand() * 0.08), -Math.PI * 0.5 + lean, 6.5, 5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  // 积雪林地岩石/枯木堆剪影
  function createForestBoulderTexture(variantSeed) {
    const W = 256, H = 160;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rand = makeSeededRand(variantSeed);

    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(W * 0.08, H * 0.96);
    const pts = 9;
    for (let i = 0; i <= pts; i++) {
      const f = i / pts;
      const rx = W * (0.10 + f * 0.80);
      const hEnv = Math.sin(f * Math.PI);
      const ry = H * (0.94 - hEnv * (0.48 + rand() * 0.24));
      ctx.lineTo(rx, ry);
    }
    ctx.lineTo(W * 0.92, H * 0.96);
    ctx.closePath();
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  const pineTextures = [101, 207, 319].map(createSpruceSilhouetteTexture);
  const bushTextures = [409, 521].map(createUndergrowthBushTexture);
  const birchTextures = [613, 739].map(createWinterBirchTexture);
  const rockTextures = [823, 911].map(createForestBoulderTexture);

  const forestGroup = new THREE.Group();
  const nearCol = new THREE.Color('#020711');
  const fogCol  = new THREE.Color('#0b203d');
  const cardGeo = new THREE.PlaneGeometry(1.0, 1.0);
  cardGeo.translate(0, 0.5, 0);

  function makeForestAssetMat(tex, depthMix, alphaBase = 0.96, snowCapTint = 0.14, highlightHex = '#1a416e') {
    const colBase = nearCol.clone().lerp(fogCol, depthMix);
    const colRim = colBase.clone().lerp(new THREE.Color(highlightHex), 0.35 + snowCapTint);
    return bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uAuroraIntensity: sharedUniforms.uAuroraIntensity,
        uTex: { value: tex },
        uColBase: { value: colBase },
        uColRim:  { value: colRim },
        uSnowCap: { value: snowCapTint },
        uAlpha:   { value: alphaBase - depthMix * 0.22 }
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
        uniform float uSnowCap;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(uTex, vUv);
          float alpha = tex.a * uAlpha * smoothstep(0.0, 0.04, vUv.y);
          if (alpha < 0.015) discard;

          float topGlow = smoothstep(0.26, 0.95, vUv.y);
          vec3 col = mix(uColBase, uColRim, topGlow * (0.48 + uSnowCap * 0.65));
          // 林梢与覆雪顶缘轻承星夜极光微辉，与黑暗地形拉出明暗层次
          col += vec3(0.04, 0.18, 0.18) * uAuroraIntensity * topGlow * 0.24;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    }), { uAuroraIntensity: sharedUniforms.uAuroraIntensity });
  }

  function buildPoolFor(texList, alphaBase, snowTint, highlightHex = '#1a416e') {
    const pool = [];
    for (let d = 0; d < 5; d++) {
      const dm = (d / 4) * 0.78;
      pool.push(texList.map((tex) => makeForestAssetMat(tex, dm, alphaBase, snowTint, highlightHex)));
    }
    return pool;
  }

  const pinePool  = buildPoolFor(pineTextures,  0.97, 0.10, '#183c66');
  const bushPool  = buildPoolFor(bushTextures,  0.95, 0.34, '#245282'); // 灌木顶缘微挂积雪月辉
  const birchPool = buildPoolFor(birchTextures, 0.92, 0.45, '#3b6492'); // 冬日银白桦枝梢映雪微亮
  const rockPool  = buildPoolFor(rockTextures,  0.96, 0.46, '#2a5684'); // 岸边覆雪林岩与倒木

  function placeAsset(pool, x, z, w, h, variantIdx, tiltZ, renderOrder = -3) {
    const depthFrac = clamp01((Math.abs(z) - 9) / 38);
    const dIdx = Math.min(4, Math.floor(depthFrac * 4.99));
    const mat = pool[dIdx][variantIdx % pool[dIdx].length];

    const mesh = new THREE.Mesh(cardGeo, mat);
    const y = getTerrainY(x, z) - 0.15;
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    mesh.rotation.z = tiltZ;
    mesh.rotation.y = x * -0.008;
    mesh.renderOrder = renderOrder;
    forestGroup.add(mesh);
  }

  // A) 高大针叶主林冠（36 对左右错落，覆盖近中远三景深）
  const leftSpruces = [
    [-11.0, -11.5, 4.6,  8.8], [-13.4, -15.5, 5.8, 11.4], [-15.8, -11.2, 4.4,  8.2],
    [-17.8, -20.0, 6.4, 12.6], [-19.8, -13.5, 5.2, 10.2], [-22.4, -25.5, 6.8, 13.4],
    [-24.0, -15.0, 5.0,  9.6], [-26.2, -21.0, 6.0, 12.0], [-28.4, -12.5, 5.4, 10.8],
    [-30.5, -29.0, 7.0, 13.8], [-32.8, -17.5, 5.8, 11.2], [-35.2, -24.5, 6.5, 12.6],
    [-37.8, -14.2, 5.4, 10.8], [-40.6, -31.5, 7.2, 14.0], [-43.2, -20.0, 6.2, 12.0],
    [-12.4, -27.5, 5.2, 10.0], [-15.8, -34.0, 5.8, 11.4], [-20.2, -37.5, 6.4, 12.6],
    [-26.5, -39.0, 6.8, 13.2], [-33.4, -41.0, 7.0, 13.6], [-41.4, -42.0, 7.4, 14.2],
    [-9.4,  -24.0, 4.0,  7.4], [-10.8, -32.0, 4.6,  8.6], [-18.4, -30.5, 5.6, 11.0],
    [-24.4, -33.5, 6.2, 12.2], [-35.8, -35.5, 6.6, 12.8], [-46.0, -28.0, 7.0, 13.4],
    [-8.2,  -38.0, 4.4,  8.0], [-14.8, -22.5, 5.4, 10.4], [-28.8, -35.0, 6.6, 12.8],
    [-48.0, -18.0, 6.2, 11.8], [-50.5, -36.0, 7.4, 14.4]
  ];
  leftSpruces.forEach(([x, z, w, h], idx) => {
    placeAsset(pinePool, x, z, w, h, idx, ((idx % 5) - 2) * 0.014, -3);
    const rx = -x + ((idx % 3) - 1) * 0.55;
    const rz = z + ((idx % 2) === 0 ? -0.9 : 0.7);
    placeAsset(pinePool, rx, rz, w * rnd(0.92, 1.06), h * rnd(0.92, 1.08), idx + 1, ((idx % 4) - 1.5) * 0.014, -3);
  });

  // B) 林间白桦/枯枝树灌（打破纯松树千篇一律的单调感，穿插在松树空隙与前景边缘）
  for (let i = 0; i < 28; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * rnd(10.0, 44.0);
    const z = rnd(-34.0, -10.5);
    const h = rnd(4.2, 7.8);
    placeAsset(birchPool, x, z, h * 0.78, h, i, rnd(-0.04, 0.04), -3);
  }

  // C) 林下密布常绿矮松与针叶灌木群（96 丛地被植被铺满左右林底与坡岸，消除裸露地面）
  for (let i = 0; i < 96; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * rnd(8.2, 48.0);
    const z = rnd(-36.0, -8.8);
    const w = rnd(3.2, 6.4);
    const h = rnd(1.3, 2.7);
    placeAsset(bushPool, x, z, w, h, i, rnd(-0.03, 0.03), -2);
  }

  // D) 积雪林岸砾石与倒木剪影（沿两侧湖湾与树根之间自然分布）
  for (let i = 0; i < 34; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * rnd(8.0, 38.0);
    const z = rnd(-26.0, -8.0);
    const w = rnd(1.8, 4.0);
    const h = rnd(0.7, 1.5);
    placeAsset(rockPool, x, z, w, h, i, rnd(-0.04, 0.04), -2);
  }

  scene.add(forestGroup);

  // ----------------------------------------------------------
  // 7. 流动的林间雾带与雪坡丘陵地面
  // ----------------------------------------------------------
  const shoreMistGeo = new THREE.PlaneGeometry(190, 26);
  const shoreMistMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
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
      uniform float uTime;
      uniform float uAuroraIntensity;
      uniform vec3 uMistCol;
      varying vec2 vUv;
      void main() {
        float xNorm = (vUv.x - 0.5) * 2.0;
        float coveClear = smoothstep(0.06, 0.24, abs(xNorm));
        float sideFade = smoothstep(1.0, 0.72, abs(xNorm));
        float vBell = sin(vUv.y * 3.14159265);
        float drift = 0.78 + 0.22 * sin(vUv.x * 14.0 - uTime * 0.22 + vUv.y * 4.0);
        vec3 col = uMistCol + vec3(0.02, 0.10, 0.12) * uAuroraIntensity * 0.22;
        float a = coveClear * sideFade * vBell * vBell * drift * 0.44;
        if (a < 0.004) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false
  }), {
    uTime: sharedUniforms.uTime,
    uAuroraIntensity: sharedUniforms.uAuroraIntensity
  });
  const shoreMist = new THREE.Mesh(shoreMistGeo, shoreMistMat);
  shoreMist.position.set(0, CFG.groundY + 2.1, -15.0);
  shoreMist.renderOrder = -2;
  scene.add(shoreMist);

  const farForestMist = new THREE.Mesh(shoreMistGeo, shoreMistMat);
  farForestMist.position.set(0, CFG.groundY + 3.2, -30.0);
  farForestMist.renderOrder = -4;
  scene.add(farForestMist);

  // ----------------------------------------------------------
  // 8. 起伏雪原林地 & 冰封镜面湖面
  // ----------------------------------------------------------
  const groundUniforms = {
    uTime: sharedUniforms.uTime,
    uAuroraIntensity: sharedUniforms.uAuroraIntensity,
    uTreeGlow: { value: 0 },
    uVortexGlow: { value: 0 },
    uIceCenter: { value: new THREE.Color('#020711') },
    uIceSnow:   { value: new THREE.Color('#0a1c36') }
  };

  const groundGeo = new THREE.PlaneGeometry(280, 160, 88, 52);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i) - 10; // 与 groundMesh z=-10 对齐
    const yWorld = getTerrainY(gx, gz);
    gPos.setY(i, yWorld - CFG.groundY);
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
        float n1 = iceNoise(vec2(vWorldPos.x * 0.35 + uTime * 0.16, vWorldPos.z * 0.95 - uTime * 0.10));
        float n2 = iceNoise(vec2(vWorldPos.x * 0.85 - uTime * 0.12, vWorldPos.z * 2.20 + uTime * 0.15));
        float shimmerTex = n1 * 0.62 + n2 * 0.38;

        // 从中央冰湖到两侧林坡雪地自然过渡（山坡雪地略显冻雪冰蓝微光，衬托深色森林灌木剪影）
        float hillSnow = smoothstep(0.05, 1.5, vWorldPos.y - (${CFG.groundY.toFixed(2)}));
        float snowMask = smoothstep(7.5, 34.0, dist);
        float farMist  = smoothstep(6.0, 56.0, -vWorldPos.z + 8.0);
        vec3 snowBankCol = vec3(0.009, 0.022, 0.048);
        vec3 col = mix(uIceCenter, uIceSnow, clamp(snowMask * 0.45 + farMist * 0.42, 0.0, 1.0));
        col = mix(col, snowBankCol, hillSnow * 0.65);

        // 阶段 2 星云倒影
        float vortexRefl = exp(-dist * 0.062) * uVortexGlow;
        col += vec3(0.10, 0.14, 0.22) * vortexRefl * (0.76 + 0.24 * shimmerTex);

        // 圣诞树底部点亮时水面显著增强的倒影水波光辉（暖香槟金、浅粉、冰蓝倒影波光随树点亮强烈映出）
        float underTreeX = exp(-(vWorldPos.x * vWorldPos.x) / 28.0);
        float underTreeZ = exp(-max(0.0, vWorldPos.z) * 0.14) * smoothstep(-10.0, 1.5, vWorldPos.z);
        float waterRippleSheen = 0.62 + 0.45 * shimmerTex + 0.18 * sin(vWorldPos.z * 2.2 - uTime * 1.8 + n1 * 2.5);
        vec3 treeIceCool = vec3(0.060, 0.118, 0.225);
        vec3 treeIceWarm = vec3(0.115, 0.082, 0.036);
        vec3 treeIceRose = vec3(0.075, 0.040, 0.068);
        col += (treeIceCool + (treeIceWarm + treeIceRose) * exp(-(vWorldPos.x * vWorldPos.x) / 14.0))
             * underTreeX * underTreeZ * waterRippleSheen * uTreeGlow * (1.0 - hillSnow);

        // 翡翠极光在冰湖上的动态波光倒影
        float auroraBand = smoothstep(2.0, 24.0, abs(vWorldPos.x)) * exp(-abs(vWorldPos.z + 4.0) * 0.045) * (1.0 - hillSnow * 0.7);
        float auroraShimmer = 0.52 + 0.48 * iceNoise(vec2(vWorldPos.x * 0.22 + uTime * 0.24, vWorldPos.z * 0.55));
        vec3 auroraRefl = mix(vec3(0.010, 0.108, 0.078), vec3(0.012, 0.066, 0.105), shimmerTex);
        col += auroraRefl * auroraBand * auroraShimmer * uAuroraIntensity * 0.85;

        col += vec3(0.003, 0.008, 0.018) * shimmerTex * exp(-dist * 0.04);

        float alpha = smoothstep(84.0, 18.0, dist) * 0.94;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false
  }), groundUniforms);

  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set(0, CFG.groundY, -10);
  groundMesh.renderOrder = -1;
  scene.add(groundMesh);

  // ----------------------------------------------------------
  // 9. 树脚冰晶舞台：薄的多边形冰台 + 三道不同亮度的刻线
  // ----------------------------------------------------------
  const iceDeckMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b2a4d,
    emissive: 0x082847,
    emissiveIntensity: 0.72,
    metalness: 0.24,
    roughness: 0.18,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    transparent: true,
    opacity: 0.90,
    depthWrite: true
  });
  const iceDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(8.55, 9.35, 0.22, 64, 2),
    iceDeckMat
  );
  iceDeck.position.set(0, CFG.groundY + 0.10, 0);
  iceDeck.renderOrder = 0;
  scene.add(iceDeck);

  const ringColors = [0x75d9ff, 0xb4eaff, 0xffd68a];
  const ringRadii = [6.90, 8.58, 10.20];
  const iceRings = ringRadii.map((radius, i) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.025, radius + 0.025, 128),
      new THREE.MeshBasicMaterial({
        color: ringColors[i],
        transparent: true,
        opacity: i === 2 ? 0.09 : 0.15 - i * 0.018,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, CFG.groundY + 0.225 + i * 0.006, 0);
    ring.renderOrder = 1;
    scene.add(ring);
    return ring;
  });

  function updateIceStage(time, glow = 0) {
    const safeGlow = Math.max(0, Math.min(1, glow));
    iceDeckMat.emissiveIntensity = 0.58 + safeGlow * 1.25;
    iceDeckMat.opacity = 0.82 + safeGlow * 0.10;
    iceRings.forEach((ring, i) => {
      const pulse = 1.0 + Math.sin(time * (0.72 + i * 0.16) + i * 1.7) * 0.014;
      ring.scale.setScalar(pulse);
      ring.material.opacity = (0.075 + safeGlow * 0.14) * (1.0 - i * 0.12);
    });
  }

  return {
    groundUniforms,
    forestGroup,
    updateIceStage
  };
}
