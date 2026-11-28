import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import type { TMessageKind } from "@/entities/message";
import { pasteText, transcribeAudio } from "@/shared/api";
import { AgentTexts, DICTATE_EVENT } from "@/shared/config";
import { playWakeChime, startRecording, type IRecorder } from "@/shared/lib/voice";

export const useDictation = (notify: (kind: TMessageKind, text: string) => void) => {
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    let recorder: IRecorder | null = null;
    let starting = false;
    let held = false;

    const finish = async () => {
      const current = recorder;
      recorder = null;
      const wav = current?.stop();
      if (!wav) return;
      try {
        const text = await transcribeAudio(wav);
        if (text) await pasteText(text);
      } catch (e) {
        notifyRef.current("error", `⚠ Диктовка: ${String(e).replace(/^Error:\s*/, "")}`);
      }
    };

    const begin = () => {
      if (recorder || starting) return;
      starting = true;
      playWakeChime();
      startRecording(() => void finish(), false)
        .then((r) => {
          recorder = r;
          if (!held) void finish();
        })
        .catch(() => notifyRef.current("error", `⚠ ${AgentTexts.micDenied}`))
        .finally(() => {
          starting = false;
        });
    };

    const off = listen<boolean>(DICTATE_EVENT, ({ payload }) => {
      held = payload;
      if (payload) begin();
      else void finish();
    });
    return () => {
      off.then((fn) => fn?.());
      recorder?.cancel();
    };
  }, []);
};
