import { SPEECH_LANG } from "@/shared/config";
import { currentSpeechSeq, emitCaption, emitSpeech } from "./speechState";

let raf = 0;
let pulse = 0;

const isActual = (seq: number) => seq === currentSpeechSeq();

const animate = (seq: number) => {
  const start = performance.now();
  const tick = (now: number) => {
    if (!isActual(seq) || !window.speechSynthesis?.speaking) return;
    pulse *= 0.9;
    const t = (now - start) / 1000;
    const rhythm = 0.2 + 0.2 * Math.abs(Math.sin(t * 8.5)) * (0.6 + 0.4 * Math.sin(t * 2.3));
    emitSpeech(true, Math.min(1, Math.max(pulse, rhythm)));
    raf = requestAnimationFrame(tick);
  };
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
};

export const stopSystemAnimation = () => cancelAnimationFrame(raf);

const finish = (seq: number) => {
  if (!isActual(seq)) return;
  cancelAnimationFrame(raf);
  emitCaption("");
  emitSpeech(false, 0);
};

export const speakSystemChunks = (chunks: string[], voice: SpeechSynthesisVoice, rate: number, seq: number) => {
  chunks.forEach((chunk, i) => {
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = SPEECH_LANG;
    utterance.rate = rate;
    utterance.voice = voice;
    utterance.onstart = () => {
      if (!isActual(seq)) return;
      emitCaption(chunk);
      if (i === 0) animate(seq);
    };
    utterance.onboundary = () => {
      pulse = 0.55 + Math.random() * 0.35;
    };
    if (i === chunks.length - 1) {
      utterance.onend = () => finish(seq);
      utterance.onerror = () => finish(seq);
    }
    window.speechSynthesis.speak(utterance);
  });
};
