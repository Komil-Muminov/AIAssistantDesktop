import { useEffect, useState } from "react";
import { Button, Segmented, Select, Slider } from "antd";
import { SoundOutlined } from "@ant-design/icons";
import { GEMINI_VOICES, PrefKeys, TtsEngines, type TTtsEngine } from "@/shared/config";
import { listVoices, readGeminiVoice, readTtsEngine, speak } from "@/shared/lib/voice";
import { If, Tooltip } from "@/shared/ui";

const TEST_PHRASE = "Привет! Я Феномен, готов помочь.";
const ENGINE_OPTIONS = [
  { value: TtsEngines.gemini, label: "Gemini" },
  { value: TtsEngines.system, label: "Windows" },
];

export const VoicePicker = () => {
  const [engine, setEngine] = useState<TTtsEngine>(() => readTtsEngine());
  const [geminiVoice, setGeminiVoice] = useState(() => readGeminiVoice());
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listVoices());
  const [ttsVoice, setTtsVoice] = useState(() => localStorage.getItem(PrefKeys.ttsVoice) ?? "");
  const [ttsRate, setTtsRate] = useState(() => Number(localStorage.getItem(PrefKeys.ttsRate) ?? "1") || 1);

  useEffect(() => {
    const sync = () => setVoices(listVoices());
    window.speechSynthesis?.addEventListener?.("voiceschanged", sync);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", sync);
  }, []);

  const store = (key: string, value: string) => localStorage.setItem(key, value);

  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted">
      <div className="flex items-center gap-1.5">
        <Segmented
          size="small"
          value={engine}
          options={ENGINE_OPTIONS}
          onChange={(val) => {
            setEngine(val as TTtsEngine);
            store(PrefKeys.ttsEngine, String(val));
          }}
        />
        <If condition={engine === TtsEngines.gemini}>
          <Select
            size="small"
            className="flex-1"
            value={geminiVoice}
            options={GEMINI_VOICES.map((v) => ({ value: v.value, label: v.label }))}
            onChange={(val) => {
              setGeminiVoice(val);
              store(PrefKeys.geminiVoice, val);
            }}
          />
        </If>
        <If condition={engine === TtsEngines.system && voices.length > 0}>
          <Select
            size="small"
            className="flex-1"
            value={ttsVoice || voices[0]?.voiceURI}
            options={voices.map((v) => ({ value: v.voiceURI, label: `${v.name} (${v.lang})` }))}
            onChange={(val) => {
              setTtsVoice(val);
              store(PrefKeys.ttsVoice, val);
            }}
          />
        </If>
        <Tooltip title="Проверить голос">
          <Button size="small" icon={<SoundOutlined />} onClick={() => speak(TEST_PHRASE)} />
        </Tooltip>
      </div>
      <If condition={engine === TtsEngines.gemini}>
        <span>Голос Gemini звучит естественнее, но отвечает с задержкой 1–3 с и тратит лимит ключа.</span>
      </If>
      <div className="flex items-center gap-2">
        <span>Скорость: {ttsRate.toFixed(1)}×</span>
        <Slider
          className="flex-1 my-0!"
          min={0.7}
          max={1.5}
          step={0.1}
          value={ttsRate}
          onChange={(val) => {
            setTtsRate(val);
            store(PrefKeys.ttsRate, String(val));
          }}
        />
      </div>
    </div>
  );
};
