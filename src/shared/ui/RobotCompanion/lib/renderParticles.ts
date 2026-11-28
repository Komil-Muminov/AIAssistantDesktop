import { HISTORY_SIZE, PERSPECTIVE, type ICorePoint, type IFrame, type IOrbiter, type ISurfacePoint, type ITrig } from "../model";

const rotate = (x: number, y: number, z: number, r: ITrig) => {
  const x1 = x * r.cosY - z * r.sinY;
  const z1 = z * r.cosY + x * r.sinY;
  return [x1, y * r.cosX - z1 * r.sinX, z1 * r.cosX + y * r.sinX] as const;
};

const project = (f: IFrame, x: number, y: number, z: number, rad: number) => {
  const persp = PERSPECTIVE / (PERSPECTIVE - z);
  return [f.cx + x * rad * persp, f.cy + y * rad * persp] as const;
};

const sprite = (f: IFrame, img: HTMLCanvasElement, x: number, y: number, size: number, alpha: number) => {
  f.ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  f.ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
};

const titleFade = (f: IFrame, x: number, y: number) => {
  if (!f.fullscreen) return 1;
  const ex = (x - f.cx) / (f.R * 0.62);
  const ey = (y - f.cy) / (f.R * 0.16);
  const d = ex * ex + ey * ey;
  return d >= 1 ? 1 : 0.08 + 0.92 * d * d;
};

const drawFilaments = (f: IFrame, pts: ISurfacePoint[], proj: Float32Array) => {
  const buckets = [new Path2D(), new Path2D(), new Path2D()];
  pts.forEach((p, i) =>
    p.neighbors.forEach((j) => {
      const z = (proj[i * 4 + 2] + proj[j * 4 + 2]) / 2;
      if (titleFade(f, (proj[i * 4] + proj[j * 4]) / 2, (proj[i * 4 + 1] + proj[j * 4 + 1]) / 2) < 0.6) return;
      const path = buckets[z > 0.35 ? 2 : z > -0.2 ? 1 : 0];
      path.moveTo(proj[i * 4], proj[i * 4 + 1]);
      path.lineTo(proj[j * 4], proj[j * 4 + 1]);
    }),
  );
  const base = 0.09 + f.level * 0.3 + f.think * 0.12;
  f.ctx.lineWidth = Math.max(0.5, f.R / 240);
  [0.22, 0.55, 1].forEach((k, b) => {
    f.ctx.strokeStyle = `rgba(255, 178, 72, ${Math.min(0.9, base * k * 1.5)})`;
    f.ctx.stroke(buckets[b]);
  });
};

export const drawSurface = (f: IFrame, pts: ISurfacePoint[], proj: Float32Array) => {
  const scanY = Math.sin(f.t * 1.6) * 0.9;
  pts.forEach((p, i) => {
    const [x, y, z] = rotate(p.x, p.y, p.z, f.trig);
    const angle = Math.acos(Math.max(-1, Math.min(1, z)));
    const wave = f.history[Math.min(HISTORY_SIZE - 1, Math.floor((angle / Math.PI) * HISTORY_SIZE))] ?? 0;
    const n = Math.sin(p.x * 3.1 + f.t * 1.7) * Math.sin(p.y * 2.7 - f.t * 1.3) * Math.sin(p.z * 3.7 + f.t * 0.9);
    const morph = Math.sin(p.x * 1.7 + f.t * 0.45) * Math.sin(p.y * 2.1 - f.t * 0.35) * 0.07 + n * 0.035;
    const rad = f.R * p.shell * (1 + morph + wave * (0.15 + 0.13 * n) + f.think * 0.04 * n);
    const [sx, sy] = project(f, x, y, z, rad);
    proj[i * 4] = sx;
    proj[i * 4 + 1] = sy;
    proj[i * 4 + 2] = z;
    proj[i * 4 + 3] =
      0.25 +
      wave * 0.8 +
      f.think * Math.max(0, 1 - Math.abs(y - scanY) / 0.12) * 0.7;
  });
  drawFilaments(f, pts, proj);
  const order = pts.map((_, i) => i).sort((a, b) => proj[a * 4 + 2] - proj[b * 4 + 2]);
  for (const i of order) {
    const p = pts[i];
    const depth = (proj[i * 4 + 2] + 1) / 2;
    const lit = proj[i * 4 + 3];
    const tw = 0.72 + 0.28 * Math.sin(f.t * p.twinkle * 2 + p.phase);
    const limb = 0.3 + 0.7 * Math.abs(proj[i * 4 + 2]);
    const edge = (Math.abs(p.shell - 1) > 0.15 ? 0.55 : 1) * limb;
    const alpha = ((0.1 + depth * 0.5 + lit * 0.4) * tw + f.level * 0.2) * edge;
    const size = p.size * (2.6 + depth * 5 + lit * 2.5 + f.level * 3) * f.unit;
    const img = depth > 0.75 && (lit > 0.6 || p.size > 1.6) ? f.sprites.hot : f.sprites.warm;
    sprite(f, img, proj[i * 4], proj[i * 4 + 1], size, alpha * titleFade(f, proj[i * 4], proj[i * 4 + 1]));
  }
  f.ctx.globalAlpha = 1;
};

export const drawCore = (f: IFrame, core: ICorePoint[]) => {
  const spin = 1 + f.think * 2.5 + f.level * 1.2;
  const rad = f.R * (1 + f.level * 0.3);
  for (const p of core) {
    const a = p.theta + f.t * p.speed * spin;
    const [x, y, z] = rotate(Math.cos(a) * p.radius, p.lift * p.radius + Math.sin(f.t * 0.7 + p.phase) * 0.04, Math.sin(a) * p.radius, f.trig);
    const [sx, sy] = project(f, x, y, z, rad);
    const tw = 0.6 + 0.4 * Math.sin(f.t * 3 + p.phase);
    const alpha = (0.2 + (z + 1) * 0.18) * (0.5 + f.level * 0.7 + f.think * 0.35) * tw;
    sprite(f, f.sprites.warm, sx, sy, p.size * (4 + f.level * 7) * f.unit, alpha * titleFade(f, sx, sy));
  }
  f.ctx.globalAlpha = 1;
};

const TRAIL = 7;

export const drawOrbiters = (f: IFrame, orbiters: IOrbiter[]) => {
  const speed = 1 + f.think * 1.8 + f.active * 0.5;
  for (const o of orbiters) {
    for (let k = TRAIL - 1; k >= 0; k--) {
      const a = o.phase + f.t * o.speed * speed - k * 0.045 * Math.sign(o.speed);
      const px = Math.cos(a) * o.radius;
      const pz = Math.sin(a) * o.radius;
      const ty = -pz * Math.sin(o.tiltX);
      const tz = pz * Math.cos(o.tiltX);
      const tx = px * Math.cos(o.tiltZ) - ty * Math.sin(o.tiltZ);
      const fy = px * Math.sin(o.tiltZ) + ty * Math.cos(o.tiltZ);
      const [x, y, z] = rotate(tx, fy, tz, f.trig);
      const [sx, sy] = project(f, x / o.radius, y / o.radius, z / o.radius, f.R * o.radius * (1 + f.level * 0.12));
      const fade = 1 - k / TRAIL;
      const alpha = (0.15 + ((z / o.radius + 1) / 2) * 0.55) * fade * fade;
      sprite(f, k === 0 ? f.sprites.hot : f.sprites.warm, sx, sy, o.size * (3 + fade * 4) * f.unit, alpha);
    }
  }
  f.ctx.globalAlpha = 1;
};
