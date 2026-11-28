import * as THREE from 'three';
import { CFG, rnd, bindSharedUniforms } from '../config.js';

/**
 * 电影级全域高空多形态 3D 烟花系统（告别幼教平铺对称圆贴画）：
 * 1) 真实两段式物理：发射拖尾曳光火箭升空阶段 (`climbDur`) -> 高空定点绚丽爆裂 (`burstAge`)
 * 2) 4 种截然不同的真实烟花弹型 (`shellType`):
 *    - 0: 不对称自然破空菊花/牡丹（带微风漂移与不规则丛簇速度抖动）
 *    - 1: 长拖尾流金垂柳（长弧线缓坠、金色碎芒闪耀飘落）
 *    - 2: 3D 倾斜子母双环（倾斜光环 + 撞色花蕊内爆）
 *    - 3: 星雨闪爆礼花（高闪烁钻石星点与绚丽碎尾）
 * 3) 高雅冬夜互补配色盘（暖香槟金、浅樱桃粉、冰晶银蓝、薄荷极光绿、柔雾淡紫、碎钻白）
 */
export function createFireworkSystem(scene, sharedUniforms, textures) {
  const pool = [];

  const palettes = [
    [new THREE.Color('#fff29c'), new THREE.Color('#ffd454')], // 0: 明亮浅黄色 / 柠檬香槟金（清晰醒目）
    [new THREE.Color('#ffffff'), new THREE.Color('#a6dcff')], // 1: 晶亮银白冰蓝
    [new THREE.Color('#ffa8cf'), new THREE.Color('#ffe5f0')], // 2: 柔雾浅樱粉
    [new THREE.Color('#6ee8ff'), new THREE.Color('#3098ff')], // 3: 清澈冰青蓝
    [new THREE.Color('#4afab8'), new THREE.Color('#19c48c')], // 4: 薄荷翡翠绿
    [new THREE.Color('#e6c8ff'), new THREE.Color('#ffabd8')], // 5: 梦幻淡紫粉
    [new THREE.Color('#fff6b0'), new THREE.Color('#ffe066')]  // 6: 暖柔浅黄流金
  ];

  function createInstance() {
    const totalSegs = CFG.fwOuterRays * CFG.fwOuterSegs + CFG.fwInnerRays * CFG.fwInnerSegs;
    const lineVertCount = totalSegs * 2;
    const totalRays = CFG.fwOuterRays + CFG.fwInnerRays;

    const lineDummyPos = new Float32Array(lineVertCount * 3);
    const lineVel = new Float32Array(lineVertCount * 3);
    const lineCol = new Float32Array(lineVertCount * 3);
    const lineTimeOff = new Float32Array(lineVertCount);
    const lineAlong = new Float32Array(lineVertCount);
    const linePhase = new Float32Array(lineVertCount);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(lineDummyPos, 3));
    lineGeo.setAttribute('aVelocity', new THREE.BufferAttribute(lineVel, 3));
    lineGeo.setAttribute('aColor', new THREE.BufferAttribute(lineCol, 3));
    lineGeo.setAttribute('aTimeOff', new THREE.BufferAttribute(lineTimeOff, 1));
    lineGeo.setAttribute('aAlong', new THREE.BufferAttribute(lineAlong, 1));
    lineGeo.setAttribute('aPhase', new THREE.BufferAttribute(linePhase, 1));

    const launchVec = new THREE.Vector3();
    const originVec = new THREE.Vector3();
    const windVec = new THREE.Vector3();
    const birthUni = { value: 0 };
    const climbDurUni = { value: 0.6 };
    const durationUni = { value: 3.0 };
    const dragUni = { value: 1.32 };
    const gravUni = { value: 1.85 };

    // ---------- 1) 爆炸礼花射线线段 ----------
    const lineMat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uTime: sharedUniforms.uTime,
        uOrigin: { value: originVec },
        uWind: { value: windVec },
        uBirth: birthUni,
        uClimbDur: climbDurUni,
        uDuration: durationUni,
        uDrag: dragUni,
        uGrav: gravUni
      },
      vertexShader: `
        attribute vec3 aVelocity;
        attribute vec3 aColor;
        attribute float aTimeOff;
        attribute float aAlong;
        attribute float aPhase;

        uniform float uTime;
        uniform vec3 uOrigin;
        uniform vec3 uWind;
        uniform float uBirth;
        uniform float uClimbDur;
        uniform float uDuration;
        uniform float uDrag;
        uniform float uGrav;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float age = uTime - (uBirth + uClimbDur);
          float life = age / uDuration;
          if (age < 0.0 || life > 1.0) {
            vAlpha = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float tailShrink = mix(1.0, 0.40, smoothstep(0.35, 0.96, life));
          float t = max(0.0, age - aTimeOff * tailShrink);
          float disp = (1.0 - exp(-uDrag * t)) / uDrag;
          vec3 pos = uOrigin + aVelocity * disp + uWind * (t * t * 0.25);
          pos.y -= 0.5 * uGrav * t * t;

          float shimmer = mix(1.0, 0.58 + 0.42 * sin(age * 14.0 + aPhase), smoothstep(0.45, 0.96, life));
          float lifeEnv = smoothstep(0.0, 0.03, age) * pow(1.0 - life, 1.15);

          vColor = aColor * mix(0.65, 1.85, aAlong);
          vAlpha = lifeEnv * pow(aAlong, 0.65) * shimmer * 1.0;

          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.005) discard;
          gl_FragColor = vec4(vColor, vAlpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), { uTime: sharedUniforms.uTime });

    const lines = new THREE.LineSegments(lineGeo, lineMat);
    lines.frustumCulled = false;
    lines.renderOrder = 4;
    scene.add(lines);

    // ---------- 2) 爆炸射线末端闪烁火星 ----------
    const tipDummyPos = new Float32Array(totalRays * 3);
    const tipVel = new Float32Array(totalRays * 3);
    const tipCol = new Float32Array(totalRays * 3);
    const tipSize = new Float32Array(totalRays);
    const tipPhase = new Float32Array(totalRays);

    const tipGeo = new THREE.BufferGeometry();
    tipGeo.setAttribute('position', new THREE.BufferAttribute(tipDummyPos, 3));
    tipGeo.setAttribute('aVelocity', new THREE.BufferAttribute(tipVel, 3));
    tipGeo.setAttribute('aColor', new THREE.BufferAttribute(tipCol, 3));
    tipGeo.setAttribute('aSize', new THREE.BufferAttribute(tipSize, 1));
    tipGeo.setAttribute('aPhase', new THREE.BufferAttribute(tipPhase, 1));

    const tipMat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uTime: sharedUniforms.uTime,
        uPixelRatio: sharedUniforms.uPixelRatio,
        uTex: { value: textures.glow },
        uOrigin: lineMat.uniforms.uOrigin,
        uWind: lineMat.uniforms.uWind,
        uBirth: birthUni,
        uClimbDur: climbDurUni,
        uDuration: durationUni,
        uDrag: dragUni,
        uGrav: gravUni
      },
      vertexShader: `
        attribute vec3 aVelocity;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uOrigin;
        uniform vec3 uWind;
        uniform float uBirth;
        uniform float uClimbDur;
        uniform float uDuration;
        uniform float uDrag;
        uniform float uGrav;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float age = uTime - (uBirth + uClimbDur);
          float life = age / uDuration;
          if (age < 0.0 || life > 1.0) {
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float disp = (1.0 - exp(-uDrag * age)) / uDrag;
          vec3 pos = uOrigin + aVelocity * disp + uWind * (age * age * 0.25);
          pos.y -= 0.5 * uGrav * age * age;

          float shimmer = mix(1.0, 0.42 + 0.58 * sin(age * 20.0 + aPhase), smoothstep(0.32, 0.96, life));
          float lifeEnv = smoothstep(0.0, 0.03, age) * pow(1.0 - life, 1.15);

          vColor = aColor * 1.72;
          vAlpha = lifeEnv * shimmer;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * mix(1.05, 0.48, life) * uPixelRatio * (86.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float a = t.a * vAlpha;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vColor, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), {
      uTime: sharedUniforms.uTime,
      uPixelRatio: sharedUniforms.uPixelRatio,
      uOrigin: lineMat.uniforms.uOrigin,
      uWind: lineMat.uniforms.uWind,
      uBirth: birthUni,
      uClimbDur: climbDurUni,
      uDuration: durationUni,
      uDrag: dragUni,
      uGrav: gravUni
    });

    const tips = new THREE.Points(tipGeo, tipMat);
    tips.frustumCulled = false;
    tips.renderOrder = 4;
    scene.add(tips);

    // ---------- 3) 升空火箭曳光尾巴 + 弹头火星 ----------
    const rocketTrailN = 28;
    const rFrac = new Float32Array(rocketTrailN);
    const rJitter = new Float32Array(rocketTrailN * 2);
    const rDummy = new Float32Array(rocketTrailN * 3);
    for (let i = 0; i < rocketTrailN; i++) {
      rFrac[i] = i / (rocketTrailN - 1); // 0=弹头 -> 1=尾端
      rJitter[i * 2] = rnd(-0.22, 0.22);
      rJitter[i * 2 + 1] = rnd(-0.22, 0.22);
    }
    const rocketGeo = new THREE.BufferGeometry();
    rocketGeo.setAttribute('position', new THREE.BufferAttribute(rDummy, 3));
    rocketGeo.setAttribute('aBackFrac', new THREE.BufferAttribute(rFrac, 1));
    rocketGeo.setAttribute('aJitter', new THREE.BufferAttribute(rJitter, 2));

    const rocketMat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uTime: sharedUniforms.uTime,
        uPixelRatio: sharedUniforms.uPixelRatio,
        uTex: { value: textures.glow },
        uLaunchPos: { value: launchVec },
        uBurstPos: lineMat.uniforms.uOrigin,
        uBirth: birthUni,
        uClimbDur: climbDurUni
      },
      vertexShader: `
        attribute float aBackFrac;
        attribute vec2 aJitter;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uLaunchPos;
        uniform vec3 uBurstPos;
        uniform float uBirth;
        uniform float uClimbDur;
        varying float vAlpha;
        varying float vHead;
        void main() {
          if (uClimbDur <= 0.01) {
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float age = uTime - uBirth;
          if (age < 0.0 || age > uClimbDur + 0.12) {
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float sampleT = clamp((age - aBackFrac * 0.22) / uClimbDur, 0.0, 1.0);
          // 火箭减速抛物爬升曲线
          float climbEase = 1.0 - pow(1.0 - sampleT, 1.85);
          vec3 p = mix(uLaunchPos, uBurstPos, climbEase);
          // 微弱弧形横向飘弧
          p.x += sin(climbEase * 3.14159265) * 0.55;
          p.x += aJitter.x * aBackFrac;
          p.z += aJitter.y * aBackFrac;

          vHead = 1.0 - aBackFrac;
          float climbEndFade = 1.0 - smoothstep(uClimbDur * 0.92, uClimbDur + 0.10, age);
          vAlpha = pow(vHead, 1.4) * climbEndFade * smoothstep(0.0, 0.05, age);

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = mix(0.28, 1.15, vHead) * uPixelRatio * (88.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        varying float vAlpha;
        varying float vHead;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float a = t.a * vAlpha * 0.92;
          if (a < 0.004) discard;
          vec3 col = mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.98, 0.88), vHead);
          gl_FragColor = vec4(col * 1.35, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), {
      uTime: sharedUniforms.uTime,
      uPixelRatio: sharedUniforms.uPixelRatio,
      uOrigin: lineMat.uniforms.uOrigin,
      uBirth: birthUni,
      uClimbDur: climbDurUni
    });

    const rocketPts = new THREE.Points(rocketGeo, rocketMat);
    rocketPts.frustumCulled = false;
    rocketPts.renderOrder = 4;
    scene.add(rocketPts);

    // ---------- 4) 爆破瞬时微闪光 ----------
    const flashGeo = new THREE.BufferGeometry();
    flashGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));
    const flashColUni = { value: new THREE.Color('#ffffff') };

    const flashMat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uTime: sharedUniforms.uTime,
        uPixelRatio: sharedUniforms.uPixelRatio,
        uTex: { value: textures.glow },
        uOrigin: lineMat.uniforms.uOrigin,
        uBirth: birthUni,
        uClimbDur: climbDurUni,
        uFlashColor: flashColUni
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uOrigin;
        uniform float uBirth;
        uniform float uClimbDur;
        varying float vAlpha;
        void main() {
          float age = uTime - (uBirth + uClimbDur);
          if (age < 0.0 || age > 0.55) {
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          vAlpha = smoothstep(0.0, 0.03, age) * exp(-age * 13.0);
          vec4 mv = modelViewMatrix * vec4(uOrigin, 1.0);
          gl_PointSize = (5.8 + age * 8.0) * uPixelRatio * (105.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform vec3 uFlashColor;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(uFlashColor * 1.15, t.a * vAlpha * 0.30);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), {
      uTime: sharedUniforms.uTime,
      uPixelRatio: sharedUniforms.uPixelRatio,
      uOrigin: lineMat.uniforms.uOrigin,
      uBirth: birthUni,
      uClimbDur: climbDurUni,
      uFlashColor: flashColUni
    });

    const flash = new THREE.Points(flashGeo, flashMat);
    flash.frustumCulled = false;
    flash.renderOrder = 4;
    scene.add(flash);

    return {
      lines,
      tips,
      rocketPts,
      flash,
      lineGeo,
      tipGeo,
      lineMat,
      launchVec,
      windVec,
      birthUni,
      climbDurUni,
      durationUni,
      dragUni,
      gravUni,
      flashColUni,
      active: false
    };
  }

  for (let i = 0; i < CFG.fwPoolSize; i++) {
    const inst = createInstance();
    inst.lines.visible = false;
    inst.tips.visible = false;
    inst.rocketPts.visible = false;
    inst.flash.visible = false;
    pool.push(inst);
  }

  function populateShell(inst, rayOffset, segOffset, rayCount, segCount, minSpd, maxSpd, pal, shellType, isInner, tiltQuat) {
    const lVel = inst.lineGeo.attributes.aVelocity.array;
    const lCol = inst.lineGeo.attributes.aColor.array;
    const lTimeOff = inst.lineGeo.attributes.aTimeOff.array;
    const lAlong = inst.lineGeo.attributes.aAlong.array;
    const lPhase = inst.lineGeo.attributes.aPhase.array;

    const tVel = inst.tipGeo.attributes.aVelocity.array;
    const tCol = inst.tipGeo.attributes.aColor.array;
    const tSize = inst.tipGeo.attributes.aSize.array;
    const tPhase = inst.tipGeo.attributes.aPhase.array;

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const trailSpan = shellType === 1
      ? (isInner ? 0.55 : 0.92) // 垂柳烟花超长曳尾
      : (isInner ? 0.36 : 0.54);

    const dir = new THREE.Vector3();

    for (let r = 0; r < rayCount; r++) {
      let dx, dy, dz;
      if (shellType === 2 && !isInner) {
        // 3D 倾斜星环礼花：外层集中在一个随机倾角的 3D 环带内，打破千篇一律球形
        const ang = (r / rayCount) * Math.PI * 2 + rnd(-0.08, 0.08);
        dir.set(Math.cos(ang), rnd(-0.18, 0.18), Math.sin(ang)).normalize();
        dir.applyQuaternion(tiltQuat);
        dx = dir.x; dy = dir.y; dz = dir.z;
      } else {
        // 非规整球面分布：叠加不对称自然起伏扰动（打破幼教规整圆形线稿感）
        const fy = 1 - (r / Math.max(1, rayCount - 1)) * 2;
        const radY = Math.sqrt(Math.max(0, 1 - fy * fy));
        const theta = goldenAngle * r + rnd(-0.22, 0.22);
        dx = Math.cos(theta) * radY + rnd(-0.14, 0.14);
        dy = fy + rnd(-0.12, 0.14);
        dz = Math.sin(theta) * radY + rnd(-0.14, 0.14);
        const invLen = 1 / Math.hypot(dx, dy, dz);
        dx *= invLen; dy *= invLen; dz *= invLen;
      }

      // 自然分簇爆速（使绽放边缘锯齿错落而不是光滑圆周）
      const clusterVar = 0.84 + 0.32 * Math.abs(Math.sin(dx * 5.0 + dy * 4.0));
      const speed = rnd(minSpd, maxSpd) * clusterVar;
      const vx = dx * speed;
      const vy = dy * speed;
      const vz = dz * speed;

      const c = isInner
        ? new THREE.Color('#fff2d6').lerp(pal[0], 0.45)
        : pal[0].clone().lerp(pal[1], rnd(0, 1));
      const phase = rnd(0, Math.PI * 2);

      const ti = rayOffset + r;
      tVel[ti * 3] = vx; tVel[ti * 3 + 1] = vy; tVel[ti * 3 + 2] = vz;
      tCol[ti * 3] = c.r; tCol[ti * 3 + 1] = c.g; tCol[ti * 3 + 2] = c.b;
      tSize[ti] = shellType === 3
        ? rnd(0.92, 1.45) // 星雨礼花闪点更大更晶亮
        : (isInner ? rnd(0.55, 0.90) : rnd(0.72, 1.24));
      tPhase[ti] = phase;

      for (let s = 0; s < segCount; s++) {
        const a0 = s / segCount;
        const a1 = (s + 1) / segCount;
        const off0 = (1.0 - a0) * trailSpan;
        const off1 = (1.0 - a1) * trailSpan;

        const vIdx = (segOffset + r * segCount + s) * 2;
        for (let end = 0; end < 2; end++) {
          const vi = vIdx + end;
          lVel[vi * 3] = vx; lVel[vi * 3 + 1] = vy; lVel[vi * 3 + 2] = vz;
          lCol[vi * 3] = c.r; lCol[vi * 3 + 1] = c.g; lCol[vi * 3 + 2] = c.b;
          lTimeOff[vi] = end === 0 ? off0 : off1;
          lAlong[vi]   = end === 0 ? a0 : a1;
          lPhase[vi]   = phase;
        }
      }
    }
  }

  /**
   * 发射高空烟花（含可选发射曳尾爬升阶段 + 4 种随机弹型）
   */
  function launch(currentTime, burstX, burstY, burstZ, paletteIdx, scale = 1.0, opts = {}) {
    const inst = pool.find((p) => !p.active) || pool[0];
    inst.active = true;
    inst.lines.visible = true;
    inst.tips.visible = true;
    inst.rocketPts.visible = true;
    inst.flash.visible = true;

    const climbDur = opts.climbDur ?? 0.65;
    const shellType = opts.shellType ?? Math.floor(Math.random() * 4);
    const launchX = opts.launchX ?? (burstX + rnd(-3.2, 3.2));
    const launchY = opts.launchY ?? (CFG.groundY + rnd(-0.2, 1.8));
    const launchZ = opts.launchZ ?? (burstZ + rnd(-2.0, 2.0));

    inst.birthUni.value = currentTime;
    inst.climbDurUni.value = climbDur;
    inst.durationUni.value = shellType === 1 ? rnd(3.2, 3.9) : rnd(2.6, 3.3);
    inst.dragUni.value = shellType === 1 ? 1.08 : 1.32;
    inst.gravUni.value = shellType === 1 ? 2.75 : 1.95;

    inst.launchVec.set(launchX, launchY, launchZ);
    inst.lineMat.uniforms.uOrigin.value.set(burstX, burstY, burstZ);
    inst.windVec.set(rnd(-1.4, 1.4), 0, rnd(-0.5, 0.5));

    const pal = palettes[paletteIdx % palettes.length];
    const innerPal = palettes[(paletteIdx + 2) % palettes.length];
    inst.flashColUni.value.copy(pal[0]).lerp(new THREE.Color('#ffffff'), 0.50);

    const tiltQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rnd(-0.85, 0.85), rnd(-0.85, 0.85), rnd(-0.85, 0.85))
    );

    const spdMul = shellType === 1 ? 0.88 : 1.0;
    populateShell(inst, 0, 0, CFG.fwOuterRays, CFG.fwOuterSegs, 6.8 * scale * spdMul, 11.4 * scale * spdMul, pal, shellType, false, tiltQuat);
    populateShell(
      inst,
      CFG.fwOuterRays,
      CFG.fwOuterRays * CFG.fwOuterSegs,
      CFG.fwInnerRays,
      CFG.fwInnerSegs,
      3.4 * scale,
      5.6 * scale,
      shellType === 2 ? innerPal : pal,
      shellType,
      true,
      tiltQuat
    );

    inst.lineGeo.attributes.aVelocity.needsUpdate = true;
    inst.lineGeo.attributes.aColor.needsUpdate = true;
    inst.lineGeo.attributes.aTimeOff.needsUpdate = true;
    inst.lineGeo.attributes.aAlong.needsUpdate = true;
    inst.lineGeo.attributes.aPhase.needsUpdate = true;

    inst.tipGeo.attributes.aVelocity.needsUpdate = true;
    inst.tipGeo.attributes.aColor.needsUpdate = true;
    inst.tipGeo.attributes.aSize.needsUpdate = true;
    inst.tipGeo.attributes.aPhase.needsUpdate = true;
  }

  function update(currentTime) {
    for (const inst of pool) {
      if (inst.active) {
        const age = currentTime - inst.birthUni.value;
        if (age > inst.climbDurUni.value + inst.durationUni.value + 0.15) {
          inst.active = false;
          inst.lines.visible = false;
          inst.tips.visible = false;
          inst.rocketPts.visible = false;
          inst.flash.visible = false;
        }
      }
    }
  }

  function resetAll() {
    for (const inst of pool) {
      inst.active = false;
      inst.lines.visible = false;
      inst.tips.visible = false;
      inst.rocketPts.visible = false;
      inst.flash.visible = false;
    }
  }

  return { launch, update, resetAll, paletteCount: palettes.length };
}
