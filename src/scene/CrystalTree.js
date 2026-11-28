import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 构建丰盈饱满 3D 冰晶彩色圣诞树主体（总计约 120,000+ 微粒与立体饰品）：
 * 1) 84,000 主松冠细腻粒子 + 24,000 内部实心冰蓝/浅粉/珠光填充粒子（消除空虚感）：
 *    - 外圈与垂梢：温暖香槟金黄 / 琥珀金粒子 (`#ffe184`, `#ffca5c`)
 *    - 内核与层间：柔和浅粉色 (`#ffa4cb`, `#ffc6e0`) 与清澈冰浅蓝 (`#78ceff`, `#b2e6ff`) 交相辉映
 *    - 约 5.5% 粒子赋予独立三维乱跑湍流向量 (`aRogue`)：在爆发与成树全过程四散游离、反向盘旋飘逸
 * 2) 8,500 内部体积柔光云雾微粒（赋予圣诞树立体厚实通透质感）
 * 3) 380 颗定制 3D 球面高光着色装饰球（浅粉水晶球、香槟金球、冰蓝珍珠饰品）
 * 4) 1,850 颗暖金、浅粉、冰蓝闪烁彩灯
 * 5) 2 条波浪自然弯曲星尘丝带（柔边无激光感，且不产生水面生硬倒影）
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
    uGatherTree: { value: 0 },
    uLightSweep: { value: 0 },
    uAlpha: { value: 0 },
    uTreeHeight: { value: H },
    uTreeBaseY: { value: CFG.treeBaseY },
    uTreeBaseR: { value: R }
  };

  // 同色调高雅配色盘：外金黄 + 内冰浅蓝/浅粉/淡紫晶
  const colOuterGold1  = new THREE.Color('#ffe07d'); // 暖香槟黄金
  const colOuterGold2  = new THREE.Color('#ffbd4a'); // 琥珀金
  const colOuterCream  = new THREE.Color('#fff4d2'); // 暖象牙金白
  const colInnerBlue1  = new THREE.Color('#74ccff'); // 冰浅蓝
  const colInnerBlue2  = new THREE.Color('#bae8ff'); // 浅天冰蓝
  const colInnerPink1  = new THREE.Color('#ff9ec8'); // 柔雾浅粉
  const colInnerPink2  = new THREE.Color('#ffcbe4'); // 樱花浅粉
  const colInnerLilac  = new THREE.Color('#dec2ff'); // 柔雾淡紫粉

  function buildFoliageGeometry(count, mode) {
    // mode: 'outer' | 'inner' | 'mist'
    const targetPos = new Float32Array(count * 3);
    const vortexPos = new Float32Array(count * 3);
    const randomAttr = new Float32Array(count * 4);
    const rogueAttr = new Float32Array(count * 4); // xyz = 乱跑游离三维方向矢量, w = 乱跑强弱 (0 或 1)
    const sizes = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const maxExpR = CFG.explosionRadius;

    for (let i = 0; i < count; i++) {
      const kBot = Math.min(layers - 1, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.76)) * layers));
      const tierStart = kBot / layers;
      const tierSpan = 1.0 / layers;

      let rho;
      if (mode === 'inner') {
        rho = Math.pow(rnd(0, 1), 0.92) * 0.76; // 实心饱满内部填充
      } else if (mode === 'mist') {
        rho = Math.pow(rnd(0, 1), 0.85) * 0.74;
      } else {
        rho = Math.pow(rnd(0, 1), 0.56); // 主冠既有内部过渡也浓密覆盖外缘
      }

      const numBoughs = Math.round(12 - kBot * 0.55);
      const tierRotOffset = kBot * 0.68;
      const theta = rnd(0, Math.PI * 2);

      const lobe = 0.72 + 0.28 * (0.5 + 0.5 * Math.cos(theta * numBoughs + tierRotOffset));
      const yInTier = 1.0 - rho * 0.74 - Math.pow(rho, 1.75) * 0.48;
      const yNorm = clamp01(tierStart + tierSpan * yInTier + rnd(-0.012, 0.012));

      const tierOverallY = tierStart + tierSpan * 0.5;
      const coneAtTier = 1.0 - Math.pow(tierOverallY, 0.88) * 0.89;
      const tierFlare = mode === 'inner'
        ? (0.14 + 0.82 * rho)
        : mode === 'mist'
          ? (0.18 + 0.76 * rho)
          : (0.22 + 0.98 * Math.pow(rho, 0.76));
      const r = Math.max(0.06, R * coneAtTier * tierFlare * lobe * (1.0 + rnd(-0.08, 0.08)));

      targetPos[i * 3]     = r * Math.cos(theta);
      targetPos[i * 3 + 1] = CFG.treeBaseY + yNorm * H;
      targetPos[i * 3 + 2] = r * Math.sin(theta);

      // 阶段 2：纯晶莹颗粒构成的 3D 广域螺旋星云碗（中心轻镂空，旋臂粒子自然抬升形成 3D 深度，绝非白墙）
      const arm = i % 5;
      const isOuterArc = rnd(0, 1) > 0.78;
      const vRad = isOuterArc
        ? rnd(15.0, maxExpR + 1.5)
        : 2.2 + Math.pow(rnd(0, 1), 0.90) * (maxExpR * 0.85);
      const vAng = (arm / 5) * Math.PI * 2 + vRad * 0.36 + rnd(-0.62, 0.62);
      const cupRaise = Math.pow(clamp01(vRad / maxExpR), 1.35) * 3.8 + rnd(-0.65, 1.15);
      vortexPos[i * 3]     = vRad * Math.cos(vAng);
      vortexPos[i * 3 + 1] = CFG.groundY + 0.35 + cupRaise;
      vortexPos[i * 3 + 2] = vRad * Math.sin(vAng);

      randomAttr[i * 4]     = rnd(0, Math.PI * 2);
      randomAttr[i * 4 + 1] = rnd(0.9, 2.4);
      randomAttr[i * 4 + 2] = yNorm;
      randomAttr[i * 4 + 3] = rnd(-1.5, 1.5);

      // 约 5.5% 粒子设置为“乱跑游离粒子”（不跟随主流同向运动）
      const isRogue = (mode !== 'mist' && rnd(0, 1) < 0.055) ? 1.0 : 0.0;
      if (isRogue > 0.5) {
        const ra = rnd(0, Math.PI * 2);
        const ry = rnd(-0.65, 1.0);
        const rr = rnd(1.8, 5.2);
        rogueAttr[i * 4]     = Math.cos(ra) * rr;
        rogueAttr[i * 4 + 1] = ry * 3.8;
        rogueAttr[i * 4 + 2] = Math.sin(ra) * rr;
        rogueAttr[i * 4 + 3] = rnd(0.7, 1.35);
      } else {
        rogueAttr[i * 4] = rogueAttr[i * 4 + 1] = rogueAttr[i * 4 + 2] = rogueAttr[i * 4 + 3] = 0.0;
      }

      const c = new THREE.Color();
      if (mode === 'mist') {
        const mixPick = rnd(0, 1);
        if (mixPick < 0.45) c.copy(colInnerBlue1).lerp(colInnerBlue2, rnd(0, 1));
        else if (mixPick < 0.85) c.copy(colInnerPink1).lerp(colInnerPink2, rnd(0, 1));
        else c.copy(colOuterCream);
        sizes[i] = rnd(1.5, 2.9);
      } else if (mode === 'inner') {
        // 树体内部：柔和浅粉 + 冰浅蓝 + 淡紫晶
        const pMix = rnd(0, 1);
        if (pMix < 0.46) {
          c.copy(colInnerPink1).lerp(colInnerPink2, rnd(0, 1));
        } else if (pMix < 0.88) {
          c.copy(colInnerBlue1).lerp(colInnerBlue2, rnd(0, 1));
        } else {
          c.copy(colInnerLilac).lerp(colOuterCream, 0.35);
        }
        sizes[i] = rnd(0.28, 0.58);
      } else {
        // 主松冠分区染色：外圈香槟金黄，中层粉/蓝珠光过渡，内部浅蓝浅粉
        if (rho > 0.72) {
          c.copy(colOuterGold1).lerp(colOuterGold2, rnd(0, 0.75));
          if (lobe > 0.88 && rnd(0, 1) > 0.45) c.lerp(colOuterCream, 0.55);
          sizes[i] = isRogue > 0.5 ? rnd(0.32, 0.62) : rnd(0.26, 0.54);
        } else if (rho > 0.48) {
          const midK = rnd(0, 1);
          if (midK < 0.40) c.copy(colOuterCream).lerp(colOuterGold1, 0.45);
          else if (midK < 0.74) c.copy(colInnerPink2).lerp(colInnerPink1, rnd(0, 0.7));
          else c.copy(colInnerBlue2).lerp(colInnerBlue1, rnd(0, 0.6));
          sizes[i] = rnd(0.24, 0.48);
        } else {
          if (rnd(0, 1) < 0.50) c.copy(colInnerBlue1).lerp(colInnerBlue2, rnd(0, 0.8));
          else c.copy(colInnerPink1).lerp(colInnerPink2, rnd(0, 0.8));
          sizes[i] = rnd(0.22, 0.45);
        }
      }

      colors[i * 3]     = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(targetPos, 3));
    geo.setAttribute('aTargetPos', new THREE.BufferAttribute(targetPos, 3));
    geo.setAttribute('aVortexPos', new THREE.BufferAttribute(vortexPos, 3));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(randomAttr, 4));
    geo.setAttribute('aRogue', new THREE.BufferAttribute(rogueAttr, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  function makeFoliageMat(tex, isReflection, opacityMul, rogueScale = 1.0) {
    return bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        ...treeUniforms,
        uTex: { value: tex },
        uIsReflection: { value: isReflection ? 1.0 : 0.0 },
        uOpacityMul: { value: opacityMul },
        uRogueScale: { value: rogueScale }
      },
      vertexShader: `
        attribute vec3 aTargetPos;
        attribute vec3 aVortexPos;
        attribute vec4 aRandom;
        attribute vec4 aRogue;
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
        uniform float uRogueScale;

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
          float rogueMask = step(0.1, aRogue.w) * uRogueScale;

          // Step A：3D 圆柱壁漩涡爆发 -> 向心聚拢收窄
          float expandScale = mix(0.08, 1.0, uVortexExpand);
          float condenseScale = mix(1.0, 0.32, uVortexCondense);
          vec3 vPos = aVortexPos;
          vPos.xz *= expandScale * condenseScale;
          vPos.y = mix(uGroundY + 0.3, aVortexPos.y, uVortexExpand);
          vPos.y = mix(vPos.y, uGroundY + 0.4 + (aVortexPos.y - uGroundY) * 0.35, uVortexCondense);
          vPos.y += sin(uTime * 3.0 + phase) * 0.35 * uVortexCondense;
          // 约 5.5% 乱跑粒子与主旋涡反向高速散逸、上下乱飞，打破全体粒子单向齐步走感
          float spinAng = mix(uVortexSpin + swirlOff * 0.28, -uVortexSpin * 1.45 + phase * 3.0, rogueMask);
          vPos = rotateY(vPos, spinAng);
          vPos += aRogue.xyz * (uVortexExpand * 1.8) * rogueMask;

          // Step B：上升抽离成冰蓝/粉雾柱轮廓
          float ghostR = uTreeBaseR * (1.0 - hFrac * 0.90) * (0.48 + 0.22 * sin(phase * 3.0));
          float ghostAng = uVortexSpin * 0.65 + phase * 2.0 + hFrac * 6.0;
          vec3 ghostPos = vec3(
            ghostR * cos(ghostAng),
            uTreeBaseY + hFrac * uTreeHeight + sin(uTime * 2.2 + phase) * 0.25,
            ghostR * sin(ghostAng)
          );
          vec3 pillarPos = mix(vPos, ghostPos, uPillarLift);

          // Step C：主流粒子先汇聚成形，而 ~5.5% 乱跑粒子仍沿三维湍流轨道在外围自由盘旋乱飘
          float gatherProg = smoothstep(hFrac * 0.22, hFrac * 0.22 + 0.78, uGatherTree);
          vec3 spiralPull = rotateY(aTargetPos, (1.0 - gatherProg) * 1.65 * swirlOff);
          vec3 baseFinalPos = mix(pillarPos, spiralPull, gatherProg);

          // 乱跑粒子在聚树及盛典期间自主游离、绕树反向慢飘并产生波浪偏移
          vec3 wander = vec3(
            sin(uTime * (0.9 + speed * 0.35) + phase * 5.0) * aRogue.x,
            cos(uTime * 0.75 + phase * 3.7) * abs(aRogue.y) + sin(uTime * 0.4 + phase) * 1.2,
            cos(uTime * (0.85 + speed * 0.30) + phase * 4.2) * aRogue.z
          );
          vec3 rogueOrbit = rotateY(aTargetPos * 1.25 + wander * 0.68, -uTime * 0.35 * aRogue.w);
          vec3 finalPos = mix(baseFinalPos, mix(pillarPos, rogueOrbit, gatherProg), rogueMask);

          // Step D：再自下而上点亮全树
          float lit = smoothstep(hFrac * 0.84, hFrac * 0.84 + 0.16, uLightSweep);
          float waveDist = abs((uLightSweep * 1.04 - 0.04) - hFrac * 0.88);
          float waveFlash = exp(-waveDist * waveDist * 115.0) * smoothstep(0.0, 0.08, uLightSweep) * (1.0 - smoothstep(0.95, 1.02, uLightSweep));

          vec3 mistWhite = vec3(0.96, 0.98, 1.0);
          vec3 dimCrystal = vec3(0.45, 0.65, 0.92);
          vec3 preLitCol = mix(mix(mistWhite, vec3(0.58, 0.84, 1.0), uPillarLift * 0.85), dimCrystal, gatherProg);
          vColor = mix(preLitCol, aColor, lit);
          vColor += vec3(0.90, 0.82, 1.0) * waveFlash * 0.78;

          float twinkle = 0.74 + 0.26 * sin(uTime * speed + phase);
          float dimOrLitAlpha = mix(mix(1.0, 0.34, gatherProg), 1.0, lit) + waveFlash * 0.55;
          float topDim = (uOpacityMul < 0.5 ? smoothstep(1.06, 0.56, hFrac) : mix(1.0, 0.80, smoothstep(0.72, 1.0, hFrac)));
          vBright = twinkle * dimOrLitAlpha * topDim;

          vReflFade = 1.0;
          if (uIsReflection > 0.5) {
            finalPos.y = uGroundY - (finalPos.y - uGroundY);
            float depth = max(0.0, uGroundY - finalPos.y);
            finalPos.x += sin(phase * 17.3 + swirlOff * 5.0) * (0.08 + depth * 0.045)
                        + sin(finalPos.z * 1.4 + uTime * 1.3) * 0.09;
            // 大幅加强水面倒影并优雅衰减在祝福语上方，避免掩盖下方手写文字清晰度
            vReflFade = step(finalPos.y, uGroundY + 0.05) * exp(-depth * 0.27) * smoothstep(5.4, 0.6, depth) * (0.30 + 0.85 * lit) * (1.0 - rogueMask * 0.7);
          }

          vec4 mv = modelViewMatrix * vec4(finalPos, 1.0);
          float pSize = aSize * mix(0.88, 1.0, lit) * (1.0 + waveFlash * 0.52);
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
          float reflScale = uIsReflection > 0.5 ? 0.58 * vReflFade : 1.0;
          float a = t.a * uAlpha * vBright * reflScale * uOpacityMul;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vColor * (1.05 + 0.14 * vBright), a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), treeUniforms);
  }

  const treeGroup = new THREE.Group();
  const reflectionGroup = new THREE.Group();

  const crystalGeo = buildFoliageGeometry(CFG.treeParticles, 'outer');
  const innerGeo   = buildFoliageGeometry(CFG.treeInnerParticles, 'inner');
  const mistCoreGeo = buildFoliageGeometry(CFG.treeCoreWisps, 'mist');

  const treePoints = new THREE.Points(crystalGeo, makeFoliageMat(textures.glow, false, 1.0, 1.0));
  treePoints.frustumCulled = false;
  treePoints.renderOrder = 2;
  treeGroup.add(treePoints);

  const innerPoints = new THREE.Points(innerGeo, makeFoliageMat(textures.glow, false, 0.92, 1.0));
  innerPoints.frustumCulled = false;
  innerPoints.renderOrder = 2;
  treeGroup.add(innerPoints);

  const mistPoints = new THREE.Points(mistCoreGeo, makeFoliageMat(textures.mist, false, 0.16, 0.0));
  mistPoints.frustumCulled = false;
  mistPoints.renderOrder = 1;
  treeGroup.add(mistPoints);

  const reflTreePoints = new THREE.Points(crystalGeo, makeFoliageMat(textures.glow, true, 1.0, 0.0));
  reflTreePoints.frustumCulled = false;
  reflTreePoints.renderOrder = 0;
  reflectionGroup.add(reflTreePoints);

  const reflMistPoints = new THREE.Points(mistCoreGeo, makeFoliageMat(textures.mist, true, 0.22, 0.0));
  reflMistPoints.frustumCulled = false;
  reflMistPoints.renderOrder = 0;
  reflectionGroup.add(reflMistPoints);

  // ----------------------------------------------------------
  // 2. 16,500 颗细微粒子精雕的“高辨识度小型圣诞树真实饰品”（浅薄荷绿、浅樱粉、浅奶黄、浅蜜桃、浅薰衣草、珍珠白）
  //    尺寸精巧适中（世界尺度 ~0.46–0.70 单位，保持小物感且能清晰看清每一枚铃铛、星花、礼盒、拐杖糖、蝴蝶结与珍珠挂链）
  // ----------------------------------------------------------
  const dTotal = CFG.treeDecorParticles;
  const dPos = new Float32Array(dTotal * 3);
  const dCols = new Float32Array(dTotal * 3);
  const dSizes = new Float32Array(dTotal);
  const dHFracs = new Float32Array(dTotal);
  const dPhases = new Float32Array(dTotal);

  const pastelDecorPal = [
    new THREE.Color('#ffadd6'), // 浅樱粉
    new THREE.Color('#9effdf'), // 浅薄荷冰绿
    new THREE.Color('#fff49e'), // 浅奶黄香草
    new THREE.Color('#ffc9b5'), // 浅蜜桃粉橘
    new THREE.Color('#e0bfff'), // 浅丁香薰衣草
    new THREE.Color('#9be8ff')  // 浅天空晶蓝
  ];
  const pearlWhite = new THREE.Color('#ffffff');

  let dCursor = 0;
  function pushDecorPt(x, y, z, color, size, hFrac) {
    if (dCursor >= dTotal) return;
    dPos[dCursor * 3]     = x;
    dPos[dCursor * 3 + 1] = y;
    dPos[dCursor * 3 + 2] = z;
    dCols[dCursor * 3]     = color.r;
    dCols[dCursor * 3 + 1] = color.g;
    dCols[dCursor * 3 + 2] = color.b;
    dSizes[dCursor] = size;
    dHFracs[dCursor] = clamp01(hFrac);
    dPhases[dCursor] = rnd(0, Math.PI * 2);
    dCursor++;
  }

  function sampleBoughAnchor(kBot, rhoMin, rhoMax) {
    const tierStart = kBot / layers;
    const tierSpan = 1.0 / layers;
    const rho = rnd(rhoMin, rhoMax);
    const numBoughs = Math.round(12 - kBot * 0.55);
    const theta = rnd(0, Math.PI * 2);
    const lobe = 0.72 + 0.28 * (0.5 + 0.5 * Math.cos(theta * numBoughs + kBot * 0.68));
    const yInTier = 1.0 - rho * 0.74 - Math.pow(rho, 1.75) * 0.48;
    const yNorm = clamp01(tierStart + tierSpan * yInTier);
    const tierOverallY = tierStart + tierSpan * 0.5;
    const coneAtTier = 1.0 - Math.pow(tierOverallY, 0.88) * 0.89;
    const tierFlare = 0.22 + 0.98 * Math.pow(rho, 0.76);
    const r = Math.max(0.22, R * coneAtTier * tierFlare * lobe + 0.10);
    return {
      x: r * Math.cos(theta),
      y: CFG.treeBaseY + yNorm * H,
      z: r * Math.sin(theta),
      theta,
      yNorm
    };
  }

  // A) 150 枚可清晰辨识的浅色粒子迷你四角/六角雪花星饰 (~0.48 单位小巧清晰)
  for (let s = 0; s < 150; s++) {
    const kBot = Math.min(layers - 1, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.82)) * layers));
    const a = sampleBoughAnchor(kBot, 0.72, 1.02);
    const col = pastelDecorPal[(s * 3) % pastelDecorPal.length];
    const tx = -Math.sin(a.theta), tz = Math.cos(a.theta);
    const sc = rnd(0.42, 0.58) * (1.0 - a.yNorm * 0.22);

    pushDecorPt(a.x, a.y, a.z, pearlWhite, 0.24, a.yNorm);
    for (const step of [-1.0, -0.66, -0.33, 0.33, 0.66, 1.0]) {
      pushDecorPt(a.x + tx * step * sc, a.y, a.z + tz * step * sc, col, 0.16, a.yNorm);
      pushDecorPt(a.x, a.y + step * sc * 1.12, a.z, col, 0.16, a.yNorm);
    }
    for (const sx of [-0.55, 0.55]) {
      for (const sy of [-0.55, 0.55]) {
        pushDecorPt(a.x + tx * sx * sc, a.y + sy * sc, a.z + tz * sx * sc, col, 0.15, a.yNorm);
      }
    }
  }

  // B) 180 个浅色粒子精致小铃铛/圣诞吊坠（顶环 + 弧钟腰 + 伞沿 + 小钟锤，清晰轮廓）
  for (let b = 0; b < 180; b++) {
    const kBot = Math.min(layers - 2, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.82)) * (layers - 1)));
    const a = sampleBoughAnchor(kBot, 0.70, 1.00);
    const col = pastelDecorPal[(b + 2) % pastelDecorPal.length];
    const tx = -Math.sin(a.theta), tz = Math.cos(a.theta);
    const sc = rnd(0.36, 0.50) * (1.0 - a.yNorm * 0.22);

    pushDecorPt(a.x, a.y, a.z, pearlWhite, 0.18, a.yNorm);
    pushDecorPt(a.x + tx * sc * 0.24, a.y - sc * 0.32, a.z + tz * sc * 0.24, col, 0.16, a.yNorm);
    pushDecorPt(a.x - tx * sc * 0.24, a.y - sc * 0.32, a.z - tz * sc * 0.24, col, 0.16, a.yNorm);
    pushDecorPt(a.x + tx * sc * 0.42, a.y - sc * 0.72, a.z + tz * sc * 0.42, col, 0.16, a.yNorm);
    pushDecorPt(a.x - tx * sc * 0.42, a.y - sc * 0.72, a.z - tz * sc * 0.42, col, 0.16, a.yNorm);
    for (const bx of [-0.75, -0.38, 0.0, 0.38, 0.75]) {
      pushDecorPt(a.x + tx * bx * sc, a.y - sc * 1.12, a.z + tz * bx * sc, col, 0.17, a.yNorm);
    }
    pushDecorPt(a.x, a.y - sc * 1.45, a.z, pearlWhite, 0.22, a.yNorm);
  }

  // C) 160 个浅色粒子迷你蝴蝶结（左右结耳 + 中心结 + 两根小垂带）
  for (let w = 0; w < 160; w++) {
    const kBot = Math.min(layers - 2, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.82)) * (layers - 1)));
    const a = sampleBoughAnchor(kBot, 0.66, 0.96);
    const col = pastelDecorPal[w % pastelDecorPal.length];
    const tx = -Math.sin(a.theta), tz = Math.cos(a.theta);
    const sc = rnd(0.36, 0.50);

    pushDecorPt(a.x, a.y, a.z, pearlWhite, 0.22, a.yNorm);
    for (const side of [-1, 1]) {
      pushDecorPt(a.x + tx * side * sc * 0.45, a.y + sc * 0.34, a.z + tz * side * sc * 0.45, col, 0.16, a.yNorm);
      pushDecorPt(a.x + tx * side * sc * 0.85, a.y + sc * 0.22, a.z + tz * side * sc * 0.85, col, 0.17, a.yNorm);
      pushDecorPt(a.x + tx * side * sc * 0.85, a.y - sc * 0.16, a.z + tz * side * sc * 0.85, col, 0.17, a.yNorm);
      pushDecorPt(a.x + tx * side * sc * 0.45, a.y - sc * 0.24, a.z + tz * side * sc * 0.45, col, 0.16, a.yNorm);
      // 垂带尾
      pushDecorPt(a.x + tx * side * sc * 0.28, a.y - sc * 0.58, a.z + tz * side * sc * 0.28, col, 0.15, a.yNorm);
      pushDecorPt(a.x + tx * side * sc * 0.42, a.y - sc * 0.96, a.z + tz * side * sc * 0.42, col, 0.15, a.yNorm);
    }
  }

  // D) 140 个迷你小礼物盒 & 拐杖糖（白粉相间小拐杖、浅色带蝴蝶丝带小方盒）
  for (let g = 0; g < 140; g++) {
    const kBot = Math.min(layers - 2, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.85)) * (layers - 1)));
    const a = sampleBoughAnchor(kBot, 0.68, 0.96);
    const colBox = pastelDecorPal[(g + 1) % pastelDecorPal.length];
    const colRibbon = pastelDecorPal[(g + 4) % pastelDecorPal.length];
    const tx = -Math.sin(a.theta), tz = Math.cos(a.theta);

    if (g % 2 === 0) {
      // 小礼物方盒轮廓 + 十字丝带（仅 ~0.42 单位大小）
      const hs = 0.21;
      for (const u of [-1, 0, 1]) {
        for (const v of [-1, 0, 1]) {
          const isRib = (u === 0 || v === 0);
          pushDecorPt(a.x + tx * u * hs, a.y + v * hs, a.z + tz * u * hs, isRib ? colRibbon : colBox, isRib ? 0.17 : 0.15, a.yNorm);
        }
      }
      pushDecorPt(a.x + tx * 0.10, a.y + hs * 1.45, a.z + tz * 0.10, colRibbon, 0.16, a.yNorm);
      pushDecorPt(a.x - tx * 0.10, a.y + hs * 1.45, a.z - tz * 0.10, colRibbon, 0.16, a.yNorm);
    } else {
      // 小拐杖糖（浅樱粉/浅薄荷与珍珠白交替）
      const sc = 0.22;
      const hookPts = [
        [0, 1.0], [0.45, 1.35], [0.95, 1.1], [1.0, 0.5],
        [1.0, 0.0], [1.0, -0.5], [1.0, -1.0], [1.0, -1.5]
      ];
      hookPts.forEach(([px, py], pi) => {
        pushDecorPt(a.x + tx * px * sc, a.y + py * sc, a.z + tz * px * sc, pi % 2 === 0 ? colBox : pearlWhite, 0.17, a.yNorm);
      });
    }
  }

  // E) 220 个清透小水晶彩球（浅色珍珠环形装饰）
  for (let o = 0; o < 220; o++) {
    const kBot = Math.min(layers - 1, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.80)) * layers));
    const a = sampleBoughAnchor(kBot, 0.60, 0.98);
    const col = pastelDecorPal[(o + 3) % pastelDecorPal.length];
    const rad = rnd(0.20, 0.28) * (1.0 - a.yNorm * 0.22);
    pushDecorPt(a.x, a.y, a.z, pearlWhite, 0.21, a.yNorm);
    for (let p = 0; p < 10; p++) {
      const pa = (p / 10) * Math.PI * 2;
      pushDecorPt(
        a.x + Math.cos(pa) * rad,
        a.y + Math.sin(pa) * rad * 0.92,
        a.z + Math.sin(pa + 0.8) * rad * 0.65,
        col,
        0.16,
        a.yNorm
      );
    }
  }

  // F) 10 层垂坠浅色珍珠链（细腻均匀分布在各松枝层间）
  const remain = Math.max(0, dTotal - dCursor);
  const chainLayers = layers - 1;
  const ptsPerLayer = Math.floor(remain / chainLayers);
  for (let kBot = 0; kBot < chainLayers; kBot++) {
    const tierStart = kBot / layers;
    const tierSpan = 1.0 / layers;
    const tierOverallY = tierStart + tierSpan * 0.35;
    const coneAtTier = 1.0 - Math.pow(tierOverallY, 0.88) * 0.89;
    const numBoughs = Math.round(12 - kBot * 0.55);
    const colChain = pastelDecorPal[(kBot + 5) % pastelDecorPal.length];
    const colAlt = pastelDecorPal[(kBot + 1) % pastelDecorPal.length];

    for (let m = 0; m < ptsPerLayer; m++) {
      const f = m / ptsPerLayer;
      const theta = f * Math.PI * 2;
      const swagDip = Math.abs(Math.sin(theta * (numBoughs * 0.5) + kBot * 0.34));
      const yNorm = clamp01(tierStart + tierSpan * (0.28 - swagDip * 0.26));
      const r = Math.max(0.22, R * coneAtTier * (0.95 + 0.08 * (1.0 - swagDip)));
      const col = (m % 4 === 0) ? colAlt : colChain;
      pushDecorPt(
        r * Math.cos(theta) + rnd(-0.02, 0.02),
        CFG.treeBaseY + yNorm * H,
        r * Math.sin(theta) + rnd(-0.02, 0.02),
        col,
        rnd(0.15, 0.22),
        yNorm
      );
    }
  }

  const decorGeo = new THREE.BufferGeometry();
  decorGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  decorGeo.setAttribute('aColor', new THREE.BufferAttribute(dCols, 3));
  decorGeo.setAttribute('aSize', new THREE.BufferAttribute(dSizes, 1));
  decorGeo.setAttribute('aHeightFrac', new THREE.BufferAttribute(dHFracs, 1));
  decorGeo.setAttribute('aPhase', new THREE.BufferAttribute(dPhases, 1));

  const decorUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uGroundY: sharedUniforms.uGroundY,
    uSweep: { value: 0 },
    uAlpha: { value: 0 }
  };

  function makeDecorMat(isReflection) {
    return bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        ...decorUniforms,
        uTex: { value: textures.glowSharp },
        uIsReflection: { value: isReflection ? 1.0 : 0.0 }
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aHeightFrac;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uGroundY;
        uniform float uSweep;
        uniform float uIsReflection;
        varying vec3 vColor;
        varying float vReveal;
        void main() {
          vColor = aColor;
          float reveal = smoothstep(aHeightFrac * 0.84, aHeightFrac * 0.84 + 0.16, uSweep);
          float sparkle = 0.72 + 0.28 * sin(uTime * 2.6 + aPhase);
          vReveal = reveal * sparkle;

          vec3 p = position;
          if (uIsReflection > 0.5) {
            p.y = uGroundY - (p.y - uGroundY);
            float depth = max(0.0, uGroundY - p.y);
            p.x += sin(aPhase * 13.0) * (0.06 + depth * 0.04) + sin(p.z * 1.5 + uTime * 1.4) * 0.08;
            vReveal *= step(p.y, uGroundY + 0.05) * exp(-depth * 0.28) * smoothstep(5.2, 0.5, depth) * 0.52;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * reveal * uPixelRatio * (155.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uAlpha;
        varying vec3 vColor;
        varying float vReveal;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float a = t.a * vReveal * uAlpha;
          if (a < 0.008) discard;
          gl_FragColor = vec4(vColor * 2.25, a * 1.15);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), decorUniforms);
  }

  const decorPts = new THREE.Points(decorGeo, makeDecorMat(false));
  decorPts.renderOrder = 4;
  treeGroup.add(decorPts);

  const reflDecorPts = new THREE.Points(decorGeo, makeDecorMat(true));
  reflDecorPts.renderOrder = 0;
  reflectionGroup.add(reflDecorPts);

  // ----------------------------------------------------------
  // 3. 1,850 颗暖金、浅粉、冰蓝闪烁彩灯
  // ----------------------------------------------------------
  const fCount = CFG.fairyLights;
  const fPos = new Float32Array(fCount * 3);
  const fCols = new Float32Array(fCount * 3);
  const fSizes = new Float32Array(fCount);
  const fPhases = new Float32Array(fCount);
  const fHFracs = new Float32Array(fCount);

  const gold1 = new THREE.Color('#ffd67a');
  const gold2 = new THREE.Color('#ffbe4d');
  const roseGem = new THREE.Color('#ffb2d8');
  const iceGem = new THREE.Color('#78d4ff');

  for (let i = 0; i < fCount; i++) {
    const kBot = Math.min(layers - 1, Math.floor((1.0 - Math.pow(rnd(0, 1), 0.76)) * layers));
    const tierStart = kBot / layers;
    const tierSpan = 1.0 / layers;
    const rho = rnd(0.45, 1.04);
    const numBoughs = Math.round(12 - kBot * 0.55);
    const theta = rnd(0, Math.PI * 2);
    const lobe = 0.72 + 0.28 * (0.5 + 0.5 * Math.cos(theta * numBoughs + kBot * 0.68));

    const yInTier = 1.0 - rho * 0.74 - Math.pow(rho, 1.75) * 0.48;
    const yNorm = clamp01(tierStart + tierSpan * yInTier);
    const tierOverallY = tierStart + tierSpan * 0.5;
    const coneAtTier = 1.0 - Math.pow(tierOverallY, 0.88) * 0.89;
    const tierFlare = 0.22 + 0.98 * Math.pow(rho, 0.76);
    const r = Math.max(0.12, R * coneAtTier * tierFlare * lobe);

    fPos[i * 3]     = r * Math.cos(theta);
    fPos[i * 3 + 1] = CFG.treeBaseY + yNorm * H;
    fPos[i * 3 + 2] = r * Math.sin(theta);
    fHFracs[i] = yNorm;

    const c = new THREE.Color();
    const sel = rnd(0, 1);
    if (sel < 0.56) {
      c.copy(gold1).lerp(gold2, rnd(0, 1));
      fSizes[i] = rnd(0.48, 0.96);
    } else if (sel < 0.80) {
      c.copy(roseGem);
      fSizes[i] = rnd(0.44, 0.82);
    } else {
      c.copy(iceGem);
      fSizes[i] = rnd(0.42, 0.78);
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
            p.x += sin(aPhase * 15.0) * (0.06 + depth * 0.04) + sin(p.z * 1.6 + uTime * 1.4) * 0.09;
            vVis *= step(p.y, uGroundY + 0.05) * exp(-depth * 0.28) * smoothstep(5.2, 0.5, depth) * 0.65;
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
  // 4. 自然弯曲起伏的三重星尘丝带（外暖金、柔浅粉珍珠、冰蓝银）
  // ----------------------------------------------------------
  const ribbonUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uProgress: { value: 0 },
    uPreOutline: { value: 0 },
    uAlpha: { value: 0 }
  };

  function addOrganicGarlandRibbon(colBotHex, colTopHex, offsetAng, phaseSeed, tubeRadius) {
    const pts = [];
    const sampleN = 240;
    for (let i = 0; i <= sampleN; i++) {
      const t = i / sampleN;
      const baseAngle = t * CFG.spiralTurns * Math.PI * 2 + offsetAng;
      const angle = baseAngle + Math.sin(t * Math.PI * 5.0 + phaseSeed) * 0.24;

      const swagY =
        Math.sin(t * CFG.spiralTurns * Math.PI * 3.0 + phaseSeed * 1.5) * 0.60 * (1.0 - t * 0.58) +
        Math.cos(angle * 2.5 + t * 6.0) * 0.22 * (1.0 - t * 0.45);
      const y = clamp01(t) * H + CFG.treeBaseY + swagY;

      const baseCone = R * (1.0 - Math.pow(t, 0.88) * 0.89);
      const radialWave = 1.0 + 0.13 * Math.sin(t * 15.0 + phaseSeed) + 0.08 * Math.cos(angle * 2.0 + phaseSeed * 1.2);
      const r = Math.max(0.08, baseCone * 0.99 * radialWave + 0.06);

      pts.push(new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 640, tubeRadius, 8, false);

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
          float litReveal = smoothstep(vU - 0.025, vU, uProgress);
          float preVis = uPreOutline * 0.16;
          float reveal = max(preVis, litReveal);

          float ndv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
          float softProfile = pow(ndv, 1.9);

          float tipBoost = exp(-abs(vU - uProgress) * 24.0) * smoothstep(0.01, 0.08, uProgress) * (1.0 - smoothstep(0.95, 1.0, uProgress));
          float flowWave = 0.72 + 0.28 * sin(uTime * 3.2 - vU * 24.0);
          float sparkleMod = 0.78 + 0.22 * sin(vU * 140.0 + uTime * 4.5);

          float topAtten = mix(1.0, 0.56, smoothstep(0.68, 1.0, vU));
          vec3 preCol = vec3(0.46, 0.74, 1.0);
          vec3 litCol = mix(uColBot, uColTop, vU);
          vec3 col = mix(preCol, litCol, litReveal) * (1.18 * flowWave * sparkleMod + tipBoost * 1.4) * topAtten;

          float a = softProfile * (reveal * 0.76 + tipBoost * 0.75) * uAlpha * topAtten;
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

    const haloN = 1800;
    const hPos = new Float32Array(haloN * 3);
    const hT = new Float32Array(haloN);
    const hSizes = new Float32Array(haloN);
    const hPhases = new Float32Array(haloN);
    for (let i = 0; i < haloN; i++) {
      const t = rnd(0, 1);
      const pOnCurve = curve.getPointAt(t);
      const coreTight = i % 3 === 0 ? 0.08 : 0.28;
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

  // 外暖金 + 浅粉珍珠 + 冰蓝碎银丝光星尘带
  addOrganicGarlandRibbon('#ffe594', '#ffbe4d', 0.0, 0.8, 0.036);
  addOrganicGarlandRibbon('#ffc6e0', '#b8e4ff', Math.PI * 0.92, 3.1, 0.032);

  // ----------------------------------------------------------
  // 5. 真正的 3D 冰晶细节层
  //    粒子负责空气感，这一层负责可读的体积、反光面和前后遮挡。
  // ----------------------------------------------------------
  const detailGroup = new THREE.Group();

  const shardMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending
  });
  const shardGeo = new THREE.OctahedronGeometry(0.28, 0);
  const shardCount = 118;
  const shards = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  const shardDummy = new THREE.Object3D();
  const shardPalette = [
    new THREE.Color('#9fe5ff'),
    new THREE.Color('#d9f5ff'),
    new THREE.Color('#ffd98a'),
    new THREE.Color('#ffb9d9')
  ];
  for (let i = 0; i < shardCount; i++) {
    const h = 0.06 + (i / shardCount) * 0.86 + rnd(-0.026, 0.026);
    const cone = 1.0 - Math.pow(clamp01(h), 0.86) * 0.90;
    const angle = rnd(0, Math.PI * 2) + h * 7.6;
    const radius = Math.max(0.30, R * cone * rnd(0.56, 0.98));
    shardDummy.position.set(
      Math.cos(angle) * radius,
      CFG.treeBaseY + h * H + rnd(-0.18, 0.18),
      Math.sin(angle) * radius
    );
    shardDummy.rotation.set(rnd(-0.8, 0.8), angle + rnd(-0.5, 0.5), rnd(-0.8, 0.8));
    const sx = rnd(0.48, 0.92);
    shardDummy.scale.set(sx, rnd(1.05, 2.10), sx * rnd(0.72, 1.08));
    shardDummy.updateMatrix();
    shards.setMatrixAt(i, shardDummy.matrix);
    shards.setColorAt(i, shardPalette[i % shardPalette.length]);
  }
  shards.instanceMatrix.needsUpdate = true;
  if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
  shards.renderOrder = 3;
  detailGroup.add(shards);

  // 立体挂球：低面数水晶球 + 金属小挂环，远看是光点，近看能读出物件。
  // 分批使用四种材质，保留实例化性能，同时让球体拥有真实高光和明确色彩。
  const baubleColors = [0xffc85c, 0xff9fc7, 0x86dfff, 0xd9b8ff];
  const baubleMats = baubleColors.map((color) => new THREE.MeshPhongMaterial({
    color,
    emissive: new THREE.Color(color).multiplyScalar(0.24),
    emissiveIntensity: 0.95,
    specular: 0xffffff,
    shininess: 110,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false
  }));
  const baubleGeo = new THREE.SphereGeometry(0.17, 12, 8);
  const baubleCount = 46;
  const baubleBatchSize = Math.ceil(baubleCount / baubleMats.length);
  const baubleBatches = baubleMats.map((material) => new THREE.InstancedMesh(baubleGeo, material, baubleBatchSize));
  const hookMat = new THREE.MeshBasicMaterial({
    color: 0xffd27c,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false
  });
  const hookGeo = new THREE.TorusGeometry(0.105, 0.018, 6, 12);
  const hooks = new THREE.InstancedMesh(hookGeo, hookMat, baubleCount);
  const capGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.11, 8);
  const caps = new THREE.InstancedMesh(capGeo, hookMat, baubleCount);
  const baubleDummy = new THREE.Object3D();
  const hookDummy = new THREE.Object3D();
  for (let i = 0; i < baubleCount; i++) {
    const h = 0.12 + (i / baubleCount) * 0.72 + rnd(-0.028, 0.028);
    const cone = 1.0 - Math.pow(clamp01(h), 0.88) * 0.89;
    const angle = i * 2.39996 + rnd(-0.18, 0.18);
    const radius = Math.max(0.40, R * cone * rnd(0.92, 1.08));
    const x = Math.cos(angle) * radius;
    const y = CFG.treeBaseY + h * H;
    const z = Math.sin(angle) * radius;
    baubleDummy.position.set(x, y, z);
    baubleDummy.rotation.set(rnd(-0.22, 0.22), angle, rnd(-0.22, 0.22));
    const scale = rnd(0.92, 1.22);
    baubleDummy.scale.setScalar(scale);
    baubleDummy.updateMatrix();
    const batchIndex = i % baubleBatches.length;
    const batchSlot = Math.floor(i / baubleBatches.length);
    baubleBatches[batchIndex].setMatrixAt(batchSlot, baubleDummy.matrix);

    hookDummy.position.set(x, y + 0.235 * scale, z);
    hookDummy.rotation.set(Math.PI / 2, 0, angle);
    hookDummy.scale.setScalar(scale);
    hookDummy.updateMatrix();
    hooks.setMatrixAt(i, hookDummy.matrix);

    hookDummy.position.set(x, y + 0.145 * scale, z);
    hookDummy.rotation.set(0, 0, 0);
    hookDummy.scale.setScalar(scale);
    hookDummy.updateMatrix();
    caps.setMatrixAt(i, hookDummy.matrix);
  }
  baubleBatches.forEach((batch) => {
    batch.instanceMatrix.needsUpdate = true;
    batch.renderOrder = 5;
  });
  hooks.instanceMatrix.needsUpdate = true;
  caps.instanceMatrix.needsUpdate = true;
  hooks.renderOrder = 5;
  caps.renderOrder = 5;
  detailGroup.add(...baubleBatches, hooks, caps);

  // 五角星使用挤出几何，而不是一张始终朝向镜头的 billboard。
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 === 0 ? 0.62 : 0.27;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.055,
    bevelThickness: 0.045,
    curveSegments: 2
  });
  starGeo.center();
  const starMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd875,
    emissive: 0xff9d32,
    emissiveIntensity: 1.55,
    metalness: 0.35,
    roughness: 0.18,
    clearcoat: 0.92,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.position.set(0, CFG.treeBaseY + H + 0.56, 0.06);
  starMesh.rotation.z = 0.10;
  starMesh.scale.setScalar(1.14);
  starMesh.renderOrder = 6;
  detailGroup.add(starMesh);

  function setDetailState(alpha, progress) {
    const reveal = clamp01(progress);
    const base = clamp01(alpha);
    const objectReveal = clamp01((reveal - 0.05) / 0.30);
    shardMat.opacity = base * objectReveal * (0.16 + reveal * 0.48);
    baubleMats.forEach((material) => {
      material.opacity = base * objectReveal * 0.98;
    });
    hookMat.opacity = base * objectReveal * 0.88;
    starMat.opacity = base * clamp01((reveal - 0.92) / 0.08);
    detailGroup.rotation.y = Math.sin(sharedUniforms.uTime.value * 0.16) * 0.018;
  }

  setDetailState(0, 0);

  scene.add(treeGroup);
  treeGroup.add(detailGroup);
  scene.add(reflectionGroup);

  return {
    treeGroup,
    reflectionGroup,
    treeUniforms,
    fairyUniforms,
    decorUniforms,
    ribbonUniforms,
    setDetailState
  };
}
