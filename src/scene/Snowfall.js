import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 寒夜漫天细腻微雪（大量清晰小小纯白点）+ 少量缓慢飘落的彩色光尘微粒
 */
export function createSnowfall(scene, sharedUniforms, textures) {
  // ----------------------------------------------------------
  // 1. 14,000 颗清晰锐利小小纯白雪点（采用解析圆点着色器确保遥远景深也能清晰显现）
  // ----------------------------------------------------------
  const snowCount = CFG.snowCount;
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(snowCount * 3);
  const sSizes = new Float32Array(snowCount);
  const sSpeeds = new Float32Array(snowCount);
  const sPhases = new Float32Array(snowCount);
  const sAlphas = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    const z = rnd(-24, 33);
    const zNorm = clamp01((z + 24) / 57);
    sPos[i * 3]     = rnd(-46, 46);
    sPos[i * 3 + 1] = rnd(CFG.groundY, 34);
    sPos[i * 3 + 2] = z;

    // 微小清晰的白色雪点尺寸，少量近处飘雪略大一点形成柔和层次
    sSizes[i] = zNorm > 0.86 ? rnd(0.32, 0.50) : rnd(0.20, 0.36);
    sSpeeds[i] = rnd(1.5, 4.0) * (0.65 + 0.55 * zNorm);
    sPhases[i] = rnd(0, Math.PI * 2);
    sAlphas[i] = (0.55 + 0.45 * rnd(0, 1)) * (0.50 + 0.50 * zNorm);
  }

  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSizes, 1));
  sGeo.setAttribute('aSpeed', new THREE.BufferAttribute(sSpeeds, 1));
  sGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhases, 1));
  sGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlphas, 1));

  const snowUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uGroundY: sharedUniforms.uGroundY,
    uIntensity: { value: 0 }
  };

  const snowMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aAlpha;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uGroundY;

      varying float vAlpha;

      void main() {
        vec3 p = position;
        float span = 34.0 - uGroundY;
        float fallen = mod((34.0 - p.y) + uTime * aSpeed, span);
        p.y = 34.0 - fallen;

        // 柔和多向湍流横风
        p.x += sin(uTime * (0.48 + fract(aPhase) * 0.45) + aPhase) * 1.65
             + cos(uTime * 0.25 + aPhase * 2.3) * 0.65;
        p.z += cos(uTime * 0.38 + aPhase * 0.8) * 0.9;

        float groundFade = smoothstep(uGroundY, uGroundY + 1.2, p.y);
        vAlpha = aAlpha * groundFade;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (88.0 / max(1.0, -mv.z)), 1.7, 4.4);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        // 清晰小小白点核心 + 极轻外缘柔化，避免被贴图二次稀释丢失亮度
        float dotShape = smoothstep(0.50, 0.14, d);
        float a = dotShape * vAlpha * uIntensity * 0.95;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.97, 0.99, 1.0), a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), snowUniforms);

  const snowPts = new THREE.Points(sGeo, snowMat);
  snowPts.renderOrder = 7;
  scene.add(snowPts);

  // ----------------------------------------------------------
  // 2. 950 颗缓慢飘落的柔和彩色光尘微粒（暖金、浅粉、冰蓝浪漫点缀）
  // ----------------------------------------------------------
  const dCount = CFG.ambientDustCount;
  const dGeo = new THREE.BufferGeometry();
  const dPos = new Float32Array(dCount * 3);
  const dCol = new Float32Array(dCount * 3);
  const dSize = new Float32Array(dCount);
  const dPhase = new Float32Array(dCount);
  const dSpd = new Float32Array(dCount);

  const palDust = [
    new THREE.Color('#ffe088'),
    new THREE.Color('#ffb2d6'),
    new THREE.Color('#96d8ff')
  ];

  for (let i = 0; i < dCount; i++) {
    dPos[i * 3]     = rnd(-28, 28);
    dPos[i * 3 + 1] = rnd(CFG.groundY + 0.5, 24);
    dPos[i * 3 + 2] = rnd(-14, 24);
    const c = palDust[i % palDust.length];
    dCol[i * 3] = c.r; dCol[i * 3 + 1] = c.g; dCol[i * 3 + 2] = c.b;
    dSize[i] = rnd(0.24, 0.54);
    dPhase[i] = rnd(0, Math.PI * 2);
    dSpd[i] = rnd(0.42, 1.10);
  }

  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('aColor', new THREE.BufferAttribute(dCol, 3));
  dGeo.setAttribute('aSize', new THREE.BufferAttribute(dSize, 1));
  dGeo.setAttribute('aPhase', new THREE.BufferAttribute(dPhase, 1));
  dGeo.setAttribute('aSpeed', new THREE.BufferAttribute(dSpd, 1));

  const dustMat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      ...snowUniforms,
      uTex: { value: textures.glow }
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uGroundY;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vec3 p = position;
        float span = 24.0 - uGroundY;
        float fallen = mod((24.0 - p.y) + uTime * aSpeed, span);
        p.y = 24.0 - fallen;
        p.x += sin(uTime * 0.42 + aPhase) * 2.2;
        p.z += cos(uTime * 0.35 + aPhase * 1.3) * 1.6;
        float twinkle = 0.45 + 0.55 * sin(uTime * 2.2 + aPhase * 3.0);
        vAlpha = twinkle * smoothstep(uGroundY, uGroundY + 1.8, p.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (74.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uIntensity;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * vAlpha * smoothstep(0.35, 1.0, uIntensity) * 0.72;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor * 1.25, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), snowUniforms);

  const dustPts = new THREE.Points(dGeo, dustMat);
  dustPts.renderOrder = 7;
  scene.add(dustPts);

  return { snowUniforms };
}
