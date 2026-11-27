import { loadWakeModel } from "@/shared/api";
import { WAKE_GRAMMAR, WAKE_WORD } from "@/shared/config";
import { openMic } from "./mic";

export interface IWakeListener {
  setPaused: (paused: boolean) => void;
  stop: () => void;
}

const COOLDOWN_MS = 2000;

export const startWakeListener = async (onWake: () => void): Promise<IWakeListener> => {
  const [{ createModel }, bytes] = await Promise.all([import("vosk-browser"), loadWakeModel()]);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/gzip" }));
  const model = await createModel(url);
  let paused = false;
  let lastWake = 0;
  let sink: { acceptWaveform: (buffer: AudioBuffer) => void } | null = null;

  const mic = await openMic((e) => {
    if (!paused) sink?.acceptWaveform(e.inputBuffer);
  });
  const recognizer = new model.KaldiRecognizer(mic.ctx.sampleRate, WAKE_GRAMMAR);
  sink = recognizer;

  recognizer.on("result", (message) => {
    const text: string = (message as { result?: { text?: string } })?.result?.text ?? "";
    const now = Date.now();
    if (paused || !text.includes(WAKE_WORD) || now - lastWake < COOLDOWN_MS) return;
    lastWake = now;
    onWake();
  });

  const stop = () => {
    mic.close();
    recognizer.remove();
    model.terminate();
    URL.revokeObjectURL(url);
  };

  return { setPaused: (value) => (paused = value), stop };
};
