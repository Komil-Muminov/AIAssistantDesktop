export type TRobotState = "idle" | "listening" | "thinking" | "speaking";

export interface ISurfacePoint {
  x: number;
  y: number;
  z: number;
  phase: number;
  size: number;
  twinkle: number;
  shell: number;
  neighbors: number[];
}

export interface ICorePoint {
  radius: number;
  theta: number;
  lift: number;
  speed: number;
  size: number;
  phase: number;
}

export interface IOrbiter {
  radius: number;
  tiltX: number;
  tiltZ: number;
  speed: number;
  phase: number;
  size: number;
}

export interface ISprites {
  hot: HTMLCanvasElement;
  warm: HTMLCanvasElement;
}

export interface IRipple {
  age: number;
  strength: number;
}

export interface ITrig {
  cosX: number;
  sinX: number;
  cosY: number;
  sinY: number;
}

export interface IFrame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  cx: number;
  cy: number;
  R: number;
  unit: number;
  t: number;
  dt: number;
  level: number;
  think: number;
  active: number;
  boot: number;
  trig: ITrig;
  history: number[];
  sprites: ISprites;
  fullscreen: boolean;
}

export const SURFACE_COUNT = 640;
export const CORE_COUNT = 150;
export const ORBITER_COUNT = 10;
export const BOOT_MS = 1800;
export const HISTORY_SIZE = 42;
export const PERSPECTIVE = 3.4;
export const RIPPLE_MIN_GAP = 0.28;
export const RIPPLE_PEAK = 0.32;
