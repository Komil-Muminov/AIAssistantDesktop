import type { IFrame, TRobotState } from "../model";

const STATE_LABELS: Record<TRobotState, string> = {
  idle: "STANDBY",
  listening: "LISTENING",
  thinking: "PROCESSING",
  speaking: "RESPONDING",
};

const pad = (n: number) => String(n).padStart(2, "0");

const hexLine = (seed: number) => {
  const v = Math.abs(Math.sin(seed * 91.7) * 1e6);
  return `${Math.floor(v % 0xffff).toString(16).toUpperCase().padStart(4, "0")}:${Math.floor((v / 7) % 0xff)
    .toString(16)
    .toUpperCase()
    .padStart(2, "0")}`;
};

const callout = (f: IFrame, fromX: number, fromY: number, angle: number, alpha: number) => {
  const r = f.R * 1.7;
  const tx = f.cx + Math.cos(angle) * r;
  const ty = f.cy + Math.sin(angle) * r;
  f.ctx.strokeStyle = `rgba(255, 176, 64, ${alpha * 0.5})`;
  f.ctx.lineWidth = 0.8;
  f.ctx.beginPath();
  f.ctx.moveTo(fromX, fromY);
  f.ctx.lineTo(tx + (fromX < f.cx ? -18 : 18), fromY);
  f.ctx.lineTo(tx, ty);
  f.ctx.stroke();
  f.ctx.fillStyle = `rgba(255, 228, 156, ${alpha})`;
  f.ctx.beginPath();
  f.ctx.arc(tx, ty, 2.2, 0, Math.PI * 2);
  f.ctx.fill();
};

const block = (f: IFrame, x: number, y: number, lines: string[], align: CanvasTextAlign, size: number) => {
  f.ctx.textAlign = align;
  lines.forEach((line, i) => {
    f.ctx.fillStyle = i === 0 ? `rgba(255, 228, 156, ${0.9 * f.boot})` : `rgba(255, 176, 64, ${0.65 * f.boot})`;
    f.ctx.fillText(line, x, y + i * size * 1.7);
  });
};

export const drawReadouts = (f: IFrame, state: TRobotState) => {
  if (!f.fullscreen || f.w < f.R * 4.8 || f.boot < 0.3) return;
  const { ctx, cx, cy, R } = f;
  const size = Math.max(10, Math.min(13, R * 0.05));
  const now = new Date();
  const blink = Math.floor(f.t * 2) % 2 === 0 ? "_" : " ";
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.letterSpacing = "2px";
  ctx.textBaseline = "middle";

  const lx = cx - R * 2.05;
  const ly = cy - R * 0.45;
  block(
    f,
    lx,
    ly,
    [
      `${STATE_LABELS[state]}${blink}`,
      `VOICE  ${String(Math.round(f.level * 100)).padStart(3, " ")}%`,
      `CORE   ${(36.6 + f.level * 4 + f.think * 2).toFixed(1)}°`,
      `LINK   ${state === "thinking" ? "SYNC" : "OK"}`,
    ],
    "left",
    size,
  );
  callout(f, lx + R * 0.62, ly - size, Math.PI * 1.12, f.boot);

  const rx = cx + R * 2.05;
  const ry = cy + R * 0.25;
  block(
    f,
    rx,
    ry,
    [
      `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
      `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`,
      "SYSTEM ONLINE",
    ],
    "right",
    size,
  );
  callout(f, rx - R * 0.62, ry - size, Math.PI * 0.08, f.boot);

  ctx.font = `500 ${size * 0.85}px Consolas, "Cascadia Mono", monospace`;
  ctx.letterSpacing = "1px";
  ctx.textAlign = "left";
  const tick = Math.floor(f.t * (4 + f.think * 10));
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(255, 176, 64, ${(0.18 + (i === tick % 6 ? 0.4 : 0)) * f.boot})`;
    ctx.fillText(hexLine(tick + i * 13), lx, cy + R * 0.55 + i * size * 1.4);
  }
  ctx.restore();
  ctx.globalCompositeOperation = "lighter";
};
