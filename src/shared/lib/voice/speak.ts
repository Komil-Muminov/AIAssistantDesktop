import { invoke } from "@tauri-apps/api/core";
import { PrefKeys, SPEECH_LANG, TauriCommands } from "@/shared/config";

const cleanForSpeech = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const isNatural = (v: SpeechSynthesisVoice) => /natural|online/i.test(v.name);
const isMaleRu = (v: SpeechSynthesisVoice) => /dmitry|maxim|pavel|yuri|aleksandr/i.test(v.name);

export const listVoices = (): SpeechSynthesisVoice[] => {
  const all = window.speechSynthesis?.getVoices?.() ?? [];
  const prefix = SPEECH_LANG.slice(0, 2).toLowerCase();
  const ru = all.filter((v) => v?.lang?.toLowerCase().startsWith(prefix));
  const jarvis = localStorage.getItem(PrefKeys.jarvisStyle) !== "false";
  return [...ru].sort((a, b) => {
    const nat = Number(isNatural(b)) - Number(isNatural(a));
    if (nat !== 0) return nat;
    return jarvis ? Number(isMaleRu(b)) - Number(isMaleRu(a)) : 0;
  });
};

const pickVoice = () => {
  const saved = localStorage.getItem(PrefKeys.ttsVoice) ?? "";
  const voices = listVoices();
  if (saved) {
    const matched = voices.find((v) => v.voiceURI === saved || v.name === saved);
    if (matched) return matched;
  }
  return voices[0];
};

const readRate = () => {
  const raw = Number(localStorage.getItem(PrefKeys.ttsRate) ?? "1");
  return Number.isFinite(raw) && raw >= 0.5 && raw <= 2 ? raw : 1;
};

const splitSentences = (text: string, maxLen = 170): string[] => {
  const parts = text.match(/[^.!?]+[.!?]*/g) ?? [text];
  const chunks: string[] = [];
  let buf = "";
  for (const part of parts) {
    const next = `${buf} ${part}`.trim();
    if (next.length > maxLen && buf) {
      chunks.push(buf);
      buf = part.trim();
    } else {
      buf = next;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
};

let activeAudio: HTMLAudioElement | null = null;
let speakSeq = 0;
let levelListener: ((speaking: boolean, level: number) => void) | null = null;
let ttsRaf = 0;

export const subscribeSpeechLevel = (cb: (speaking: boolean, level: number) => void) => {
  levelListener = cb;
  return () => {
    if (levelListener === cb) levelListener = null;
  };
};

const emitSpeech = (speaking: boolean, level: number) => {
  levelListener?.(speaking, level);
};

export const stopSpeaking = () => {
  speakSeq++;
  cancelAnimationFrame(ttsRaf);
  window.speechSynthesis?.cancel();
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  emitSpeech(false, 0);
};

const playOnlineTts = async (text: string, rate: number, seq: number) => {
  if (!("__TAURI_INTERNALS__" in window)) return;
  try {
    const res = await invoke<ITtsAudio>(TauriCommands.ttsSpeak, {
      text: text.slice(0, 1200),
      lang: SPEECH_LANG.slice(0, 2),
    });
    if (seq !== speakSeq || !res?.bytes?.length) return;
    const url = URL.createObjectURL(new Blob([new Uint8Array(res.bytes)], { type: res.mime || "audio/wav" }));
    await new Promise<void>((resolve) => {
      const audio = new Audio(url);
      audio.playbackRate = rate;
      activeAudio = audio;

      let audioCtx: AudioContext | null = null;
      try {
        audioCtx = new AudioContext();
        const src = audioCtx.createMediaElementSource(audio);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        analyser.connect(audioCtx.destination);
        const bins = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (seq !== speakSeq || audio.paused || audio.ended) return;
          analyser.getByteFrequencyData(bins);
          let sum = 0;
          for (let i = 0; i < bins.length; i++) sum += bins[i];
          emitSpeech(true, Math.min(1, (sum / (bins.length * 255)) * 2.4));
          ttsRaf = requestAnimationFrame(tick);
        };
        audio.onplay = () => {
          void audioCtx?.resume();
          ttsRaf = requestAnimationFrame(tick);
        };
      } catch {
        emitSpeech(true, 0.4);
      }

      const done = () => {
        cancelAnimationFrame(ttsRaf);
        if (activeAudio === audio) activeAudio = null;
        void audioCtx?.close().catch(() => {});
        URL.revokeObjectURL(url);
        emitSpeech(false, 0);
        resolve();
      };
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    });
  } catch {
    emitSpeech(false, 0);
  }
};

interface ITtsAudio {
  mime: string;
  bytes: number[];
}

export const speak = (text: string) => {
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return;
  stopSpeaking();
  const seq = speakSeq;
  const rate = readRate();
  const voice = pickVoice();

  if (voice && window.speechSynthesis) {
    for (const chunk of splitSentences(cleaned)) {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = SPEECH_LANG;
      utterance.rate = rate;
      utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    }
    return;
  }

  void playOnlineTts(cleaned, rate, seq);
};

export const playWakeChime = () => {
  try {
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };
    playTone(540, now, 0.08);
    playTone(760, now + 0.08, 0.11);
    setTimeout(() => void ctx.close().catch(() => {}), 300);
  } catch {}
};
