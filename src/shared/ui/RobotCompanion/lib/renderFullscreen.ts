import { HISTORY_SIZE, type IFrame } from "../model";

const TAU = Math.PI * 2;
const FIELD_COUNT = 240;
const RAYS = 56;

export interface IDust {
  angle: number;
  dist: number;
  speed: number;
  size: number;
}

const seed = (i: number, k: number) => {
  const v = Math.sin(i * 45.17 + k * 13.73) * 24634.63;
  return v - Math.floor(v);
};

export const buildField = (): IDust[] =>
  Array.from({ length: FIELD_COUNT }, (_, i) => ({
    angle: seed(i, 1) * TAU,
    dist: seed(i, 2),
    speed: 0.4 + seed(i, 3) * 0.9,
    size: 0.6 + seed(i, 4) * 1.4,
  }));

export const drawField = (f: IFrame, field: IDust[]) => {
  if (!f.fullscreen) return;
  const reach = Math.hypot(f.w, f.h) * 0.55;
  const flow = 0.012 + f.active * 0.05 + f.level * 0.9 + f.think * 0.08;
  for (const d of field) {
    d.dist += f.dt * flow * d.speed;
    if (d.dist > 1) {
      d.dist = 0.05;
      d.angle = (d.angle + 2.39996) % TAU;
    }
    const r = f.R * 0.9 + d.dist * d.dist * reach;
    const x = f.cx + Math.cos(d.angle) * r;
    const y = f.cy + Math.sin(d.angle) * r;
    const alpha = (0.08 + f.active * 0.45 + f.level * 0.4) * Math.min(1, d.dist * 3) * (1 - d.dist * 0.4);
    const size = d.size * (2.5 + d.dist * 6 + f.level * 6) * f.unit;
    f.ctx.globalAlpha = Math.min(1, alpha);
    f.ctx.drawImage(f.sprites.warm, x - size / 2, y - size / 2, size, size);
  }
  f.ctx.globalAlpha = 1;
};

export const drawRays = (f: IFrame) => {
  if (!f.fullscreen || f.active < 0.03) return;
  const reach = Math.hypot(f.w, f.h) * 0.6;
  const path = new Path2D();
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * TAU + f.t * 0.03;
    const n = 0.5 + 0.5 * Math.sin(i * 2.7 + f.t * 3.3);
    const start = f.R * (1.8 + n * f.level * 0.4);
    const end = start + (reach - start) * (0.25 + n * 0.5 + f.level * 0.4);
    path.moveTo(f.cx + Math.cos(a) * start, f.cy + Math.sin(a) * start);
    path.lineTo(f.cx + Math.cos(a) * end, f.cy + Math.sin(a) * end);
  }
  f.ctx.lineWidth = 1;
  f.ctx.strokeStyle = `rgba(255, 170, 60, ${(0.04 + f.level * 0.12) * f.active})`;
  f.ctx.stroke(path);
};

export const drawVignette = (f: IFrame) => {
  if (!f.fullscreen || f.active < 0.03) return;
  const diag = Math.hypot(f.w, f.h) / 2;
  const glow = f.ctx.createRadialGradient(f.cx, f.cy, diag * 0.55, f.cx, f.cy, diag);
  glow.addColorStop(0, "rgba(255, 140, 30, 0)");
  glow.addColorStop(1, `rgba(255, 140, 30, ${(0.05 + f.level * 0.22) * f.active})`);
  f.ctx.fillStyle = glow;
  f.ctx.fillRect(0, 0, f.w, f.h);
};

const WAVES = [
  { k: 0.018, speed: 5.2, amp: 1, alpha: 0.55, width: 1.6 },
  { k: 0.031, speed: -3.7, amp: 0.6, alpha: 0.32, width: 1.1 },
  { k: 0.011, speed: 2.4, amp: 0.8, alpha: 0.22, width: 2.4 },
];

export const drawWaveform = (f: IFrame) => {
  if (!f.fullscreen || f.active < 0.03) return;
  const gap = f.R * 1.78;
  const half = f.w / 2 - gap;
  if (half < 40) return;
  const maxAmp = f.h * 0.14 * f.active;
  const step = 4;
  for (const wave of WAVES) {
    f.ctx.strokeStyle = `rgba(255, 190, 90, ${wave.alpha * (0.35 + f.level * 0.9) * f.active})`;
    f.ctx.lineWidth = wave.width;
    for (const dir of [-1, 1]) {
      f.ctx.beginPath();
      for (let s = 0; s <= half; s += step) {
        const u = s / half;
        const level = f.history[Math.min(HISTORY_SIZE - 1, Math.floor(u * HISTORY_SIZE))] ?? 0;
        const envelope = Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u * 0.35);
        const y =
          f.cy +
          Math.sin(s * wave.k * dir + f.t * wave.speed) * (maxAmp * (0.04 + level * 1.4) * wave.amp * envelope);
        const x = f.cx + dir * (gap + s);
        if (s === 0) f.ctx.moveTo(x, y);
        else f.ctx.lineTo(x, y);
      }
      f.ctx.stroke();
    }
  }
};

export const drawOuterRings = (f: IFrame) => {
  if (!f.fullscreen || f.active < 0.03) return;
  const specs = [
    { r: 2.25, count: 4, fill: 0.18, speed: 0.12, width: 1.2 },
    { r: 2.9, count: 90, fill: 0.2, speed: -0.04, width: 2 },
    { r: 3.6, count: 6, fill: 0.1, speed: 0.07, width: 1 },
  ];
  for (const s of specs) {
    const r = f.R * s.r * (1 + f.level * 0.08) * (0.85 + f.active * 0.15);
    const step = TAU / s.count;
    f.ctx.strokeStyle = `rgba(255, 176, 64, ${(0.1 + f.level * 0.25) * f.active})`;
    f.ctx.lineWidth = s.width;
    for (let i = 0; i < s.count; i++) {
      const start = f.t * s.speed + i * step;
      f.ctx.beginPath();
      f.ctx.arc(f.cx, f.cy, r, start, start + step * s.fill);
      f.ctx.stroke();
    }
  }
};
