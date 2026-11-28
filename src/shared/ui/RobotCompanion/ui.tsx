import { useEffect, useRef } from "react";
import { If } from "../If";
import { Tooltip } from "../Tooltip";
import { useSphereRenderer } from "./lib/useSphereRenderer";
import type { IRipple, TRobotState } from "./model";

export type { TRobotState } from "./model";

interface IProps {
  state?: TRobotState;
  micLevel?: number;
  size?: number;
  fullscreen?: boolean;
  className?: string;
  onClick?: () => void;
}

const HINTS: Record<TRobotState, string> = {
  idle: "Нажми, чтобы сказать голосом",
  listening: "Слушаю… нажми, чтобы отправить",
  thinking: "Думаю… нажми, чтобы остановить",
  speaking: "Озвучиваю ответ…",
};

export const RobotCompanion = ({
  state = "idle",
  micLevel = 0,
  size = 112,
  fullscreen = false,
  className = "",
  onClick,
}: IProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<TRobotState>(state);
  const micRef = useRef(micLevel);
  const ripplesRef = useRef<IRipple[]>([]);
  const mouseRef = useRef({ x: 0, y: 0, active: false });
  stateRef.current = state;
  micRef.current = micLevel;

  useEffect(() => {
    if (state !== "idle") ripplesRef.current.push({ age: 0, strength: 0.8 });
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
    document.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [fullscreen]);

  useSphereRenderer({ canvasRef, stateRef, micRef, mouseRef, ripplesRef, size, fullscreen });

  const handleClick = () => {
    ripplesRef.current.push({ age: 0, strength: 1 });
    onClick?.();
  };

  return (
    <>
      <If condition={fullscreen}>
        <canvas
          ref={canvasRef}
          onClick={handleClick}
          className={`fixed inset-0 h-screen w-screen cursor-pointer ${className}`}
        />
      </If>
      <If condition={!fullscreen}>
        <div className={`relative inline-flex items-center justify-center ${className}`}>
          <Tooltip title={HINTS[state]}>
            <button
              type="button"
              onClick={handleClick}
              className="block cursor-pointer rounded-full border-0 bg-transparent p-0 outline-none transition-transform hover:scale-[1.02] active:scale-95"
            >
              <canvas ref={canvasRef} width={size} height={size} className="block" />
            </button>
          </Tooltip>
        </div>
      </If>
    </>
  );
};
