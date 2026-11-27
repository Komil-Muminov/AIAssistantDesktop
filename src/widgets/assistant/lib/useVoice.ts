import { useCallback, useRef, useState } from "react";
import { AgentTexts } from "@/shared/config";
import { startRecording, stopSpeaking, type IRecorder } from "@/shared/lib/voice";
import type { TMessageKind } from "@/entities/message";

export const useVoice = (
  busy: boolean,
  onAudio: (wavBase64: string) => void,
  notify: (kind: TMessageKind, text: string) => void,
) => {
  const recorder = useRef<IRecorder | null>(null);
  const [recording, setRecording] = useState(false);

  const finish = useCallback(() => {
    const rec = recorder.current;
    recorder.current = null;
    setRecording(false);
    if (rec) onAudio(rec.stop());
  }, [onAudio]);

  const start = useCallback(
    async (autoStopOnSilence: boolean) => {
      if (busy || recorder.current) return;
      stopSpeaking();
      try {
        recorder.current = await startRecording(finish, autoStopOnSilence);
        setRecording(true);
      } catch {
        notify("error", `⚠ ${AgentTexts.micDenied}`);
      }
    },
    [busy, finish, notify],
  );

  const toggleMic = useCallback(() => (recording ? finish() : start(true)), [recording, finish, start]);

  const cancel = useCallback(() => {
    recorder.current?.cancel();
    recorder.current = null;
    setRecording(false);
  }, []);

  return { recording, toggleMic, listenOnce: start, cancel };
};
