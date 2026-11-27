import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";

export const useEscapeToHide = (settingsOpen: boolean, closeSettings: () => void, cancelRecording: () => void) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      cancelRecording();
      if (settingsOpen) return closeSettings();
      if ("__TAURI_INTERNALS__" in window) void getCurrentWindow().hide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settingsOpen, closeSettings, cancelRecording]);
};
