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

export const stopSpeaking = () => {
  speakSeq++;
  window.speechSynthesis?.cancel();
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
};

const playOnlineTts = async (chunks: string[], rate: number, seq: number) => {
  if (!("__TAURI_INTERNALS__" in window)) return;
  for (const chunk of chunks) {
    if (seq !== speakSeq) return;
    try {
      const bytes = await invoke<number[]>(TauriCommands.ttsSpeak, {
        text: chunk,
        lang: SPEECH_LANG.slice(0, 2),
      });
      if (seq !== speakSeq || !bytes?.length) return;
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "audio/mpeg" }));
      await new Promise<void>((resolve) => {
        const audio = new Audio(url);
        audio.playbackRate = rate;
        activeAudio = audio;
        const done = () => {
          if (activeAudio === audio) activeAudio = null;
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.onended = done;
        audio.onerror = done;
        audio.play().catch(done);
      });
    } catch {
      return;
    }
  }
};

export const speak = (text: string) => {
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return;
  stopSpeaking();
  const seq = speakSeq;
  const rate = readRate();
  const voice = pickVoice();
  const chunks = splitSentences(cleaned);

  if (voice && window.speechSynthesis) {
    for (const chunk of chunks) {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = SPEECH_LANG;
      utterance.rate = rate;
      utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    }
    return;
  }

  void playOnlineTts(chunks, rate, seq);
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
