import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 构建 3D 冰晶粒子圣诞树主体：
 * 1) 60,000 颗 9 层错落垂坠松枝冰晶微粒：全屏漩涡爆发 -> 聚拢升腾 -> 先汇集成暗银冰晶树轮廓 -> 再自下而上璀璨点亮
 * 2) 6,500 颗内部柔光体积微粒
 * 3) 1,450 颗暖香槟金与冰蓝彩灯（随自下而上点亮波浪渐次点亮）
 * 4) 2 条自然弯曲起伏（波浪垂坠感）的丝光星尘螺旋飘带（柔边高斯管芯 + 2,400 伴随星尘微粒）
 * 5) 柔和雾化波纹冰面倒影（去除生硬直线倒影，保留晶莹散点与微光波纹反射）
 */
export function createCrystalTree(scene, sharedUniforms, textures) {
  const H = CFG.treeHeight;
  const R = CFG.treeBaseRadius;
  const layers = CFG.treeLayers;

  const treeUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uGroundY: sharedUniforms.uGroundY,
    uVortexExpand: { value: 0 },
    uVortexCondense: { value: 0 },
    uVortexSpin: { value: 0 },
    uPillarLift: { value: 0 },
    uGatherTree: { value: 0 },     // 先汇聚成形（未完全点亮，暗冰蓝剪影粒子树）
    uLightSweep: { value: 0 },     // 再自下而上光浪点亮全树
    uAlpha: { value: 0 },
    uTreeHeight: { value: H },
    uTreeBaseY: { value: CFG.treeBaseY },
    uTreeBaseR: { value: R }
  };

  // ----------------------------------------------------------
  // 1. 生成 60,000 超细腻冰晶微粒（支持全屏级爆炸坐标 -> 聚拢树体）
  // ----------------------------------------------------------
  function buildFoliageGeometry(count, isMistCore) {
    const targetPos = new Float32Array(count * 3);
    const vortexPos = new Float32Array(count * 3);
    const randomAttr = new Float32Array(count * 4);
    const sizes = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const colCore = new THREE.Color('#9fd0ff');
    const colMid  = new THREE.Color('#eaf5ff');
    const colTip  = new THREE.Color('#ffffff');

    const maxExpR = CFG.explosionRadius; // ~23.8，接近全屏左右边缘

    for (let i = 0; i < count; i++) {
      const kBot = Math.min(layers - 1, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.72)) * layers));
      const tierStart = kBot / layers;
      const tierSpan = 1.0 / layers;

      const rho = isMistCore ? Math.pow(rnd(0, 1), 0.85) * 0.72 : Math.pow(rnd(0, 1), 0.50);
      const numBoughs = Math.round(11 - kBot * 0.55);
      const tierRotOffset = kBot * 0.65;
      const theta = rnd(0, Math.PI * 2);

      const lobe = 0.74 + 0.26 * (0.5 + 0.5 * Math.cos(theta * numBoughs + tierRotOffset));
      const yInTier = 1.0 - rho * 0.78 - Math.pow(rho, 1.80) * 0.50;
      const yNorm = clamp01(tierStart + tierSpan * yInTier + rnd(-0.008, 0.008));

      const tierOverallY = tierStart + tierSpan * 0.5;
      const coneAtTier = 1.0 - Math.pow(tierOverallY, 0.94) * 0.92;
      const tierFlare = isMistCore ? (0.18 + 0.72 * rho) : (0.24 + 0.94 * Math.pow(rho, 0.78));
      const r = Math.max(0.05, R * coneAtTier * tierFlare * lobe * (1.0 + rnd(-0.08, 0.08)));

      targetPos[i * 3]     = r * Math.cos(theta);
      targetPos[i * 3 + 1] = CFG.treeBaseY + yNorm * H;
      targetPos[i * 3 + 2] = r * Math.sin(theta);

      // 阶段 2 宽广全屏级银河星云漩涡位置（5 条主旋臂 + 外缘满屏飞溅弧）
      const arm = i % 5;
      const isSplashHalo = rnd(0, 1) > 0.82;
      const vRad = isSplashHalo
        ? rnd(16.0, maxExpR + 1.4)
        : 0.45 + Math.pow(rnd(0, 1), 0.92) * (maxExpR * 0.94);
      const vAng = (arm / 5) * Math.PI * 2 + vRad * 0.34 + rnd(-0.68, 0.68);
      vortexPos[i * 3]     = vRad * Math.cos(vAng);
      vortexPos[i * 3 + 1] = CFG.treeBaseY + 0.35 + (1.0 - clamp01(vRad / maxExpR)) * 2.15 + rnd(-0.45, 0.65);
      vortexPos[i * 3 + 2] = vRad * Math.sin(vAng);

      randomAttr[i * 4]     = rnd(0, Math.PI * 2);
      randomAttr[i * 4 + 1] = rnd(0.9, 2.3);
      randomAttr[i * 4 + 2] = yNorm;
      randomAttr[i * 4 + 3] = rnd(-1.4, 1.4);

      const c = new THREE.Color();
      if (isMistCore) {
        c.copy(colCore).lerp(colMid, rnd(0.2, 0.8));
        sizes[i] = rnd(1.15, 2.20);
      } else if (rho > 0.78 && lobe > 0.80) {
        c.copy(colTip);
        sizes[i] = rnd(0.26, 0.52);
      } else if (rho > 0.44) {
        c.copy(colMid).lerp(colTip, rnd(0, 0.55));
        sizes[i] = rnd(0.20, 0.40);
      } else {
        c.copy(colCore).lerp(colMid, rnd(0, 0.45));
        sizes[i] = rnd(0.16, 0.36);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(targetPos, 3));
    geo.setAttribute('aTargetPos', new THREE.BufferAttribute(targetPos, 3));
    geo.setAttribute('aVortexPos', new THREE.BufferAttribute(vortexPos, 3));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(randomAttr, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  function makeFoliageMat(tex, isReflection, opacityMul) {
    return bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        ...treeUniforms,
        uTex: { value: tex },
        uIsReflection: { value: isReflection ? 1.0 : 0.0 },
        uOpacityMul: { value: opacityMul }
      },
      vertexShader: `
        attribute vec3 aTargetPos;
        attribute vec3 aVortexPos;
        attribute vec4 aRandom;
        attribute float aSize;
        attribute vec3 aColor;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uGroundY;
        uniform float uVortexExpand;
        uniform float uVortexCondense;
        uniform float uVortexSpin;
        uniform float uPillarLift;
        uniform float uGatherTree;
        uniform float uLightSweep;
        uniform float uTreeHeight;
        uniform float uTreeBaseY;
        uniform float uTreeBaseR;
        uniform float uIsReflection;
        uniform float uOpacityMul;

        varying vec3 vColor;
        varying float vBright;
        varying float vReflFade;

        vec3 rotateY(vec3 p, float ang) {
          float c = cos(ang);
          float s = sin(ang);
          return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
        }

        void main() {
          float phase = aRandom.x;
          float speed = aRandom.y;
          float hFrac = aRandom.z;
          float swirlOff = aRandom.w;

          // Step A：宽广全屏爆炸漩涡 -> 向心聚拢为翻涌白雾
          float expandScale = mix(0.05, 1.0, uVortexExpand);
          float condenseScale = mix(1.0, 0.34, uVortexCondense);
          vec3 vPos = aVortexPos;
          vPos.xz *= expandScale * condenseScale;
          vPos.y = mix(uTreeBaseY + 0.25, aVortexPos.y, uVortexExpand);
          vPos.y += sin(uTime * 3.0 + phase) * 0.35 * uVortexCondense;
          vPos = rotateY(vPos, uVortexSpin + swirlOff * 0.28);

          // Step B：上升抽离成冰蓝雾柱轮廓
          float ghostR = uTreeBaseR * (1.0 - hFrac * 0.90) * (0.48 + 0.22 * sin(phase * 3.0));
          float ghostAng = uVortexSpin * 0.65 + phase * 2.0 + hFrac * 6.0;
          vec3 ghostPos = vec3(
            ghostR * cos(ghostAng),
            uTreeBaseY + hFrac * uTreeHeight + sin(uTime * 2.2 + phase) * 0.25,
            ghostR * sin(ghostAng)
          );
          vec3 pillarPos = mix(vPos, ghostPos, uPillarLift);

          // Step C：粒子先螺旋收敛汇聚至完整圣诞树三维形态（uGatherTree: 0 -> 1）
          float gatherProg = smoothstep(hFrac * 0.22, hFrac * 0.22 + 0.78, uGatherTree);
          vec3 spiralPull = rotateY(aTargetPos, (1.0 - gatherProg) * 1.65 * swirlOff);
          vec3 finalPos = mix(pillarPos, spiralPull, gatherProg);

          // Step D：全树已成型后，璀璨光浪再自下而上依次点亮每一层结晶（uLightSweep: 0 -> 1）
          float lit = smoothstep(hFrac * 0.84, hFrac * 0.84 + 0.16, uLightSweep);
          float waveDist = abs((uLightSweep * 1.04 - 0.04) - hFrac * 0.88);
          float waveFlash = exp(-waveDist * waveDist * 115.0) * smoothstep(0.0, 0.08, uLightSweep) * (1.0 - smoothstep(0.95, 1.02, uLightSweep));

          vec3 mistWhite = vec3(0.96, 0.98, 1.0);
          vec3 dimCrystal = vec3(0.42, 0.66, 0.92); // 刚汇集成树时偏暗冷冰蓝剪影感

          // 未聚拢前为白/幽蓝星雾，聚拢成形后先显露暗冷幽蓝树形，再由点亮光浪激活全亮水晶色
          vec3 preLitCol = mix(mix(mistWhite, vec3(0.58, 0.86, 1.0), uPillarLift * 0.85), dimCrystal, gatherProg);
          vColor = mix(preLitCol, aColor, lit);
          vColor += vec3(0.70, 0.92, 1.0) * waveFlash * 0.85;

          float twinkle = 0.75 + 0.25 * sin(uTime * speed + phase);
          float dimOrLitAlpha = mix(mix(1.0, 0.34, gatherProg), 1.0, lit) + waveFlash * 0.55;
          float topDim = (uOpacityMul < 0.5 ? smoothstep(1.06, 0.56, hFrac) : mix(1.0, 0.74, smoothstep(0.68, 1.0, hFrac)));
          vBright = twinkle * dimOrLitAlpha * topDim;

          vReflFade = 1.0;
          if (uIsReflection > 0.5) {
            finalPos.y = uGroundY - (finalPos.y - uGroundY);
            float depth = max(0.0, uGroundY - finalPos.y);
            // 冰湖磨砂散射：随机横向柔化 + 微弱水波飘移，消除规整条纹
            finalPos.x += sin(phase * 17.3 + swirlOff * 5.0) * (0.08 + depth * 0.045)
                        + sin(finalPos.z * 1.4 + uTime * 1.3) * 0.08;
            vReflFade = step(finalPos.y, uGroundY + 0.05) * exp(-depth * 0.46) * (0.26 + 0.74 * lit);
          }

          vec4 mv = modelViewMatrix * vec4(finalPos, 1.0);
          float pSize = aSize * mix(0.88, 1.0, lit) * (1.0 + waveFlash * 0.55);
          gl_PointSize = pSize * uPixelRatio * (66.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uAlpha;
        uniform float uIsReflection;
        uniform float uOpacityMul;
        varying vec3 vColor;
        varying float vBright;
        varying float vReflFade;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float reflScale = uIsReflection > 0.5 ? 0.28 * vReflFade : 1.0;
          float a = t.a * uAlpha * vBright * reflScale * uOpacityMul;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vColor * (1.08 + 0.14 * vBright), a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), treeUniforms);
  }

  const treeGroup = new THREE.Group();
  const reflectionGroup = new THREE.Group();

  const crystalGeo = buildFoliageGeometry(CFG.treeParticles, false);
  const mistCoreGeo = buildFoliageGeometry(CFG.treeCoreWisps, true);

  const treePoints = new THREE.Points(crystalGeo, makeFoliageMat(textures.glow, false, 1.0));
  treePoints.frustumCulled = false;
  treePoints.renderOrder = 2;
  treeGroup.add(treePoints);

  const mistPoints = new THREE.Points(mistCoreGeo, makeFoliageMat(textures.mist, false, 0.135));
  mistPoints.frustumCulled = false;
  mistPoints.renderOrder = 1;
  treeGroup.add(mistPoints);

  const reflTreePoints = new THREE.Points(crystalGeo, makeFoliageMat(textures.glow, true, 1.0));
  reflTreePoints.frustumCulled = false;
  reflTreePoints.renderOrder = 0;
  reflectionGroup.add(reflTreePoints);

  const reflMistPoints = new THREE.Points(mistCoreGeo, makeFoliageMat(textures.mist, true, 0.10));
  reflMistPoints.frustumCulled = false;
  reflMistPoints.renderOrder = 0;
  reflectionGroup.add(reflMistPoints);

  // ----------------------------------------------------------
  // 2. 暖香槟金与冰蓝彩灯（1,450 颗，随光浪自下而上依次点亮）
  // ----------------------------------------------------------
  const fCount = CFG.fairyLights;
  const fPos = new Float32Array(fCount * 3);
  const fCols = new Float32Array(fCount * 3);
  const fSizes = new Float32Array(fCount);
  const fPhases = new Float32Array(fCount);
  const fHFracs = new Float32Array(fCount);

  const gold1 = new THREE.Color('#ffd67a');
  const gold2 = new THREE.Color('#ffbe4d');
  const iceGem = new THREE.Color('#66c8ff');

  for (let i = 0; i < fCount; i++) {
    const kBot = Math.min(layers - 1, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.76)) * layers));
    const tierStart = kBot / layers;
    const tierSpan = 1.0 / layers;
    const rho = rnd(0.58, 1.03);
    const numBoughs = Math.round(11 - kBot * 0.55);
    const theta = rnd(0, Math.PI * 2);
    const lobe = 0.74 + 0.26 * (0.5 + 0.5 * Math.cos(theta * numBoughs + kBot * 0.65));

    const yInTier = 1.0 - rho * 0.78 - Math.pow(rho, 1.80) * 0.50;
    const yNorm = clamp01(tierStart + tierSpan * yInTier);
    const tierOverallY = tierStart + tierSpan * 0.5;
    const coneAtTier = 1.0 - Math.pow(tierOverallY, 0.94) * 0.92;
    const tierFlare = 0.24 + 0.94 * Math.pow(rho, 0.78);
    const r = Math.max(0.12, R * coneAtTier * tierFlare * lobe);

    fPos[i * 3]     = r * Math.cos(theta);
    fPos[i * 3 + 1] = CFG.treeBaseY + yNorm * H;
    fPos[i * 3 + 2] = r * Math.sin(theta);
    fHFracs[i] = yNorm;

    const c = new THREE.Color();
    if (rnd(0, 1) > 0.16) {
      c.copy(gold1).lerp(gold2, rnd(0, 1));
      fSizes[i] = rnd(0.46, 0.95);
    } else {
      c.copy(iceGem);
      fSizes[i] = rnd(0.40, 0.76);
    }
    fCols[i * 3] = c.r; fCols[i * 3 + 1] = c.g; fCols[i * 3 + 2] = c.b;
    fPhases[i] = rnd(0, Math.PI * 2);
  }

  const fairyGeo = new THREE.BufferGeometry();
  fairyGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  fairyGeo.setAttribute('aColor', new THREE.BufferAttribute(fCols, 3));
  fairyGeo.setAttribute('aSize', new THREE.BufferAttribute(fSizes, 1));
  fairyGeo.setAttribute('aPhase', new THREE.BufferAttribute(fPhases, 1));
  fairyGeo.setAttribute('aHeightFrac', new THREE.BufferAttribute(fHFracs, 1));

  const fairyUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uGroundY: sharedUniforms.uGroundY,
    uSweep: { value: 0 },
    uAlpha: { value: 0 }
  };

  function makeFairyMat(isReflection) {
    return bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        ...fairyUniforms,
        uTex: { value: textures.glow },
        uIsReflection: { value: isReflection ? 1.0 : 0.0 }
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aHeightFrac;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uGroundY;
        uniform float uSweep;
        uniform float uIsReflection;

        varying vec3 vColor;
        varying float vVis;

        void main() {
          vColor = aColor;
          float reveal = smoothstep(aHeightFrac * 0.84, aHeightFrac * 0.84 + 0.16, uSweep);
          float twinkle = 0.45 + 0.55 * sin(uTime * (1.8 + fract(aPhase) * 1.4) + aPhase);
          vVis = reveal * (0.68 + 0.52 * twinkle);

          vec3 p = position;
          if (uIsReflection > 0.5) {
            p.y = uGroundY - (p.y - uGroundY);
            float depth = max(0.0, uGroundY - p.y);
            p.x += sin(p.z * 2.4 + depth * 1.4 + uTime * 1.8) * (0.09 + depth * 0.032);
            vVis *= step(p.y, uGroundY + 0.05) * exp(-depth * 0.44) * 0.34;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * (0.75 + 0.4 * twinkle) * reveal * uPixelRatio * (82.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uAlpha;
        varying vec3 vColor;
        varying float vVis;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float a = t.a * uAlpha * vVis;
          if (a < 0.005) discard;
          gl_FragColor = vec4(vColor * 1.38, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), fairyUniforms);
  }

  const lightsPoints = new THREE.Points(fairyGeo, makeFairyMat(false));
  lightsPoints.renderOrder = 3;
  treeGroup.add(lightsPoints);

  const reflLightsPoints = new THREE.Points(fairyGeo, makeFairyMat(true));
  reflLightsPoints.renderOrder = 0;
  reflectionGroup.add(reflLightsPoints);

  // ----------------------------------------------------------
  // 3. 自然弯曲起伏、如星尘轻纱般缠绕的柔边发光丝带（去除生硬激光管感与水面线条倒影）
  // ----------------------------------------------------------
  const ribbonUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uProgress: { value: 0 },
    uPreOutline: { value: 0 }, // 汇集成树时先浮现极淡冷幽光路，再被自下而上点亮
    uAlpha: { value: 0 }
  };

  function addOrganicGarlandRibbon(colBotHex, colTopHex, offsetAng, phaseSeed, tubeRadius) {
    const pts = [];
    const sampleN = 240;
    for (let i = 0; i <= sampleN; i++) {
      const t = i / sampleN;
      const baseAngle = t * CFG.spiralTurns * Math.PI * 2 + offsetAng;
      // 更显著的丝带角度波浪与有机偏心，打破刻板等距圆柱螺线
      const angle = baseAngle + Math.sin(t * Math.PI * 5.0 + phaseSeed) * 0.24;

      // 明显的花环波浪悬垂弧度，绕树自然弯曲起伏
      const swagY =
        Math.sin(t * CFG.spiralTurns * Math.PI * 3.0 + phaseSeed * 1.5) * 0.62 * (1.0 - t * 0.58) +
        Math.cos(angle * 2.5 + t * 6.0) * 0.24 * (1.0 - t * 0.45);
      const y = clamp01(t) * H + CFG.treeBaseY + swagY;

      // 半径随树层深浅波浪舒展，贴合雪枝轮廓内外穿梭
      const baseCone = R * (1.0 - Math.pow(t, 0.94) * 0.93);
      const radialWave = 1.0 + 0.14 * Math.sin(t * 15.0 + phaseSeed) + 0.085 * Math.cos(angle * 2.0 + phaseSeed * 1.2);
      const r = Math.max(0.08, baseCone * 0.98 * radialWave + 0.06);

      pts.push(new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 680, tubeRadius, 8, false);

    // 柔边高斯截面光丝 Shader：边缘菲涅耳渐消为 0，并随流动星光脉动，完全消除激光管硬边
    const tubeMat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        ...ribbonUniforms,
        uColBot: { value: new THREE.Color(colBotHex) },
        uColTop: { value: new THREE.Color(colTopHex) }
      },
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
        uniform float uTime;
        uniform float uProgress;
        uniform float uPreOutline;
        uniform float uAlpha;
        uniform vec3 uColBot;
        uniform vec3 uColTop;

        varying float vU;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          // 汇集成树期先呈现极细淡冷蓝轨痕，光浪经过后全面点亮
          float litReveal = smoothstep(vU - 0.025, vU, uProgress);
          float preVis = uPreOutline * 0.16;
          float reveal = max(preVis, litReveal);

          // 截面高斯柔化（正对视线最亮，边缘迅速羽化成柔和光晕，绝无激光硬边）
          float ndv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
          float softProfile = pow(ndv, 1.85);

          float tipBoost = exp(-abs(vU - uProgress) * 24.0) * smoothstep(0.01, 0.08, uProgress) * (1.0 - smoothstep(0.95, 1.0, uProgress));
          float flowWave = 0.72 + 0.28 * sin(uTime * 3.2 - vU * 24.0);
          float sparkleMod = 0.78 + 0.22 * sin(vU * 140.0 + uTime * 4.5);

          float topAtten = mix(1.0, 0.56, smoothstep(0.68, 1.0, vU));
          vec3 preCol = vec3(0.42, 0.72, 1.0);
          vec3 litCol = mix(uColBot, uColTop, vU);
          vec3 col = mix(preCol, litCol, litReveal) * (1.28 * flowWave * sparkleMod + tipBoost * 1.45) * topAtten;

          float a = softProfile * (reveal * 0.84 + tipBoost * 0.75) * uAlpha * topAtten;
          if (a < 0.003) discard;
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), ribbonUniforms);

    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    tubeMesh.renderOrder = 4;
    treeGroup.add(tubeMesh);

    // 丝带核心与周围飘散的超细腻伴随星尘粒子（使光带具有颗粒织锦感而非实心电子线）
    const haloN = 1900;
    const hPos = new Float32Array(haloN * 3);
    const hT = new Float32Array(haloN);
    const hSizes = new Float32Array(haloN);
    const hPhases = new Float32Array(haloN);
    for (let i = 0; i < haloN; i++) {
      const t = rnd(0, 1);
      const pOnCurve = curve.getPointAt(t);
      const coreTight = i % 3 === 0 ? 0.07 : 0.28;
      hPos[i * 3]     = pOnCurve.x + rnd(-coreTight, coreTight);
      hPos[i * 3 + 1] = pOnCurve.y + rnd(-coreTight * 0.85, coreTight * 0.85);
      hPos[i * 3 + 2] = pOnCurve.z + rnd(-coreTight, coreTight);
      hT[i] = t;
      hSizes[i] = i % 3 === 0 ? rnd(0.22, 0.42) : rnd(0.14, 0.30);
      hPhases[i] = rnd(0, Math.PI * 2);
    }
    const hGeo = new THREE.BufferGeometry();
    hGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
    hGeo.setAttribute('aT', new THREE.BufferAttribute(hT, 1));
    hGeo.setAttribute('aSize', new THREE.BufferAttribute(hSizes, 1));
    hGeo.setAttribute('aPhase', new THREE.BufferAttribute(hPhases, 1));

    const hMat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        ...ribbonUniforms,
        uTex: { value: textures.glow },
        uColBot: { value: new THREE.Color(colBotHex) },
        uColTop: { value: new THREE.Color(colTopHex) }
      },
      vertexShader: `
        attribute float aT;
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uProgress;
        uniform float uPreOutline;
        varying float vVis;
        varying float vT;
        varying float vLit;
        void main() {
          vT = aT;
          vLit = smoothstep(aT - 0.03, aT, uProgress);
          float reveal = max(uPreOutline * 0.28, vLit);
          vVis = reveal * (0.42 + 0.58 * sin(uTime * 4.2 + aPhase));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (66.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uAlpha;
        uniform vec3 uColBot;
        uniform vec3 uColTop;
        varying float vVis;
        varying float vT;
        varying float vLit;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float a = t.a * vVis * uAlpha * 0.85;
          if (a < 0.004) discard;
          vec3 col = mix(vec3(0.55, 0.82, 1.0), mix(uColBot, uColTop, vT), vLit) * 1.28;
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), ribbonUniforms);

    const hPts = new THREE.Points(hGeo, hMat);
    hPts.renderOrder = 4;
    treeGroup.add(hPts);
  }

  // 一条偏暖银香槟白、一条偏冰蓝碎钻金（纤细柔边星尘缠绕飘带，不再在冰面投射生硬线条）
  addOrganicGarlandRibbon('#ffffff', '#9ce0ff', 0.0, 0.8, 0.036);
  addOrganicGarlandRibbon('#ffe9a6', '#ffb740', Math.PI * 0.92, 3.1, 0.032);

  scene.add(treeGroup);
  scene.add(reflectionGroup);

  return {
    treeGroup,
    reflectionGroup,
    treeUniforms,
    fairyUniforms,
    ribbonUniforms
  };
}
