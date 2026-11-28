import { useCallback, useRef, useState } from "react";
import { AgentTexts } from "@/shared/config";
import { playWakeChime, startRecording, stopSpeaking, type IRecorder } from "@/shared/lib/voice";
import type { TMessageKind } from "@/entities/message";

export const useVoice = (
  busy: boolean,
  onAudio: (wavBase64: string) => void,
  notify: (kind: TMessageKind, text: string) => void,
  onSilence?: () => void,
) => {
  const recorder = useRef<IRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const finish = useCallback(() => {
    const rec = recorder.current;
    recorder.current = null;
    setRecording(false);
    setMicLevel(0);
    const wav = rec?.stop();
    if (wav) onAudio(wav);
    else onSilence?.();
  }, [onAudio, onSilence]);

  const start = useCallback(
    async (autoStopOnSilence: boolean) => {
      if (busy || recorder.current) return;
      stopSpeaking();
      try {
        playWakeChime();
        recorder.current = await startRecording(finish, autoStopOnSilence, setMicLevel);
        setRecording(true);
      } catch {
        setMicLevel(0);
        notify("error", `⚠ ${AgentTexts.micDenied}`);
      }
    },
    [busy, finish, notify],
  );

  const toggleMic = useCallback(() => (recording ? finish() : start(true)), [recording, finish, start]);

  const finishIfRecording = useCallback(() => {
    if (recorder.current) finish();
  }, [finish]);

  const cancel = useCallback(() => {
    recorder.current?.cancel();
    recorder.current = null;
    setRecording(false);
    setMicLevel(0);
  }, []);

  return { recording, micLevel, toggleMic, listenOnce: start, finish: finishIfRecording, cancel };
};
