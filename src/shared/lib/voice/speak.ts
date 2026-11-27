import { PrefKeys, SPEECH_LANG } from "@/shared/config";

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
  const pool = ru.length ? ru : all;
  const jarvis = localStorage.getItem(PrefKeys.jarvisStyle) !== "false";
  return [...pool].sort((a, b) => {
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

const splitSentences = (text: string): string[] => {
  const parts = text.match(/[^.!?]+[.!?]*/g) ?? [text];
  const chunks: string[] = [];
  let buf = "";
  for (const part of parts) {
    const next = `${buf} ${part}`.trim();
    if (next.length > 180 && buf) {
      chunks.push(buf);
      buf = part.trim();
    } else {
      buf = next;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
};

export const speak = (text: string) => {
  const synth = window.speechSynthesis;
  const cleaned = cleanForSpeech(text);
  if (!synth || !cleaned) return;
  synth.cancel();
  const voice = pickVoice();
  const rate = readRate();
  for (const chunk of splitSentences(cleaned)) {
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = SPEECH_LANG;
    utterance.rate = rate;
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  }
};

export const stopSpeaking = () => window.speechSynthesis?.cancel();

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
