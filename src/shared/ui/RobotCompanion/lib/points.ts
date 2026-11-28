import {
  CORE_COUNT,
  ORBITER_COUNT,
  SURFACE_COUNT,
  type ICorePoint,
  type IOrbiter,
  type ISprites,
  type ISurfacePoint,
} from "../model";

const rand = (i: number, seed: number) => {
  const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const NEIGHBOR_LIMIT = 2;
const NEIGHBOR_MAX_D2 = 0.045;

const linkNeighbors = (pts: ISurfacePoint[]) => {
  pts.forEach((p, i) => {
    if (rand(i, 5) < 0.3) return;
    p.neighbors = pts
      .map((q, j) => ({ j, d: (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2 }))
      .filter(({ j, d }) => j > i && d < NEIGHBOR_MAX_D2)
      .sort((a, b) => a.d - b.d)
      .slice(0, NEIGHBOR_LIMIT)
      .map(({ j }) => j);
  });
  return pts;
};

export const buildSurface = (): ISurfacePoint[] => {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const pts = Array.from({ length: SURFACE_COUNT }, (_, i) => {
    const y = 1 - (i / (SURFACE_COUNT - 1)) * 2;
    const ring = Math.sqrt(1 - y * y);
    const theta = golden * i + (rand(i, 1) - 0.5) * 0.35;
    return {
      x: Math.cos(theta) * ring,
      y,
      z: Math.sin(theta) * ring,
      phase: rand(i, 2) * Math.PI * 2,
      size: 0.55 + rand(i, 3) ** 2 * 1.5,
      twinkle: 0.6 + rand(i, 4) * 2.2,
      shell: rand(i, 18) < 0.68 ? 0.93 + rand(i, 19) * 0.12 : 0.55 + rand(i, 19) * 0.75,
      neighbors: [] as number[],
    };
  });
  return linkNeighbors(pts);
};

export const buildCore = (): ICorePoint[] =>
  Array.from({ length: CORE_COUNT }, (_, i) => ({
    radius: 0.12 + rand(i, 6) ** 0.7 * 0.5,
    theta: rand(i, 7) * Math.PI * 2,
    lift: (rand(i, 8) - 0.5) * 0.9,
    speed: 0.15 + rand(i, 9) * 0.45,
    size: 0.5 + rand(i, 10) * 1.1,
    phase: rand(i, 11) * Math.PI * 2,
  }));

export const buildOrbiters = (): IOrbiter[] =>
  Array.from({ length: ORBITER_COUNT }, (_, i) => ({
    radius: 1.04 + rand(i, 12) * 0.12,
    tiltX: (rand(i, 13) - 0.5) * 1.6,
    tiltZ: (rand(i, 14) - 0.5) * 1.2,
    speed: (0.25 + rand(i, 15) * 0.5) * (i % 2 ? 1 : -1),
    phase: rand(i, 16) * Math.PI * 2,
    size: 0.7 + rand(i, 17) * 1.1,
  }));

const makeSprite = (stops: Array<[number, string]>) => {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d");
  const grad = g?.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([offset, color]) => grad?.addColorStop(offset, color));
  if (g && grad) {
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return canvas;
};

export const createSprites = (): ISprites => ({
  hot: makeSprite([
    [0, "rgba(255,255,244,1)"],
    [0.16, "rgba(255,238,178,0.95)"],
    [0.38, "rgba(255,182,72,0.32)"],
    [1, "rgba(255,120,20,0)"],
  ]),
  warm: makeSprite([
    [0, "rgba(255,216,146,1)"],
    [0.2, "rgba(255,152,42,0.72)"],
    [0.5, "rgba(255,100,10,0.16)"],
    [1, "rgba(255,80,0,0)"],
  ]),
});
