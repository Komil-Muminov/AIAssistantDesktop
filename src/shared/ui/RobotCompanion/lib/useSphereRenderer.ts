import { useEffect, type RefObject } from "react";
import { BOOT_MS, HISTORY_SIZE, RIPPLE_MIN_GAP, RIPPLE_PEAK, SURFACE_COUNT, type IFrame, type IRipple, type TRobotState } from "../model";
import { buildCore, buildOrbiters, buildSurface, createSprites } from "./points";
import { drawCore, drawOrbiters, drawSurface } from "./renderParticles";
import { buildField, drawField, drawOuterRings, drawRays, drawVignette, drawWaveform } from "./renderFullscreen";
import { drawHud } from "./renderHud";
import { drawReadouts } from "./renderReadouts";
import { drawBackdrop, drawBody, drawEqualizer, drawHalo, drawRipples } from "./renderScene";

interface IOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  stateRef: RefObject<TRobotState>;
  micRef: RefObject<number>;
  mouseRef: RefObject<{ x: number; y: number; active: boolean }>;
  ripplesRef: RefObject<IRipple[]>;
  size: number;
  fullscreen: boolean;
}

const SURFACE = buildSurface();
const CORE = buildCore();
const ORBITERS = buildOrbiters();

const ease = (from: number, to: number, k: number) => from + (to - from) * Math.min(1, k);

export const useSphereRenderer = ({ canvasRef, stateRef, micRef, mouseRef, ripplesRef, size, fullscreen }: IOptions) => {
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const sprites = createSprites();
    const proj = new Float32Array(SURFACE_COUNT * 4);
    const field = buildField();
    const history: number[] = new Array(HISTORY_SIZE).fill(0);
    const m = { t: 0, spin: 0, level: 0, think: 0, active: 0, tiltX: 0, tiltY: 0, lastRipple: 0, last: performance.now() };
    const started = performance.now();
    let raf = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - m.last) / 1000);
      m.last = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = fullscreen ? window.innerWidth : size;
      const h = fullscreen ? window.innerHeight : size;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        if (!fullscreen) {
          canvas.style.width = `${w}px`;
          canvas.style.height = `${h}px`;
        }
      }

      const st = stateRef.current ?? "idle";
      const voice = st === "listening" || st === "speaking";
      const target = voice ? (micRef.current ?? 0) : st === "thinking" ? 0.1 : 0;
      m.level = ease(m.level, target, dt * (target > m.level ? 16 : 5));
      m.think = ease(m.think, st === "thinking" ? 1 : 0, dt * 3);
      m.active = ease(m.active, voice ? 1 : 0, dt * 4);
      m.t += dt * (1 + m.think * 0.8);
      m.spin += dt * (0.22 + m.think * 0.8 + m.active * 0.15);
      history.unshift(m.level);
      history.length = HISTORY_SIZE;

      const mouse = mouseRef.current;
      m.tiltX = ease(m.tiltX, mouse?.active ? (mouse.y / h - 0.5) * 0.35 : 0, dt * 2.5);
      m.tiltY = ease(m.tiltY, mouse?.active ? (mouse.x / w - 0.5) * 0.5 : 0, dt * 2.5);
      const angleX = 0.24 + Math.sin(m.t * 0.4) * 0.05 + m.tiltX;
      const angleY = m.spin + m.tiltY;

      const ripples = ripplesRef.current ?? [];
      if (voice && m.level > RIPPLE_PEAK && m.t - m.lastRipple > RIPPLE_MIN_GAP) {
        m.lastRipple = m.t;
        ripples.push({ age: 0, strength: Math.min(1, m.level * 1.3) });
      }

      const R = Math.min(w, h) * (fullscreen ? 0.22 + m.active * 0.07 : 0.3);
      const f: IFrame = {
        ctx,
        w,
        h,
        cx: w / 2,
        cy: h / 2,
        R,
        unit: Math.max(0.4, R / 170),
        t: m.t,
        dt,
        level: m.level,
        think: m.think,
        active: m.active,
        boot: 1 - (1 - Math.min(1, (now - started) / BOOT_MS)) ** 3,
        trig: { cosX: Math.cos(angleX), sinX: Math.sin(angleX), cosY: Math.cos(angleY), sinY: Math.sin(angleY) },
        history,
        sprites,
        fullscreen,
      };

      ctx.save();
      ctx.scale(dpr, dpr);
      drawBackdrop(f);
      drawVignette(f);
      drawField(f, field);
      drawRays(f);
      drawOuterRings(f);
      drawHalo(f);
      drawBody(f);
      drawCore(f, CORE);
      drawSurface(f, SURFACE, proj);
      drawOrbiters(f, ORBITERS);
      drawHud(f);
      drawReadouts(f, st);
      drawEqualizer(f);
      drawWaveform(f);
      if (ripplesRef.current) ripplesRef.current = drawRipples(f, ripples, dt);
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [canvasRef, stateRef, micRef, mouseRef, ripplesRef, size, fullscreen]);
};
