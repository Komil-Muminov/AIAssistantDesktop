import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AgentTexts, PrefKeys } from "@/shared/config";
import { usePref } from "@/shared/hooks";
import { startWakeListener, type IWakeListener } from "@/shared/lib/voice";

const showWindow = async () => {
  if (!("__TAURI_INTERNALS__" in window)) return false;
  const w = getCurrentWindow();
  const wasHidden = !(await w.isVisible()) || (await w.isMinimized());
  await w.unminimize();
  await w.show();
  await w.setFocus();
  return wasHidden;
};

export const useWakeWord = (onWake: (wasHidden: boolean) => void, paused: boolean) => {
  const [enabled, setEnabled] = usePref(PrefKeys.wakeWord, true);
  const [status, setStatus] = useState("");
  const listener = useRef<IWakeListener | null>(null);
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setStatus(AgentTexts.wakeLoading);
    startWakeListener(() => {
      showWindow()
        .catch(() => false)
        .then((wasHidden) => onWakeRef.current(wasHidden));
    })
      .then((l) => {
        if (cancelled) return l.stop();
        listener.current = l;
        setStatus(AgentTexts.wakeReady);
      })
      .catch((e) => setStatus(`⚠ ${String(e).replace(/^Error:\s*/, "")}`));
    return () => {
      cancelled = true;
      listener.current?.stop();
      listener.current = null;
      setStatus("");
    };
  }, [enabled]);

  useEffect(() => {
    listener.current?.setPaused(paused);
  }, [paused, status]);

  return { enabled, setEnabled, status };
};
