import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AgentTexts, PrefKeys } from "@/shared/config";
import { usePref } from "@/shared/hooks";
import { startWakeListener, type IWakeListener } from "@/shared/lib/voice";

const showWindow = async () => {
  if (!("__TAURI_INTERNALS__" in window)) return;
  const w = getCurrentWindow();
  await w.unminimize();
  await w.show();
  await w.setFocus();
};

export const useWakeWord = (onWake: (autoStop: boolean) => void, paused: boolean) => {
  const [enabled, setEnabled] = usePref(PrefKeys.wakeWord, false);
  const [status, setStatus] = useState("");
  const listener = useRef<IWakeListener | null>(null);
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setStatus(AgentTexts.wakeLoading);
    startWakeListener(() => {
      showWindow().finally(() => onWakeRef.current(true));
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
