import { DEFAULT_GEMINI_VOICE, PrefKeys, SPEECH_LANG, TtsEngines } from "@/shared/config";
import { playOnlineTts, stopTtsAudio } from "./geminiTts";
import { currentSpeechSeq, emitSpeech, nextSpeechSeq } from "./speechState";

export { subscribeSpeechLevel } from "./speechState";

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
  const matched = saved ? voices.find((v) => v.voiceURI === saved || v.name === saved) : undefined;
  return matched ?? voices[0];
};

const readRate = () => {
  const raw = Number(localStorage.getItem(PrefKeys.ttsRate) ?? "1");
  return Number.isFinite(raw) && raw >= 0.5 && raw <= 2 ? raw : 1;
};

export const readTtsEngine = () =>
  localStorage.getItem(PrefKeys.ttsEngine) === TtsEngines.system ? TtsEngines.system : TtsEngines.gemini;

export const readGeminiVoice = () => localStorage.getItem(PrefKeys.geminiVoice) || DEFAULT_GEMINI_VOICE;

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

export const stopSpeaking = () => {
  nextSpeechSeq();
  stopTtsAudio();
  window.speechSynthesis?.cancel();
  emitSpeech(false, 0);
};

const speakSystem = (text: string, rate: number) => {
  const voice = pickVoice();
  if (!voice || !window.speechSynthesis) return false;
  for (const chunk of splitSentences(text)) {
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = SPEECH_LANG;
    utterance.rate = rate;
    utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  }
  return true;
};

export const speak = (text: string) => {
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return;
  stopSpeaking();
  const seq = currentSpeechSeq();
  const rate = readRate();

  if (readTtsEngine() === TtsEngines.system) {
    if (!speakSystem(cleaned, rate)) void playOnlineTts(cleaned, rate, seq);
    return;
  }

  void playOnlineTts(cleaned, rate, seq, readGeminiVoice()).then((ok) => {
    if (!ok && seq === currentSpeechSeq()) speakSystem(cleaned, rate);
  });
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
