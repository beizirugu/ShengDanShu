import * as THREE from 'three';
import { rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 逐笔手写体发光祝福语 ("Merry Christmas") + 笔尖星尘 + 冰面波纹倒影
 * 对标参考视频 00:09–00:19：
 * - 大尺寸、极富笔锋韵律的刷毛花体 ("Alex Brush" / "Great Vibes")，纯净亮白附轻微外光晕
 * - 位置略高且前置 (POS.y = -1.60, z = 9.0)，大气叠加于圣诞树底部前缘之上，水波倒影清澈对应在下方
 */
export function createHandwritingText(scene, sharedUniforms, textures) {
  const TEXT_W = 2400;
  const TEXT_H = 380;

  const textCanvas = document.createElement('canvas');
  textCanvas.width = TEXT_W;
  textCanvas.height = TEXT_H;
  const textCtx = textCanvas.getContext('2d');

  const inkSampleCanvas = document.createElement('canvas');
  inkSampleCanvas.width = TEXT_W;
  inkSampleCanvas.height = TEXT_H;
  const inkSampleCtx = inkSampleCanvas.getContext('2d', { willReadFrequently: true });

  const textTexture = new THREE.CanvasTexture(textCanvas);
  textTexture.minFilter = THREE.LinearFilter;
  textTexture.magFilter = THREE.LinearFilter;

  // 对标视频花体比例与粗细韵律：Alex Brush / Great Vibes 组合大字号呈现饱满书写感
  const FONT_SPEC = '204px "Alex Brush", "Great Vibes", "Pinyon Script", "Segoe Script", cursive';
  let textBounds = { startX: 300, endX: 2100, width: 1800 };
  let lastProgress = -1;
  let inkColumnY = null;

  function configureCtx(ctx) {
    ctx.font = FONT_SPEC;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) {
      ctx.letterSpacing = '6px';
    }
  }

  function bakeMetrics() {
    const text = 'Merry Christmas';
    inkSampleCtx.clearRect(0, 0, TEXT_W, TEXT_H);
    configureCtx(inkSampleCtx);
    inkSampleCtx.fillStyle = '#ffffff';
    inkSampleCtx.fillText(text, TEXT_W / 2, TEXT_H / 2 + 10);

    const metrics = inkSampleCtx.measureText(text);
    const w = Math.max(680, metrics.width + 110);
    textBounds = {
      startX: Math.max(24, TEXT_W / 2 - w / 2),
      endX: Math.min(TEXT_W - 24, TEXT_W / 2 + w / 2),
      width: w
    };

    const img = inkSampleCtx.getImageData(0, 0, TEXT_W, TEXT_H).data;
    inkColumnY = new Float32Array(TEXT_W);
    let lastValidY = TEXT_H / 2;
    for (let x = 0; x < TEXT_W; x++) {
      let sumY = 0;
      let cnt = 0;
      for (let y = 0; y < TEXT_H; y += 2) {
        if (img[(y * TEXT_W + x) * 4 + 3] > 30) {
          sumY += y;
          cnt++;
        }
      }
      if (cnt > 0) lastValidY = sumY / cnt;
      inkColumnY[x] = lastValidY;
    }
  }

  Promise.allSettled([
    document.fonts.load('204px "Alex Brush"'),
    document.fonts.load('204px "Great Vibes"'),
    document.fonts.load('204px "Pinyon Script"')
  ]).then(() => {
    bakeMetrics();
    lastProgress = -1;
  });
  bakeMetrics();

  function renderProgress(progress) {
    const p = clamp01(progress);
    if (Math.abs(p - lastProgress) < 0.0015 && p < 1.0) return;
    if (lastProgress === 1.0 && p === 1.0) return;
    lastProgress = p;

    textCtx.clearRect(0, 0, TEXT_W, TEXT_H);
    if (p <= 0.001) {
      textTexture.needsUpdate = true;
      return;
    }

    const text = 'Merry Christmas';
    textCtx.save();
    configureCtx(textCtx);

    // 柔和冰雪白外光晕（提高叠加在圣诞树下摆前的清晰存在感，同时保持优雅弧度）
    textCtx.shadowColor = 'rgba(185, 228, 255, 0.72)';
    textCtx.shadowBlur = 12;
    textCtx.fillStyle = 'rgba(255, 255, 255, 0.98)';
    textCtx.fillText(text, TEXT_W / 2, TEXT_H / 2 + 10);

    // 额外叠加一遍锐白核心增强字体通透质感
    textCtx.shadowBlur = 0;
    textCtx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    textCtx.fillText(text, TEXT_W / 2, TEXT_H / 2 + 10);

    if (p < 0.999) {
      const feather = 68;
      const nibX = textBounds.startX + textBounds.width * p;
      textCtx.shadowColor = 'transparent';
      textCtx.globalCompositeOperation = 'destination-in';
      const grad = textCtx.createLinearGradient(nibX - feather, 0, nibX + 10, 0);
      grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      grad.addColorStop(0.65, 'rgba(255,255,255,0.65)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      textCtx.fillStyle = grad;
      textCtx.fillRect(0, 0, TEXT_W, TEXT_H);
    }
    textCtx.restore();
    textTexture.needsUpdate = true;
  }

  // 显著加大文字尺寸并前置到 z=9.0, y=-1.55，直接叠加在圣诞树下摆前缘（高度对标原视频！）
  const PLANE_W = 24.5;
  const PLANE_H = 3.95;
  const POS = new THREE.Vector3(0, -1.58, 9.0);

  const geo = new THREE.PlaneGeometry(PLANE_W, PLANE_H);
  const mat = new THREE.MeshBasicMaterial({
    map: textTexture,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    depthTest: false,
    opacity: 0
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(POS);
  mesh.renderOrder = 8;
  scene.add(mesh);

  // 冰面波纹倒影（对应紧贴在字体下方水面上）
  const reflAlphaUni = { value: 0 };
  const reflMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uTex: { value: textTexture },
      uAlpha: reflAlphaUni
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
      uniform sampler2D uTex;
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        float wave = sin(vUv.y * 28.0 + uTime * 2.2) * 0.008 * (1.0 - vUv.y);
        vec2 suv = vec2(vUv.x + wave, 1.0 - vUv.y);
        vec4 tex = texture2D(uTex, suv);
        float vFade = smoothstep(0.05, 0.95, vUv.y) * 0.34;
        float a = tex.a * vFade * uAlpha;
        if (a < 0.003) discard;
        gl_FragColor = vec4(tex.rgb * vec3(0.76, 0.90, 1.0), a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), {
    uTime: sharedUniforms.uTime,
    uAlpha: reflAlphaUni
  });

  const reflMesh = new THREE.Mesh(geo, reflMat);
  reflMesh.position.set(POS.x, POS.y - 2.35, POS.z);
  reflMesh.scale.y = 0.56;
  reflMesh.renderOrder = 1;
  scene.add(reflMesh);

  // 书写笔尖星尘粒子喷泉 (900 微粒)
  const dustCount = 900;
  const dPos = new Float32Array(dustCount * 3);
  const dVel = [];
  const dLife = new Float32Array(dustCount);
  const dSizes = new Float32Array(dustCount);
  let cursor = 0;

  for (let i = 0; i < dustCount; i++) {
    dPos[i * 3] = dPos[i * 3 + 1] = dPos[i * 3 + 2] = -999;
    dVel.push({ x: 0, y: 0, z: 0 });
    dLife[i] = 0;
    dSizes[i] = rnd(0.18, 0.46);
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('aLife', new THREE.BufferAttribute(dLife, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dSizes, 1));

  const dustMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: sharedUniforms.uPixelRatio,
      uTex: { value: textures.glowSharp }
    },
    vertexShader: `
      attribute float aLife;
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vLife;
      void main() {
        vLife = aLife;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (0.4 + 0.6 * aLife) * uPixelRatio * (68.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying float vLife;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * vLife;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.96, 0.99, 1.0) * 1.35, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), { uPixelRatio: sharedUniforms.uPixelRatio });

  const dustPts = new THREE.Points(dustGeo, dustMat);
  dustPts.frustumCulled = false;
  dustPts.renderOrder = 9;
  scene.add(dustPts);

  function emitPenSparkles(progress, count = 12) {
    const px = Math.round(textBounds.startX + textBounds.width * progress);
    const clampedPx = Math.max(0, Math.min(TEXT_W - 1, px));
    const py = inkColumnY ? inkColumnY[clampedPx] : TEXT_H / 2;

    const wx = POS.x + ((clampedPx / TEXT_W) - 0.5) * PLANE_W;
    const wy = POS.y + (0.5 - (py / TEXT_H)) * PLANE_H;
    const wz = POS.z + 0.16;

    for (let k = 0; k < count; k++) {
      const i = cursor;
      cursor = (cursor + 1) % dustCount;
      dPos[i * 3]     = wx + rnd(-0.20, 0.20);
      dPos[i * 3 + 1] = wy + rnd(-0.20, 0.20);
      dPos[i * 3 + 2] = wz + rnd(-0.14, 0.14);
      dVel[i].x = rnd(-0.85, 0.85);
      dVel[i].y = rnd(-1.55, 0.50);
      dVel[i].z = rnd(-0.35, 0.35);
      dLife[i] = 1.0;
    }
  }

  function updateDust(dt) {
    for (let i = 0; i < dustCount; i++) {
      if (dLife[i] > 0) {
        dLife[i] = Math.max(0, dLife[i] - dt * 0.82);
        dVel[i].y -= dt * 1.1;
        dPos[i * 3]     += dVel[i].x * dt;
        dPos[i * 3 + 1] += dVel[i].y * dt;
        dPos[i * 3 + 2] += dVel[i].z * dt;
      }
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.aLife.needsUpdate = true;
  }

  function reset() {
    mat.opacity = 0;
    reflAlphaUni.value = 0;
    lastProgress = -1;
    renderProgress(0);
    dLife.fill(0);
    dustGeo.attributes.aLife.needsUpdate = true;
  }

  return {
    renderProgress,
    emitPenSparkles,
    updateDust,
    setOpacity(val) {
      mat.opacity = val * 0.96;
      reflAlphaUni.value = val;
    },
    reset
  };
}
