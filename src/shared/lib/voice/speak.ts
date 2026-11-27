import { SPEECH_LANG } from "@/shared/config";

const cleanForSpeech = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_`#>]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();

const pickVoice = () =>
  window.speechSynthesis?.getVoices?.().find((v) => v?.lang?.toLowerCase().startsWith(SPEECH_LANG.slice(0, 2)));

export const speak = (text: string) => {
  const synth = window.speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanForSpeech(text));
  utterance.lang = SPEECH_LANG;
  const voice = pickVoice();
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
};

export const stopSpeaking = () => window.speechSynthesis?.cancel();
