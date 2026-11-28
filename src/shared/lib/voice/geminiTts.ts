import { invoke } from "@tauri-apps/api/core";
import { SPEECH_LANG, TauriCommands, TTS_MAX_CHARS } from "@/shared/config";
import { currentSpeechSeq, emitSpeech } from "./speechState";

interface ITtsAudio {
  mime: string;
  bytes: number[];
}

let activeAudio: HTMLAudioElement | null = null;
let raf = 0;

export const stopTtsAudio = () => {
  cancelAnimationFrame(raf);
  activeAudio?.pause();
  activeAudio = null;
};

const isActual = (seq: number) => seq === currentSpeechSeq();

const trackLevel = (audio: HTMLAudioElement, seq: number) => {
  try {
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    ctx.createMediaElementSource(audio).connect(analyser);
    analyser.connect(ctx.destination);
    const bins = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      if (!isActual(seq) || audio.paused || audio.ended) return;
      analyser.getByteFrequencyData(bins);
      const sum = bins.reduce((acc, v) => acc + v, 0);
      emitSpeech(true, Math.min(1, (sum / (bins.length * 255)) * 2.4));
      raf = requestAnimationFrame(tick);
    };
    audio.onplay = () => {
      void ctx.resume();
      raf = requestAnimationFrame(tick);
    };
    return () => void ctx.close().catch(() => {});
  } catch {
    emitSpeech(true, 0.4);
    return () => {};
  }
};

const playBlob = (url: string, rate: number, seq: number) =>
  new Promise<void>((resolve) => {
    const audio = new Audio(url);
    audio.playbackRate = rate;
    activeAudio = audio;
    const release = trackLevel(audio, seq);
    const done = () => {
      cancelAnimationFrame(raf);
      if (activeAudio === audio) activeAudio = null;
      release();
      URL.revokeObjectURL(url);
      emitSpeech(false, 0);
      resolve();
    };
    audio.onended = done;
    audio.onerror = done;
    audio.play().catch(done);
  });

export const playOnlineTts = async (text: string, rate: number, seq: number, voice?: string) => {
  if (!("__TAURI_INTERNALS__" in window)) return false;
  try {
    const res = await invoke<ITtsAudio>(TauriCommands.ttsSpeak, {
      text: text.slice(0, TTS_MAX_CHARS),
      lang: SPEECH_LANG.slice(0, 2),
      voice: voice ?? null,
    });
    if (!isActual(seq)) return true;
    if (!res?.bytes?.length) return false;
    const url = URL.createObjectURL(new Blob([new Uint8Array(res.bytes)], { type: res?.mime || "audio/wav" }));
    await playBlob(url, rate, seq);
    return true;
  } catch {
    emitSpeech(false, 0);
    return false;
  }
};
