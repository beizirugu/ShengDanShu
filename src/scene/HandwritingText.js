import * as THREE from 'three';
import { rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 逐笔手写体发光祝福语 ("Merry Christmas") + 超细腻笔尖星尘 + 冰面波纹倒影
 * 优化：使用纤细优雅的 Pinyon Script / Alex Brush 书法字体、2048px 超高清画布及克制外发光，
 * 确保字体纤细锐利、字母环圈不粘连，极佳可读性。
 */
export function createHandwritingText(scene, sharedUniforms, textures) {
  const TEXT_W = 2048;
  const TEXT_H = 320;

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

  const FONT_SPEC = '144px "Pinyon Script", "Alex Brush", "Great Vibes", "Segoe Script", cursive';
  let textBounds = { startX: 340, endX: 1708, width: 1368 };
  let lastProgress = -1;
  let inkColumnY = null;

  function configureCtx(ctx) {
    ctx.font = FONT_SPEC;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) {
      ctx.letterSpacing = '4px';
    }
  }

  function bakeMetrics() {
    const text = 'Merry Christmas';
    inkSampleCtx.clearRect(0, 0, TEXT_W, TEXT_H);
    configureCtx(inkSampleCtx);
    inkSampleCtx.fillStyle = '#ffffff';
    inkSampleCtx.fillText(text, TEXT_W / 2, TEXT_H / 2 + 6);

    const metrics = inkSampleCtx.measureText(text);
    const w = Math.max(540, metrics.width + 84);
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
    document.fonts.load('144px "Pinyon Script"'),
    document.fonts.load('144px "Alex Brush"')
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

    // 克制的外发光半径（仅 4px）与柔和亮白，防止 Bloom 过曝造成笔画粘连变粗
    textCtx.shadowColor = 'rgba(180, 225, 255, 0.45)';
    textCtx.shadowBlur = 5;
    textCtx.fillStyle = 'rgba(234, 245, 255, 0.94)';
    textCtx.fillText(text, TEXT_W / 2, TEXT_H / 2 + 6);

    if (p < 0.999) {
      const feather = 56;
      const nibX = textBounds.startX + textBounds.width * p;
      textCtx.shadowBlur = 0;
      textCtx.shadowColor = 'transparent';
      textCtx.globalCompositeOperation = 'destination-in';
      const grad = textCtx.createLinearGradient(nibX - feather, 0, nibX + 8, 0);
      grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      grad.addColorStop(0.65, 'rgba(255,255,255,0.65)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      textCtx.fillStyle = grad;
      textCtx.fillRect(0, 0, TEXT_W, TEXT_H);
    }
    textCtx.restore();
    textTexture.needsUpdate = true;
  }

  const PLANE_W = 16.2;
  const PLANE_H = 2.55;
  const POS = new THREE.Vector3(0, -3.9, 6.2);

  const geo = new THREE.PlaneGeometry(PLANE_W, PLANE_H);
  const mat = new THREE.MeshBasicMaterial({
    map: textTexture,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    opacity: 0
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(POS);
  mesh.renderOrder = 6;
  scene.add(mesh);

  // 冰面波纹倒影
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
        float wave = sin(vUv.y * 28.0 + uTime * 2.2) * 0.007 * (1.0 - vUv.y);
        vec2 suv = vec2(vUv.x + wave, 1.0 - vUv.y);
        vec4 tex = texture2D(uTex, suv);
        float vFade = smoothstep(0.05, 0.95, vUv.y) * 0.30;
        float a = tex.a * vFade * uAlpha;
        if (a < 0.003) discard;
        gl_FragColor = vec4(tex.rgb * vec3(0.76, 0.88, 1.0), a);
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
  reflMesh.position.set(POS.x, POS.y - 1.75, POS.z);
  reflMesh.scale.y = 0.60;
  reflMesh.renderOrder = 1;
  scene.add(reflMesh);

  // 超细腻书写笔尖星尘粒子喷泉 (750 细微星尘)
  const dustCount = 750;
  const dPos = new Float32Array(dustCount * 3);
  const dVel = [];
  const dLife = new Float32Array(dustCount);
  const dSizes = new Float32Array(dustCount);
  let cursor = 0;

  for (let i = 0; i < dustCount; i++) {
    dPos[i * 3] = dPos[i * 3 + 1] = dPos[i * 3 + 2] = -999;
    dVel.push({ x: 0, y: 0, z: 0 });
    dLife[i] = 0;
    dSizes[i] = rnd(0.15, 0.42);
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
        gl_PointSize = aSize * (0.4 + 0.6 * aLife) * uPixelRatio * (66.0 / max(1.0, -mv.z));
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
        gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * 1.35, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), { uPixelRatio: sharedUniforms.uPixelRatio });

  const dustPts = new THREE.Points(dustGeo, dustMat);
  dustPts.frustumCulled = false;
  dustPts.renderOrder = 7;
  scene.add(dustPts);

  function emitPenSparkles(progress, count = 10) {
    const px = Math.round(textBounds.startX + textBounds.width * progress);
    const clampedPx = Math.max(0, Math.min(TEXT_W - 1, px));
    const py = inkColumnY ? inkColumnY[clampedPx] : TEXT_H / 2;

    const wx = POS.x + ((clampedPx / TEXT_W) - 0.5) * PLANE_W;
    const wy = POS.y + (0.5 - (py / TEXT_H)) * PLANE_H;
    const wz = POS.z + 0.16;

    for (let k = 0; k < count; k++) {
      const i = cursor;
      cursor = (cursor + 1) % dustCount;
      dPos[i * 3]     = wx + rnd(-0.16, 0.16);
      dPos[i * 3 + 1] = wy + rnd(-0.16, 0.16);
      dPos[i * 3 + 2] = wz + rnd(-0.12, 0.12);
      dVel[i].x = rnd(-0.75, 0.75);
      dVel[i].y = rnd(-1.45, 0.45);
      dVel[i].z = rnd(-0.35, 0.35);
      dLife[i] = 1.0;
    }
  }

  function updateDust(dt) {
    for (let i = 0; i < dustCount; i++) {
      if (dLife[i] > 0) {
        dLife[i] = Math.max(0, dLife[i] - dt * 0.85);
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
      mat.opacity = val * 0.90;
      reflAlphaUni.value = val;
    },
    reset
  };
}
