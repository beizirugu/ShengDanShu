import * as THREE from 'three';
import { CFG, rnd, clamp01, bindSharedUniforms } from '../config.js';

/**
 * 全屏 3D 景深飘雪 (Depth-Layered Bokeh Snowfall)
 */
export function createSnowfall(scene, sharedUniforms, textures) {
  const count = CFG.snowCount;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);
  const depths = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const z = rnd(-28, 34);
    const zNorm = clamp01((z + 28) / 62);
    pos[i * 3]     = rnd(-40, 40);
    pos[i * 3 + 1] = rnd(CFG.groundY, 38);
    pos[i * 3 + 2] = z;

    sizes[i] = zNorm > 0.78 ? rnd(0.95, 1.85) : rnd(0.32, 0.92);
    speeds[i] = rnd(1.6, 4.3) * (0.7 + 0.5 * zNorm);
    phases[i] = rnd(0, Math.PI * 2);
    depths[i] = zNorm > 0.82 ? rnd(0.22, 0.42) : rnd(0.48, 0.90);
  }

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

  const snowUniforms = {
    uTime: sharedUniforms.uTime,
    uPixelRatio: sharedUniforms.uPixelRatio,
    uGroundY: sharedUniforms.uGroundY,
    uIntensity: { value: 0 }
  };

  const mat = bindSharedUniforms(new THREE.ShaderMaterial({
    uniforms: {
      ...snowUniforms,
      uTex: { value: textures.bokeh }
    },
    vertexShader: `
      attribute float aSize;
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aDepth;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uGroundY;

      varying float vAlpha;

      void main() {
        vec3 p = position;
        float span = 38.0 - uGroundY;
        float fallen = mod((38.0 - p.y) + uTime * aSpeed, span);
        p.y = 38.0 - fallen;

        p.x += sin(uTime * 0.65 + aPhase) * (1.1 + aSize * 0.4);
        p.z += cos(uTime * 0.42 + aPhase * 0.7) * 0.7;

        float groundFade = smoothstep(uGroundY, uGroundY + 1.8, p.y);
        vAlpha = aDepth * groundFade;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (68.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uIntensity;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * vAlpha * uIntensity * 0.85;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.93, 0.97, 1.0), a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }), snowUniforms);

  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = 7;
  scene.add(pts);

  return { snowUniforms };
}
