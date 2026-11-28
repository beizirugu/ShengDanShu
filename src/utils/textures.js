import * as THREE from 'three';

/**
 * 程序化径向高斯光晕纹理（高亮粒子、灯珠、火星）
 */
export function createGlowTexture(size = 64, coreStop = 0.16) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const h = size * 0.5;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(coreStop, 'rgba(255,255,255,0.88)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.74, 'rgba(255,255,255,0.05)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 柔和体积雾团纹理（阶段 2 银河漩涡、树芯柔光、极夜森林雾）
 */
export function createMistTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const h = size * 0.5;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, 'rgba(255,255,255,0.52)');
  g.addColorStop(0.32, 'rgba(240,248,255,0.28)');
  g.addColorStop(0.66, 'rgba(215,235,255,0.08)');
  g.addColorStop(1.0, 'rgba(200,225,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 微小清透纯白雪点纹理（替代肥大模糊圆斑，形成细腻唯美漫天微雪）
 */
export function createPinpointSnowTexture(size = 32) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const h = size * 0.5;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.35, 'rgba(250,253,255,0.88)');
  g.addColorStop(0.68, 'rgba(235,246,255,0.28)');
  g.addColorStop(1.0, 'rgba(220,238,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 柔和圆形散景雪花纹理（少量近景飘散光尘）
 */
export function createBokehSnowTexture(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const h = size * 0.5;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.42, 'rgba(245,250,255,0.72)');
  g.addColorStop(0.72, 'rgba(225,240,255,0.26)');
  g.addColorStop(0.90, 'rgba(215,235,255,0.05)');
  g.addColorStop(1.0, 'rgba(215,235,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createTextureBank() {
  return {
    glow: createGlowTexture(64, 0.16),
    glowSharp: createGlowTexture(64, 0.25),
    mist: createMistTexture(128),
    pinpointSnow: createPinpointSnowTexture(32),
    bokeh: createBokehSnowTexture(64)
  };
}
