import { useEffect, useRef } from "react";
import { Tooltip } from "../Tooltip";

export type TRobotState = "idle" | "listening" | "thinking" | "speaking";

interface IProps {
  state?: TRobotState;
  micLevel?: number;
  size?: number;
  fullscreen?: boolean;
  className?: string;
  onClick?: () => void;
}

interface IPoint {
  x: number;
  y: number;
  z: number;
  fx: number;
  fy: number;
  fz: number;
  phase: number;
  r: number;
  band: number;
}

const buildSpherePoints = (count: number): IPoint[] => {
  const pts: IPoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * i;
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233) * 24634.6345;
    const s3 = Math.sin(i * 39.425) * 19283.1723;
    const rx = (s1 - Math.floor(s1)) * 2 - 1;
    const ry = (s2 - Math.floor(s2)) * 2 - 1;
    const rz = (s3 - Math.floor(s3)) * 2 - 1;
    pts.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
      fx: rx * 0.96,
      fy: ry * 0.92,
      fz: rz,
      phase: i * 0.37,
      r: 0.85 + (i % 5) * 0.26,
      band: i % 3,
    });
  }
  return pts;
};

const POINTS = buildSpherePoints(480);

export const RobotCompanion = ({
  state = "idle",
  micLevel = 0,
  size = 112,
  fullscreen = false,
  className = "",
  onClick,
}: IProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const micRef = useRef(micLevel);
  const shockRef = useRef(0);
  const mouseRef = useRef({ x: -9999, y: -9999, active: false });
  stateRef.current = state;
  micRef.current = micLevel;

  useEffect(() => {
    if (state === "listening" || state === "thinking") {
      shockRef.current = 0.01;
    }
  }, [state]);

  useEffect(() => {
    if (!fullscreen) return;
    const onMove = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY, active: true };
    };
    const onLeave = () => {
      mouseRef.current.active = false;
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseleave", onLeave);
    };
  }, [fullscreen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let lastTime = performance.now();
    let angleY = 0;
    let angleX = 0.22;
    let smoothMic = 0;
    let disperse = 0;
    let vortex = 0;
    let t = 0;
    const smoothMouse = { x: -9999, y: -9999, strength: 0 };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = fullscreen ? window.innerWidth : size;
      const h = fullscreen ? window.innerHeight : size;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      if (fullscreen) {
        // Soft motion trail fade instead of hard clear
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "rgba(13, 15, 20, 0.32)";
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.clearRect(0, 0, w, h);
      }

      const st = stateRef.current;
      const isExpanded = fullscreen && (st === "listening" || st === "thinking" || st === "speaking");
      disperse += ((isExpanded ? 1 : 0) - disperse) * Math.min(1, dt * 4.2);
      vortex += ((st === "thinking" ? 1 : 0) - vortex) * Math.min(1, dt * 3.5);

      const targetMic =
        st === "listening" || st === "speaking" ? micRef.current : st === "thinking" ? 0.3 : 0;
      smoothMic += (targetMic - smoothMic) * Math.min(1, dt * 11);

      const rotSpeed = st === "thinking" ? 1.05 : st === "listening" || st === "speaking" ? 0.45 : 0.26;
      angleY += rotSpeed * dt;
      angleX = 0.24 + Math.sin(t * 0.4) * 0.06;
      t += (st === "thinking" ? 2.4 : 1.1) * dt;

      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * (fullscreen ? 0.22 : 0.29);

      ctx.globalCompositeOperation = "lighter";

      // Ambient glow
      const haloR = baseR * (1.7 + disperse * 1.4 + smoothMic * 0.9);
      const halo = ctx.createRadialGradient(cx, cy, baseR * 0.08, cx, cy, haloR);
      halo.addColorStop(
        0,
        st === "listening" || st === "speaking"
          ? `rgba(255, 205, 80, ${0.24 + smoothMic * 0.26})`
          : "rgba(255, 140, 20, 0.22)",
      );
      halo.addColorStop(0.45, "rgba(255, 105, 0, 0.07)");
      halo.addColorStop(1, "rgba(255, 90, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Click / state-change shockwave
      if (shockRef.current > 0) {
        shockRef.current += dt * 1.45;
        if (shockRef.current >= 1) {
          shockRef.current = 0;
        } else {
          const sw = shockRef.current;
          const swR = baseR * (0.6 + sw * 3.4);
          ctx.strokeStyle = `rgba(255, 205, 95, ${(1 - sw) * 0.55})`;
          ctx.lineWidth = 2.2 * (1 - sw);
          ctx.beginPath();
          ctx.arc(cx, cy, swR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Orbital HUD rings
      const ringFade = Math.max(0.15, 1 - disperse * 0.65);
      const ringExpand = 1 + disperse * 0.55 + smoothMic * 0.14;
      const ringSpecs = [
        { r: baseR * 1.24 * ringExpand, dash: [18, 12, 4, 12], speed: 0.18, alpha: 0.34 * ringFade, width: 1.2 },
        { r: baseR * 1.38 * ringExpand, dash: [40, 18, 12, 18], speed: -0.11, alpha: 0.24 * ringFade, width: 1.5 },
        { r: baseR * 1.52 * ringExpand, dash: [2, 8], speed: 0.07, alpha: 0.18 * ringFade, width: 1.0 },
      ];
      for (const ring of ringSpecs) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * ring.speed);
        ctx.setLineDash(ring.dash);
        ctx.strokeStyle = `rgba(255, 165, 45, ${ring.alpha + smoothMic * 0.25})`;
        ctx.lineWidth = ring.width;
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Degree tick marks
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * 0.08);
      const tickR = baseR * 1.44 * ringExpand;
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const len = i % 6 === 0 ? 7 : 3;
        ctx.strokeStyle =
          i % 6 === 0 ? `rgba(255, 190, 80, ${0.4 * ringFade})` : `rgba(255, 140, 20, ${0.16 * ringFade})`;
        ctx.lineWidth = i % 6 === 0 ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * tickR, Math.sin(a) * tickR);
        ctx.lineTo(Math.cos(a) * (tickR + len), Math.sin(a) * (tickR + len));
        ctx.stroke();
      }
      ctx.restore();

      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);
      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);
      const mouse = mouseRef.current;
      if (mouse.active) {
        if (smoothMouse.strength < 0.01) {
          smoothMouse.x = mouse.x;
          smoothMouse.y = mouse.y;
        } else {
          const mLerp = Math.min(1, dt * 8);
          smoothMouse.x += (mouse.x - smoothMouse.x) * mLerp;
          smoothMouse.y += (mouse.y - smoothMouse.y) * mLerp;
        }
      }
      smoothMouse.strength += ((mouse.active ? 1 : 0) - smoothMouse.strength) * Math.min(1, dt * 5);

      const projected: Array<{ sx: number; sy: number; z: number; alpha: number; pr: number }> = [];

      for (const p of POINTS) {
        // Multi-band harmonic reaction
        const bandGain = p.band === 0 ? 0.22 : p.band === 1 ? 0.14 : 0.08;
        const wave = Math.sin(t * 2.2 + p.phase) * (0.03 + smoothMic * bandGain);
        const rad = baseR * (1 + wave + smoothMic * bandGain);

        const x1 = p.x * cosY - p.z * sinY;
        const z1 = p.z * cosY + p.x * sinY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = z1 * cosX + p.y * sinX;

        const perspective = 3.2 / (3.2 - z2 * 0.85);
        const sphereX = cx + x1 * rad * perspective;
        const sphereY = cy + y2 * rad * perspective;

        // Full-screen field + smooth radial voice ripple + spiral vortex when thinking
        const driftX = Math.sin(t * 0.6 + p.phase) * 12;
        const driftY = Math.cos(t * 0.55 + p.phase * 1.3) * 12;
        const distFromCenter = Math.hypot(p.fx, p.fy);
        const ripple = Math.sin(t * 5 - distFromCenter * 5) * smoothMic * 0.06;
        const pulseOut = 1 + smoothMic * bandGain + ripple;

        let fx = p.fx * (w * 0.47) * pulseOut + driftX;
        let fy = p.fy * (h * 0.45) * pulseOut + driftY;

        if (vortex > 0.02) {
          const swirlAngle = vortex * (1.2 - distFromCenter * 0.6) * Math.sin(t * 0.8 + p.phase * 0.2);
          const cs = Math.cos(swirlAngle);
          const sn = Math.sin(swirlAngle);
          const rx = fx * cs - fy * sn;
          const ry = fx * sn + fy * cs;
          fx = rx;
          fy = ry;
        }

        let sx = sphereX + (cx + fx - sphereX) * disperse;
        let sy = sphereY + (cy + fy - sphereY) * disperse;

        // Gentle cursor repulsion with smooth quadratic falloff
        if (fullscreen && smoothMouse.strength > 0.01) {
          const mdx = sx - smoothMouse.x;
          const mdy = sy - smoothMouse.y;
          const mdist = Math.hypot(mdx, mdy);
          const repelR = 115;
          if (mdist > 1 && mdist < repelR) {
            const k = (repelR - mdist) / repelR;
            const push = k * k * 14 * smoothMouse.strength;
            sx += (mdx / mdist) * push;
            sy += (mdy / mdist) * push;
          }
        }

        const zBlend = z2 + (p.fz - z2) * disperse;
        const depth = (zBlend + 1) * 0.5;
        const alpha = Math.min(1, 0.18 + depth * 0.78 + smoothMic * 0.38);
        const pr = p.r * (1 + disperse * 0.4 + smoothMic * (0.4 + bandGain * 2)) * (fullscreen ? 1.55 : 0.95);
        projected.push({ sx, sy, z: zBlend, alpha, pr });
      }

      // Neural filaments
      const maxD = baseR * (0.28 + disperse * 0.24 + smoothMic * 0.18);
      const maxD2 = maxD * maxD;
      ctx.lineWidth = 0.75;
      for (let i = 0; i < projected.length; i += 2) {
        const a = projected[i];
        if (a.z < -0.2 && disperse < 0.5) continue;
        for (let j = i + 1; j < Math.min(i + 16, projected.length); j++) {
          const b = projected[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const dist2 = dx * dx + dy * dy;
          if (dist2 < maxD2) {
            const lineAlpha = (1 - Math.sqrt(dist2) / maxD) * (0.2 + smoothMic * 0.45);
            ctx.strokeStyle = `rgba(255, 170, 50, ${lineAlpha})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }

      // Glowing particles with depth-of-field halo on closest points
      for (const pt of projected) {
        ctx.fillStyle =
          pt.z > 0.25 || smoothMic > 0.22
            ? `rgba(255, 228, 148, ${pt.alpha})`
            : `rgba(255, 130, 20, ${pt.alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, pt.pr, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, fullscreen]);

  const stateHint =
    state === "thinking"
      ? onClick
        ? "Думаю… нажми, чтобы остановить"
        : "Обрабатываю запрос…"
      : state === "listening"
        ? onClick
          ? "Слушаю… нажми, чтобы отправить"
          : "Слушаю…"
        : state === "speaking"
          ? "Озвучиваю ответ…"
          : onClick
            ? "Нажми, чтобы сказать голосом"
            : "Ядро Феномен";

  if (fullscreen) {
    return (
      <canvas
        ref={canvasRef}
        onClick={() => {
          shockRef.current = 0.01;
          onClick?.();
        }}
        className={`fixed inset-0 h-screen w-screen cursor-pointer ${className}`}
      />
    );
  }

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <Tooltip title={stateHint}>
        <button
          type="button"
          onClick={onClick}
          className="block h-full w-full cursor-pointer rounded-full border-0 bg-transparent p-0 outline-none focus:outline-none focus-visible:outline-none transition-transform hover:scale-[1.02] active:scale-95"
        >
          <canvas ref={canvasRef} style={{ width: size, height: size }} className="block" />
        </button>
      </Tooltip>
    </div>
  );
};
