import type { IFrame, IRipple } from "../model";

const fillCircle = (f: IFrame, r: number, fill: CanvasGradient) => {
  f.ctx.fillStyle = fill;
  f.ctx.beginPath();
  f.ctx.arc(f.cx, f.cy, r, 0, Math.PI * 2);
  f.ctx.fill();
};

export const drawBackdrop = (f: IFrame) => {
  f.ctx.globalCompositeOperation = "source-over";
  if (f.fullscreen) {
    f.ctx.fillStyle = "rgba(11, 12, 16, 0.4)";
    f.ctx.fillRect(0, 0, f.w, f.h);
  } else {
    f.ctx.clearRect(0, 0, f.w, f.h);
  }
  f.ctx.globalCompositeOperation = "lighter";
};

export const drawHalo = (f: IFrame) => {
  const { ctx, cx, cy, R } = f;
  const outer = R * (2.1 + f.level * 0.9);
  const halo = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, outer);
  halo.addColorStop(0, `rgba(255, 150, 40, ${0.18 + f.level * 0.22 + f.think * 0.06})`);
  halo.addColorStop(0.35, "rgba(255, 110, 10, 0.07)");
  halo.addColorStop(1, "rgba(255, 90, 0, 0)");
  fillCircle(f, outer, halo);
};

export const drawBody = (f: IFrame) => {
  const { ctx, cx, cy, R, level } = f;
  const pulse = 1 + Math.sin(f.t * 2.2) * 0.08 + level * 0.55 + f.think * 0.18;
  const r = R * 0.62 * pulse;
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  core.addColorStop(0, `rgba(255, 200, 120, ${0.08 + level * 0.14 + f.think * 0.05})`);
  core.addColorStop(0.35, `rgba(255, 170, 70, ${0.08 + level * 0.1})`);
  core.addColorStop(0.6, "rgba(255, 130, 30, 0.04)");
  core.addColorStop(1, "rgba(255, 110, 20, 0)");
  fillCircle(f, r, core);
};

const BARS = 128;

export const drawEqualizer = (f: IFrame) => {
  if (f.active < 0.03) return;
  const { ctx, cx, cy, R } = f;
  const r0 = R * 1.14;
  const loud = new Path2D();
  const soft = new Path2D();
  for (let i = 0; i < BARS; i++) {
    const a = (i / BARS) * Math.PI * 2 + f.t * 0.05;
    const n = 0.5 + 0.5 * Math.sin(a * 5 + f.t * 3.1) * Math.sin(a * 3 - f.t * 2.3);
    const len = R * (0.015 + f.level * (0.08 + 0.3 * n)) * f.active;
    const path = n > 0.55 ? loud : soft;
    path.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    path.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
  }
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1, R / 110);
  ctx.strokeStyle = `rgba(255, 214, 120, ${(0.35 + f.level * 0.5) * f.active})`;
  ctx.stroke(loud);
  ctx.strokeStyle = `rgba(255, 150, 40, ${(0.22 + f.level * 0.35) * f.active})`;
  ctx.stroke(soft);
  ctx.lineCap = "butt";
};

export const drawRipples = (f: IFrame, ripples: IRipple[], dt: number) => {
  const { ctx, cx, cy, R } = f;
  for (const r of ripples) {
    r.age += dt * 0.85;
    const fade = Math.max(0, 1 - r.age);
    ctx.strokeStyle = `rgba(255, 205, 105, ${fade * fade * 0.5 * r.strength})`;
    ctx.lineWidth = 1.8 * fade + 0.3;
    ctx.beginPath();
    ctx.arc(cx, cy, R * (1.04 + r.age * 1.7), 0, Math.PI * 2);
    ctx.stroke();
  }
  return ripples.filter((r) => r.age < 1);
};
