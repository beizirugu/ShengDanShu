import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 构建 3D 冰晶粒子圣诞树主体：
 * 1) 24,000 颗 9 层错落垂坠松枝冰晶粒子（含阶段 2-4 GPU 形态平滑插值）
 * 2) 4,500 颗内部体积柔光微粒（赋予树冠通透结晶光感）
 * 3) 860 颗暖香槟金与冰蓝宝石彩灯（随螺旋流光自下而上点亮）
 * 4) 2 条真正连续顺滑的 3D TubeGeometry 发光螺旋丝带 + 边缘星尘
 * 5) 同步旋转与水平波纹扰动的冰面镜面倒影组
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
    uCrystalSweep: { value: 0 },
    uAlpha: { value: 0 },
    uTreeHeight: { value: H },
    uTreeBaseY: { value: CFG.treeBaseY },
    uTreeBaseR: { value: R }
  };

  // ----------------------------------------------------------
  // 1. 生成 24,000 树体冰晶粒子几何数据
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

      // 阶段 2 底部银河星云漩涡位置（5 条主旋臂 + 外围柔羽化散开）
      const arm = i % 5;
      const vRad = 0.45 + Math.pow(rnd(0, 1), 1.05) * 14.2;
      const vAng = (arm / 5) * Math.PI * 2 + vRad * 0.46 + rnd(-0.62, 0.62);
      vortexPos[i * 3]     = vRad * Math.cos(vAng);
      vortexPos[i * 3 + 1] = CFG.treeBaseY + 0.38 + (1.0 - clamp01(vRad / 14.5)) * 1.85 + rnd(-0.4, 0.5);
      vortexPos[i * 3 + 2] = vRad * Math.sin(vAng);

      randomAttr[i * 4]     = rnd(0, Math.PI * 2);
      randomAttr[i * 4 + 1] = rnd(0.9, 2.3);
      randomAttr[i * 4 + 2] = yNorm;
      randomAttr[i * 4 + 3] = rnd(-1.4, 1.4);

      const c = new THREE.Color();
      if (isMistCore) {
        c.copy(colCore).lerp(colMid, rnd(0.2, 0.8));
        sizes[i] = rnd(1.3, 2.5);
      } else if (rho > 0.78 && lobe > 0.80) {
        c.copy(colTip);
        sizes[i] = rnd(0.32, 0.62);
      } else if (rho > 0.44) {
        c.copy(colMid).lerp(colTip, rnd(0, 0.55));
        sizes[i] = rnd(0.24, 0.48);
      } else {
        c.copy(colCore).lerp(colMid, rnd(0, 0.45));
        sizes[i] = rnd(0.20, 0.42);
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
        uniform float uCrystalSweep;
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

          // 阶段 2：庞大银河星云漩涡展开 -> 聚拢为翻涌白雾
          float expandScale = mix(0.06, 1.0, uVortexExpand);
          float condenseScale = mix(1.0, 0.56, uVortexCondense);
          vec3 vPos = aVortexPos;
          vPos.xz *= expandScale * condenseScale;
          vPos.y = mix(uTreeBaseY + 0.15, aVortexPos.y, uVortexExpand);
          vPos.y += sin(uTime * 3.0 + phase) * 0.35 * uVortexCondense;
          vPos = rotateY(vPos, uVortexSpin + swirlOff * 0.25);

          // 阶段 3 前半：冰蓝幽灵锥体抽离升腾
          float ghostR = uTreeBaseR * (1.0 - hFrac * 0.90) * (0.46 + 0.24 * sin(phase * 3.0));
          float ghostAng = uVortexSpin * 0.65 + phase * 2.0 + hFrac * 6.0;
          vec3 ghostPos = vec3(
            ghostR * cos(ghostAng),
            uTreeBaseY + hFrac * uTreeHeight + sin(uTime * 2.2 + phase) * 0.28,
            ghostR * sin(ghostAng)
          );
          vec3 preCrystalPos = mix(vPos, ghostPos, uPillarLift);

          // 阶段 3 后半：自下而上按 hFrac 依次锁定至分层松枝目标坐标
          float lockProg = smoothstep(hFrac * 0.72, hFrac * 0.72 + 0.28, uCrystalSweep);
          float midPulse = sin(lockProg * 3.14159265);
          vec3 spiralPull = rotateY(aTargetPos, (1.0 - lockProg) * 1.45 * swirlOff);
          vec3 finalPos = mix(preCrystalPos, spiralPull, lockProg);
          finalPos.xz += normalize(finalPos.xz + vec2(0.0001)) * midPulse * 0.28 * (1.0 - hFrac * 0.5);

          vec3 mistWhite = vec3(0.96, 0.98, 1.0);
          vec3 ghostIce  = vec3(0.56, 0.84, 1.0);
          vec3 baseCol = mix(mistWhite, ghostIce, uPillarLift * 0.85);
          vColor = mix(baseCol, aColor, lockProg);
          vColor += vec3(0.55, 0.85, 1.0) * midPulse * 0.55;

          vBright = (0.74 + 0.26 * sin(uTime * speed + phase))
                  * (uOpacityMul < 0.5 ? smoothstep(1.06, 0.56, hFrac) : mix(1.0, 0.72, smoothstep(0.68, 1.0, hFrac)));

          vReflFade = 1.0;
          if (uIsReflection > 0.5) {
            finalPos.y = uGroundY - (finalPos.y - uGroundY);
            float depth = max(0.0, uGroundY - finalPos.y);
            finalPos.x += sin(finalPos.z * 2.2 + depth * 1.3 + uTime * 1.8) * (0.07 + depth * 0.022);
            vReflFade = step(finalPos.y, uGroundY + 0.05) * exp(-depth * 0.34) * (0.45 + 0.55 * lockProg);
          }

          vec4 mv = modelViewMatrix * vec4(finalPos, 1.0);
          float pSize = aSize * (1.0 + midPulse * 0.40);
          gl_PointSize = pSize * uPixelRatio * (68.0 / max(1.0, -mv.z));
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
          float reflScale = uIsReflection > 0.5 ? 0.32 * vReflFade : 1.0;
          float a = t.a * uAlpha * vBright * reflScale * uOpacityMul;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vColor * (1.10 * vBright), a);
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

  const mistPoints = new THREE.Points(mistCoreGeo, makeFoliageMat(textures.mist, false, 0.08));
  mistPoints.frustumCulled = false;
  mistPoints.renderOrder = 1;
  treeGroup.add(mistPoints);

  const reflTreePoints = new THREE.Points(crystalGeo, makeFoliageMat(textures.glow, true, 1.0));
  reflTreePoints.frustumCulled = false;
  reflTreePoints.renderOrder = 0;
  reflectionGroup.add(reflTreePoints);

  const reflMistPoints = new THREE.Points(mistCoreGeo, makeFoliageMat(textures.mist, true, 0.08));
  reflMistPoints.frustumCulled = false;
  reflMistPoints.renderOrder = 0;
  reflectionGroup.add(reflMistPoints);

  // ----------------------------------------------------------
  // 2. 暖香槟金与冰蓝彩灯（860 颗）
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
      fSizes[i] = rnd(0.55, 1.15);
    } else {
      c.copy(iceGem);
      fSizes[i] = rnd(0.48, 0.92);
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
          float reveal = smoothstep(aHeightFrac * 0.74, aHeightFrac * 0.74 + 0.16, uSweep);
          float twinkle = 0.45 + 0.55 * sin(uTime * (1.8 + fract(aPhase) * 1.4) + aPhase);
          vVis = reveal * (0.68 + 0.52 * twinkle);

          vec3 p = position;
          if (uIsReflection > 0.5) {
            p.y = uGroundY - (p.y - uGroundY);
            float depth = max(0.0, uGroundY - p.y);
            p.x += sin(p.z * 2.2 + depth * 1.2 + uTime * 1.8) * (0.07 + depth * 0.022);
            vVis *= step(p.y, uGroundY + 0.05) * exp(-depth * 0.36) * 0.36;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * (0.75 + 0.4 * twinkle) * reveal * uPixelRatio * (84.0 / max(1.0, -mv.z));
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
  // 3. 真正连续丝滑的高亮双螺旋发光丝带（TubeGeometry 实体光带 + 边缘星尘）
  // ----------------------------------------------------------
  const ribbonUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uGroundY: sharedUniforms.uGroundY,
    uProgress: { value: 0 },
    uAlpha: { value: 0 }
  };

  function addContinuousRibbon(colBotHex, colTopHex, offsetAng, tubeRadius) {
    const pts = [];
    const sampleN = 140;
    for (let i = 0; i <= sampleN; i++) {
      const t = i / sampleN;
      const angle = t * CFG.spiralTurns * Math.PI * 2 + offsetAng;
      const r = R * (1.0 - Math.pow(t, 0.94) * 0.93) * 1.02 + 0.12;
      const y = CFG.treeBaseY + t * H;
      pts.push(new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 520, tubeRadius, 6, false);

    // 实体光带 Shader
    function makeTubeMat(isReflection) {
      return bindSharedUniforms(new THREE.ShaderMaterial({
        uniforms: {
          ...ribbonUniforms,
          uColBot: { value: new THREE.Color(colBotHex) },
          uColTop: { value: new THREE.Color(colTopHex) },
          uIsReflection: { value: isReflection ? 1.0 : 0.0 }
        },
        vertexShader: `
          uniform float uTime;
          uniform float uGroundY;
          uniform float uProgress;
          uniform float uIsReflection;

          varying float vU;
          varying float vReflFade;

          void main() {
            vU = uv.x; // 0(底) -> 1(顶)
            vec3 p = position;
            vReflFade = 1.0;
            if (uIsReflection > 0.5) {
              p.y = uGroundY - (p.y - uGroundY);
              float depth = max(0.0, uGroundY - p.y);
              p.x += sin(p.z * 2.2 + depth * 1.2 + uTime * 1.8) * (0.07 + depth * 0.022);
              vReflFade = step(p.y, uGroundY + 0.05) * exp(-depth * 1.15) * smoothstep(2.4, 0.15, depth) * 0.24;
            }
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uProgress;
          uniform float uAlpha;
          uniform vec3 uColBot;
          uniform vec3 uColTop;
          uniform float uIsReflection;

          varying float vU;
          varying float vReflFade;

          void main() {
            float reveal = smoothstep(vU - 0.02, vU, uProgress);
            float tipBoost = exp(-abs(vU - uProgress) * 28.0) * step(uProgress, 0.99);
            float shimmer = 0.85 + 0.15 * sin(uTime * 3.0 - vU * 18.0);
            float topAtten = mix(1.0, 0.58, smoothstep(0.68, 1.0, vU));
            vec3 col = mix(uColBot, uColTop, vU) * (1.22 * shimmer + tipBoost * 1.35) * topAtten;

            float reflScale = uIsReflection > 0.5 ? vReflFade : 1.0;
            float a = (reveal * 0.84 + tipBoost * 0.8) * uAlpha * reflScale * topAtten;
            if (a < 0.004) discard;
            gl_FragColor = vec4(col, a);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }), ribbonUniforms);
    }

    const tubeMesh = new THREE.Mesh(tubeGeo, makeTubeMat(false));
    tubeMesh.renderOrder = 4;
    treeGroup.add(tubeMesh);

    const reflTubeMesh = new THREE.Mesh(tubeGeo, makeTubeMat(true));
    reflTubeMesh.renderOrder = 0;
    reflectionGroup.add(reflTubeMesh);

    // 丝带边缘细微伴随星尘光晕（更密集、颗粒更细腻）
    const haloN = 1200;
    const hPos = new Float32Array(haloN * 3);
    const hT = new Float32Array(haloN);
    const hSizes = new Float32Array(haloN);
    const hPhases = new Float32Array(haloN);
    for (let i = 0; i < haloN; i++) {
      const t = rnd(0, 1);
      const pOnCurve = curve.getPointAt(t);
      hPos[i * 3]     = pOnCurve.x + rnd(-0.24, 0.24);
      hPos[i * 3 + 1] = pOnCurve.y + rnd(-0.20, 0.20);
      hPos[i * 3 + 2] = pOnCurve.z + rnd(-0.24, 0.24);
      hT[i] = t;
      hSizes[i] = rnd(0.16, 0.34);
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
        varying float vVis;
        varying float vT;
        void main() {
          vT = aT;
          float reveal = smoothstep(aT - 0.03, aT, uProgress);
          vVis = reveal * (0.35 + 0.65 * sin(uTime * 4.2 + aPhase));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (68.0 / max(1.0, -mv.z));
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
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float a = t.a * vVis * uAlpha * 0.65;
          if (a < 0.004) discard;
          vec3 col = mix(uColBot, uColTop, vT) * 1.25;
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

  // 一条偏银白冰蓝，一条偏暖香槟金（纤细丝带）
  addContinuousRibbon('#ffffff', '#9ee0ff', 0, 0.028);
  addContinuousRibbon('#ffe9a6', '#ffb740', Math.PI, 0.025);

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
