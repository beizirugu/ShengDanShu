import * as THREE from 'three';
import { CFG, rnd, bindSharedUniforms } from '../config.js';

/**
 * 3D 球形菊花 / 蒲公英烟花系统（对标视频 00:09–00:19 丝状细长发光射线）：
 * - 每朵烟花由 THREE.LineSegments 连续弧形射线（外层 210 条 × 12 段 + 内层花蕊 52 条 × 7 段）
 *   + 前端闪烁火星粒子 (Points) + 中心瞬时爆发闪光光晕 (Points) 共同构成。
 * - 解析空气阻力公式 (1 - exp(-k*t))/k + 重力微弯下坠，绝不倒缩。
 */
export function createFireworkSystem(scene, sharedUniforms, textures) {
  const pool = [];

  const palettes = [
    [new THREE.Color('#ffd978'), new THREE.Color('#ff9a38')], // 0: 暖鎏金
    [new THREE.Color('#ffffff'), new THREE.Color('#9cd4ff')], // 1: 银白冰蓝
    [new THREE.Color('#66e0ff'), new THREE.Color('#2488ff')], // 2: 冰青蓝
    [new THREE.Color('#38f5ae'), new THREE.Color('#14b580')], // 3: 薄荷翡翠绿
    [new THREE.Color('#d8b2ff'), new THREE.Color('#9668ff')], // 4: 柔雾淡紫罗兰
    [new THREE.Color('#fff9de'), new THREE.Color('#ffd87a')]  // 5: 皇室香槟星银（专用于树顶星冠庆祝烟花）
  ];

  function createInstance() {
    const totalSegs = CFG.fwOuterRays * CFG.fwOuterSegs + CFG.fwInnerRays * CFG.fwInnerSegs;
    const lineVertCount = totalSegs * 2;
    const totalRays = CFG.fwOuterRays + CFG.fwInnerRays;

    // 线段射线属性
    const lineDummyPos = new Float32Array(lineVertCount * 3);
    const lineVel = new Float32Array(lineVertCount * 3);
    const lineCol = new Float32Array(lineVertCount * 3);
    const lineTimeOff = new Float32Array(lineVertCount); // 相对爆发头部的回溯时间偏移 [0..trailSpan]
    const lineAlong = new Float32Array(lineVertCount);   // 0=尾端, 1=头部
    const linePhase = new Float32Array(lineVertCount);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(lineDummyPos, 3));
    lineGeo.setAttribute('aVelocity', new THREE.BufferAttribute(lineVel, 3));
    lineGeo.setAttribute('aColor', new THREE.BufferAttribute(lineCol, 3));
    lineGeo.setAttribute('aTimeOff', new THREE.BufferAttribute(lineTimeOff, 1));
    lineGeo.setAttribute('aAlong', new THREE.BufferAttribute(lineAlong, 1));
    lineGeo.setAttribute('aPhase', new THREE.BufferAttribute(linePhase, 1));

    const originVec = new THREE.Vector3();
    const birthUni = { value: 0 };
    const durationUni = { value: 2.8 };

    const lineMat = bindSharedUniforms(new THREE.ShaderMaterial({
      uniforms: {
        uTime: sharedUniforms.uTime,
        uOrigin: { value: originVec },
        uBirth: birthUni,
        uDuration: durationUni
      },
      vertexShader: `
        attribute vec3 aVelocity;
        attribute vec3 aColor;
        attribute float aTimeOff;
        attribute float aAlong;
        attribute float aPhase;

        uniform float uTime;
        uniform vec3 uOrigin;
        uniform float uBirth;
        uniform float uDuration;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float age = uTime - uBirth;
          float life = age / uDuration;
          if (age < 0.0 || life > 1.0) {
            vAlpha = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          // 随生命末期自动收短拖尾，防止落成垂直长雨线
          float tailShrink = mix(1.0, 0.36, smoothstep(0.35, 0.95, life));
          float t = max(0.0, age - aTimeOff * tailShrink);
          float k = 1.32;
          float disp = (1.0 - exp(-k * t)) / k;
          vec3 pos = uOrigin + aVelocity * disp;
          pos.y -= 0.5 * 1.85 * t * t; // 柔和重力微弯下坠

          float shimmer = mix(1.0, 0.56 + 0.44 * sin(age * 15.0 + aPhase), smoothstep(0.45, 0.96, life));
          float lifeEnv = smoothstep(0.0, 0.04, age) * pow(1.0 - life, 1.38);

          // 尾部渐隐、头部高亮炽热，丝滑连续
          vColor = aColor * mix(0.48, 1.55, aAlong);
          vAlpha = lifeEnv * pow(aAlong, 0.72) * shimmer * 0.96;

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

    // 射线末端闪烁发光火星头 (Points)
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
        uBirth: birthUni,
        uDuration: durationUni
      },
      vertexShader: `
        attribute vec3 aVelocity;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uOrigin;
        uniform float uBirth;
        uniform float uDuration;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float age = uTime - uBirth;
          float life = age / uDuration;
          if (age < 0.0 || life > 1.0) {
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float k = 1.32;
          float disp = (1.0 - exp(-k * age)) / k;
          vec3 pos = uOrigin + aVelocity * disp;
          pos.y -= 0.5 * 1.85 * age * age;

          float shimmer = mix(1.0, 0.35 + 0.65 * sin(age * 24.0 + aPhase), smoothstep(0.35, 0.95, life));
          float lifeEnv = smoothstep(0.0, 0.04, age) * pow(1.0 - life, 1.48);

          vColor = aColor * 1.45;
          vAlpha = lifeEnv * shimmer;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * mix(1.0, 0.45, life) * uPixelRatio * (76.0 / max(1.0, -mv.z));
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
      uBirth: birthUni,
      uDuration: durationUni
    });

    const tips = new THREE.Points(tipGeo, tipMat);
    tips.frustumCulled = false;
    tips.renderOrder = 4;
    scene.add(tips);

    // 爆破中心瞬时柔和闪光光晕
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
        uFlashColor: flashColUni
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uOrigin;
        uniform float uBirth;
        varying float vAlpha;
        void main() {
          float age = uTime - uBirth;
          if (age < 0.0 || age > 0.7) {
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          vAlpha = smoothstep(0.0, 0.03, age) * exp(-age * 9.5);
          vec4 mv = modelViewMatrix * vec4(uOrigin, 1.0);
          gl_PointSize = (10.0 + age * 14.0) * uPixelRatio * (120.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform vec3 uFlashColor;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(uFlashColor * 1.25, t.a * vAlpha * 0.48);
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
      uFlashColor: flashColUni
    });

    const flash = new THREE.Points(flashGeo, flashMat);
    flash.frustumCulled = false;
    flash.renderOrder = 4;
    scene.add(flash);

    return {
      lines,
      tips,
      flash,
      lineGeo,
      tipGeo,
      lineMat,
      birthUni,
      durationUni,
      flashColUni,
      active: false
    };
  }

  for (let i = 0; i < CFG.fwPoolSize; i++) {
    const inst = createInstance();
    inst.lines.visible = false;
    inst.tips.visible = false;
    inst.flash.visible = false;
    pool.push(inst);
  }

  function populateShell(inst, rayOffset, segOffset, rayCount, segCount, minSpd, maxSpd, pal, isInner) {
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
    const trailSpan = isInner ? 0.40 : 0.56;

    for (let r = 0; r < rayCount; r++) {
      const fy = 1 - (r / Math.max(1, rayCount - 1)) * 2;
      const radY = Math.sqrt(Math.max(0, 1 - fy * fy));
      const theta = goldenAngle * r + rnd(-0.15, 0.15);
      const dx = Math.cos(theta) * radY + rnd(-0.08, 0.08);
      const dy = fy + rnd(-0.08, 0.08);
      const dz = Math.sin(theta) * radY + rnd(-0.08, 0.08);
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const speed = rnd(minSpd, maxSpd);
      const vx = dx * invLen * speed;
      const vy = dy * invLen * speed;
      const vz = dz * invLen * speed;

      const c = isInner
        ? new THREE.Color('#fff2cc').lerp(pal[0], 0.42)
        : pal[0].clone().lerp(pal[1], rnd(0, 1));
      const phase = rnd(0, Math.PI * 2);

      // 火星头
      const ti = rayOffset + r;
      tVel[ti * 3] = vx; tVel[ti * 3 + 1] = vy; tVel[ti * 3 + 2] = vz;
      tCol[ti * 3] = c.r; tCol[ti * 3 + 1] = c.g; tCol[ti * 3 + 2] = c.b;
      tSize[ti] = isInner ? rnd(0.55, 0.95) : rnd(0.75, 1.30);
      tPhase[ti] = phase;

      // 连续曲线段
      for (let s = 0; s < segCount; s++) {
        const a0 = s / segCount;       // 0(尾) -> 1(头)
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

  function launch(currentTime, x, y, z, paletteIdx, scale = 1.0) {
    const inst = pool.find((p) => !p.active) || pool[0];
    inst.active = true;
    inst.lines.visible = true;
    inst.tips.visible = true;
    inst.flash.visible = true;

    inst.birthUni.value = currentTime;
    inst.durationUni.value = rnd(2.6, 3.3);
    inst.lineMat.uniforms.uOrigin.value.set(x, y, z);

    const pal = palettes[paletteIdx % palettes.length];
    inst.flashColUni.value.copy(pal[0]).lerp(new THREE.Color('#ffffff'), 0.55);

    populateShell(inst, 0, 0, CFG.fwOuterRays, CFG.fwOuterSegs, 7.2 * scale, 10.8 * scale, pal, false);
    populateShell(
      inst,
      CFG.fwOuterRays,
      CFG.fwOuterRays * CFG.fwOuterSegs,
      CFG.fwInnerRays,
      CFG.fwInnerSegs,
      3.8 * scale,
      5.6 * scale,
      pal,
      true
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
        if (age > inst.durationUni.value + 0.15) {
          inst.active = false;
          inst.lines.visible = false;
          inst.tips.visible = false;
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
      inst.flash.visible = false;
    }
  }

  return { launch, update, resetAll, paletteCount: palettes.length };
}
