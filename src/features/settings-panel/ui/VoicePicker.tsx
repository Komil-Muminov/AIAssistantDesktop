import { useState } from "react";
import { Button, Select, Slider } from "antd";
import { SoundOutlined } from "@ant-design/icons";
import { GEMINI_VOICES, PrefKeys } from "@/shared/config";
import { readGeminiVoice, speak } from "@/shared/lib/voice";
import { Tooltip } from "@/shared/ui";

const TEST_PHRASE = "Привет! Я Феномен, готов помочь.";

export const VoicePicker = () => {
  const [voice, setVoice] = useState(() => readGeminiVoice());
  const [rate, setRate] = useState(() => Number(localStorage.getItem(PrefKeys.ttsRate) ?? "1") || 1);

  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted">
      <label className="flex flex-col gap-1">
        Голос
        <div className="flex items-center gap-1.5">
          <Select
            size="small"
            className="flex-1"
            value={voice}
            options={GEMINI_VOICES.map((v) => ({ value: v.value, label: v.label }))}
            onChange={(val) => {
              setVoice(val);
              localStorage.setItem(PrefKeys.geminiVoice, val);
            }}
          />
          <Tooltip title="Проверить голос">
            <Button size="small" icon={<SoundOutlined />} onClick={() => speak(TEST_PHRASE)} />
          </Tooltip>
        </div>
      </label>
      <div className="flex items-center gap-2">
        <span>Скорость: {rate.toFixed(1)}×</span>
        <Slider
          className="flex-1 my-0!"
          min={0.7}
          max={1.5}
          step={0.1}
          value={rate}
          onChange={(val) => {
            setRate(val);
            localStorage.setItem(PrefKeys.ttsRate, String(val));
          }}
        />
      </div>
    </div>
  );
};
