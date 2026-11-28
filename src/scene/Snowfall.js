import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 冬夜分层白雪（对标参考视频末尾鲜明纯净的大/中/小纯白圆点雪花）+ 少量彩色飘落光尘粒子
 */
export function createSnowfall(scene, sharedUniforms, textures) {
  // ----------------------------------------------------------
  // 1. 9,500 颗分层纯净白雪圆点（涵盖醒目的前景大白点 + 密集立体中小雪点）
  // ----------------------------------------------------------
  const snowCount = CFG.snowCount;
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(snowCount * 3);
  const sSizes = new Float32Array(snowCount);
  const sSpeeds = new Float32Array(snowCount);
  const sPhases = new Float32Array(snowCount);
  const sAlphas = new Float32Array(snowCount);
  const sSharp = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    const tierRand = rnd(0, 1);
    let z, pxSizeBase, fallSpd, alphaBase, edgeSoft;

    if (tierRand < 0.14) {
      // 近景/中近景醒目大白雪点（参考视频末尾明显飘落的较大白色雪点 7px~16px）
      z = rnd(-4, 31);
      const zNorm = clamp01((z + 4) / 35);
      pxSizeBase = rnd(0.85, 1.55) * (0.75 + 0.55 * zNorm);
      fallSpd = rnd(1.8, 3.6);
      alphaBase = rnd(0.68, 0.96);
      edgeSoft = 0.0; // 柔和圆形散景雪斑外缘
    } else if (tierRand < 0.52) {
      // 中景清晰小白雪点（3.5px~7px）
      z = rnd(-18, 22);
      pxSizeBase = rnd(0.45, 0.80);
      fallSpd = rnd(1.5, 3.2);
      alphaBase = rnd(0.55, 0.90);
      edgeSoft = 0.5;
    } else {
      // 远景细腻雪雾微点（2px~3.8px）
      z = rnd(-26, 16);
      pxSizeBase = rnd(0.24, 0.44);
      fallSpd = rnd(1.1, 2.5);
      alphaBase = rnd(0.40, 0.78);
      edgeSoft = 1.0;
    }

    sPos[i * 3]     = rnd(-46, 46);
    sPos[i * 3 + 1] = rnd(CFG.groundY, 35);
    sPos[i * 3 + 2] = z;

    sSizes[i] = pxSizeBase;
    sSpeeds[i] = fallSpd;
    sPhases[i] = rnd(0, Math.PI * 2);
    sAlphas[i] = alphaBase;
    sSharp[i] = edgeSoft;
  }

  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSizes, 1));
  sGeo.setAttribute('aSpeed', new THREE.BufferAttribute(sSpeeds, 1));
  sGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhases, 1));
  sGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlphas, 1));
  sGeo.setAttribute('aSharp', new THREE.BufferAttribute(sSharp, 1));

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
      attribute float aSharp;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uGroundY;

      varying float vAlpha;
      varying float vSharp;

      void main() {
        vec3 p = position;
        float span = 35.0 - uGroundY;
        float fallen = mod((35.0 - p.y) + uTime * aSpeed, span);
        p.y = 35.0 - fallen;

        p.x += sin(uTime * (0.45 + fract(aPhase) * 0.42) + aPhase) * (1.4 + aSize * 0.5)
             + cos(uTime * 0.24 + aPhase * 2.1) * 0.6;
        p.z += cos(uTime * 0.36 + aPhase * 0.8) * 0.85;

        // 接近冰面平滑消失，近镜头防止贴脸过大阻塞视口
        float groundFade = smoothstep(uGroundY, uGroundY + 1.4, p.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float nearFade = smoothstep(2.0, 7.0, -mv.z);
        vAlpha = aAlpha * groundFade * nearFade;
        vSharp = aSharp;

        float rawPt = aSize * uPixelRatio * (135.0 / max(2.5, -mv.z));
        gl_PointSize = clamp(rawPt, 1.8, 17.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying float vAlpha;
      varying float vSharp;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        // 大白点拥有纯净软边缘，小雪点拥有更凝实的核心
        float innerStop = mix(0.20, 0.14, vSharp);
        float outerStop = mix(0.49, 0.50, vSharp);
        float dotShape = smoothstep(outerStop, innerStop, d);
        dotShape = pow(dotShape, mix(1.35, 1.0, vSharp));

        float a = dotShape * vAlpha * uIntensity * 0.94;
        if (a < 0.008) discard;
        gl_FragColor = vec4(vec3(0.97, 0.99, 1.0), a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), snowUniforms);

  const snowPts = new THREE.Points(sGeo, snowMat);
  snowPts.frustumCulled = false;
  snowPts.renderOrder = 7;
  snowPts.visible = false;
  scene.add(snowPts);

  // ----------------------------------------------------------
  // 2. 900 颗缓慢飘落的柔和彩色光尘粒子（暖金、浅粉、冰蓝浪漫氛围点缀）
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
    dSpd[i] = rnd(0.42, 1.05);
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
  dustPts.frustumCulled = false;
  dustPts.renderOrder = 7;
  dustPts.visible = false;
  scene.add(dustPts);

  function setIntensity(value) {
    const intensity = Math.max(0, Math.min(1, value));
    snowUniforms.uIntensity.value = intensity;
    snowPts.visible = intensity > 0.001;
    dustPts.visible = intensity > 0.35;
  }

  return { snowUniforms, setIntensity };
}
