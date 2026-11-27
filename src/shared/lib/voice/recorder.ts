import { SILENCE_RMS, SILENCE_STOP_MS, VOICE_MAX_SECONDS, VOICE_NO_SPEECH_MS, VOICE_SAMPLE_RATE } from "@/shared/config";
import { openMic } from "./mic";
import { encodeWavBase64 } from "./wav";

export interface IRecorder {
  stop: () => string | null;
  cancel: () => void;
}

const rms = (data: Float32Array) => Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / (data.length || 1));

const merge = (chunks: Float32Array[]) => {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  chunks.reduce((offset, c) => (out.set(c, offset), offset + c.length), 0);
  return out;
};

export const startRecording = async (
  onAutoStop: () => void,
  autoStopOnSilence: boolean,
  onLevel?: (level: number) => void,
): Promise<IRecorder> => {
  const chunks: Float32Array[] = [];
  const startedAt = Date.now();
  let lastVoiceAt = startedAt;
  let spoke = false;
  let fired = false;

  const fireOnce = () => {
    if (fired) return;
    fired = true;
    onAutoStop();
  };

  const mic = await openMic((e) => {
    const data = new Float32Array(e.inputBuffer.getChannelData(0));
    chunks.push(data);
    const level = rms(data);
    onLevel?.(Math.min(1, level * 8));
    const now = Date.now();
    if (level > SILENCE_RMS) {
      spoke = true;
      lastVoiceAt = now;
    }
    const noSpeechTooLong = autoStopOnSilence && !spoke && now - startedAt > VOICE_NO_SPEECH_MS;
    const silentTooLong = autoStopOnSilence && spoke && now - lastVoiceAt > SILENCE_STOP_MS;
    if (noSpeechTooLong || silentTooLong || now - startedAt > VOICE_MAX_SECONDS * 1000) fireOnce();
  }, VOICE_SAMPLE_RATE);

  const stop = () => {
    const rate = mic.ctx.sampleRate;
    mic.close();
    if (!spoke) return null;
    return encodeWavBase64(merge(chunks), rate);
  };

  return { stop, cancel: mic.close };
};
