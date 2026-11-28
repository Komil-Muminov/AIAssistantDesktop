import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { PTT_EVENT } from "@/shared/config";

export const usePushToTalk = (start: () => void, finish: () => void) => {
  const handlers = useRef({ start, finish });
  handlers.current = { start, finish };

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    const off = listen<boolean>(PTT_EVENT, ({ payload }) =>
      payload ? handlers.current.start() : handlers.current.finish(),
    );
    return () => {
      off.then((fn) => fn?.());
    };
  }, []);
};
