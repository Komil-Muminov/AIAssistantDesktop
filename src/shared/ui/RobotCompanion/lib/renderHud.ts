import type { IFrame } from "../model";

const TAU = Math.PI * 2;
const base = (a: number) => `rgba(255, 176, 64, ${Math.max(0, a)})`;
const bright = (a: number) => `rgba(255, 204, 112, ${Math.max(0, a)})`;

const arc = (f: IFrame, r: number, start: number, len: number, width: number, color: string) => {
  f.ctx.strokeStyle = color;
  f.ctx.lineWidth = width;
  f.ctx.beginPath();
  f.ctx.arc(f.cx, f.cy, r, start, start + len);
  f.ctx.stroke();
};

const segments = (f: IFrame, r: number, count: number, fill: number, rot: number, width: number, color: string) => {
  const step = TAU / count;
  for (let i = 0; i < count; i++) arc(f, r, rot + i * step, step * fill * f.boot, width, color);
};

const ticks = (f: IFrame, r: number, count: number, rot: number, alpha: number) => {
  const long = new Path2D();
  const short = new Path2D();
  const visible = Math.floor(count * f.boot);
  for (let i = 0; i < visible; i++) {
    const a = rot + (i / count) * TAU;
    const path = i % 10 === 0 ? long : short;
    const len = i % 10 === 0 ? f.R * 0.05 : f.R * 0.022;
    path.moveTo(f.cx + Math.cos(a) * r, f.cy + Math.sin(a) * r);
    path.lineTo(f.cx + Math.cos(a) * (r + len), f.cy + Math.sin(a) * (r + len));
  }
  f.ctx.lineWidth = 1.2;
  f.ctx.strokeStyle = bright(alpha);
  f.ctx.stroke(long);
  f.ctx.lineWidth = 0.8;
  f.ctx.strokeStyle = base(alpha * 0.6);
  f.ctx.stroke(short);
};

const brackets = (f: IFrame, r: number, rot: number) => {
  const radius = r * (1 + Math.sin(f.t * 2) * 0.012 - f.active * 0.05 + f.level * 0.14);
  const span = TAU * 0.16 * f.boot;
  const color = bright(0.32 + f.active * 0.18 + f.level * 0.3);
  for (let k = 0; k < 4; k++) {
    const mid = rot + (k * TAU) / 4;
    arc(f, radius, mid - span / 2, span, 1.3, color);
    for (const end of [mid - span / 2, mid + span / 2]) {
      f.ctx.beginPath();
      f.ctx.moveTo(f.cx + Math.cos(end) * (radius - 4), f.cy + Math.sin(end) * (radius - 4));
      f.ctx.lineTo(f.cx + Math.cos(end) * (radius + 4), f.cy + Math.sin(end) * (radius + 4));
      f.ctx.stroke();
    }
  }
};

const sweep = (f: IFrame, r: number, angle: number) => {
  if (f.think < 0.04) return;
  const grad = f.ctx.createConicGradient(angle, f.cx, f.cy);
  grad.addColorStop(0, base(0.32 * f.think));
  grad.addColorStop(0.14, base(0));
  grad.addColorStop(1, base(0));
  f.ctx.fillStyle = grad;
  f.ctx.beginPath();
  f.ctx.arc(f.cx, f.cy, r, 0, TAU);
  f.ctx.fill();
  f.ctx.strokeStyle = bright(0.7 * f.think);
  f.ctx.lineWidth = 1.4;
  f.ctx.beginPath();
  f.ctx.moveTo(f.cx + Math.cos(angle) * f.R * 0.7, f.cy + Math.sin(angle) * f.R * 0.7);
  f.ctx.lineTo(f.cx + Math.cos(angle) * r, f.cy + Math.sin(angle) * r);
  f.ctx.stroke();
};

export const drawHud = (f: IFrame) => {
  if (!f.fullscreen) return;
  const { R, t, level } = f;
  const spin = 1 + f.think * 3 + f.active * 0.6;
  f.ctx.lineCap = "butt";
  f.ctx.globalCompositeOperation = "source-over";
  sweep(f, R * 1.33, -t * 2.4);
  segments(f, R * 1.21, 36, 0.55, -t * 0.08, 1, base(0.22 + level * 0.2));
  segments(f, R * 1.25, 3, 0.27, t * 0.22 * spin, 1.8, base(0.4 + level * 0.4));
  ticks(f, R * 1.31, 120, -t * 0.045 * spin, 0.45 + level * 0.45 + f.think * 0.2);
  brackets(f, R * 1.47, -t * 0.35 * spin);
  segments(f, R * 1.6, 72, 0.12, t * 0.05, 2, base(0.32 + level * 0.25));
  arc(f, R * 1.68, 0, TAU * f.boot, 0.8, base(0.12 + f.active * 0.1));
  segments(f, R * 1.68, 2, 0.08, t * 0.5 * spin, 1.4, bright(0.4));
  f.ctx.globalCompositeOperation = "lighter";
};
