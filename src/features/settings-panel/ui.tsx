import { useEffect, useState } from "react";
import { Button, Input, Segmented, Select, Slider, Switch } from "antd";
import { SoundOutlined } from "@ant-design/icons";
import { getAutostart, setAutostart } from "@/shared/api";
import { DEFAULT_MODEL, MODEL_PRESETS, PrefKeys } from "@/shared/config";
import { listMics, listVoices, speak } from "@/shared/lib/voice";
import { If } from "@/shared/ui";

interface IProps {
  hasKey: boolean;
  model: string;
  proxy: string;
  error: string;
  voiceReplies: boolean;
  wakeWord: boolean;
  jarvisStyle: boolean;
  wakeStatus: string;
  onToggleVoice: (on: boolean) => void;
  onToggleWake: (on: boolean) => void;
  onToggleJarvis: (on: boolean) => void;
  onSave: (apiKey: string | null, model: string, proxy: string) => void;
  onCancel: () => void;
}

export const SettingsPanel = ({
  hasKey,
  model,
  proxy,
  error,
  voiceReplies,
  wakeWord,
  jarvisStyle,
  wakeStatus,
  onToggleVoice,
  onToggleWake,
  onToggleJarvis,
  onSave,
  onCancel,
}: IProps) => {
  const [key, setKey] = useState("");
  const [modelValue, setModelValue] = useState(model);
  const [proxyValue, setProxyValue] = useState(proxy);
  const [autostart, setAutostartState] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listVoices());
  const [ttsVoice, setTtsVoice] = useState(() => localStorage.getItem(PrefKeys.ttsVoice) ?? "");
  const [ttsRate, setTtsRate] = useState(() => Number(localStorage.getItem(PrefKeys.ttsRate) ?? "1") || 1);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [micDevice, setMicDevice] = useState(() => localStorage.getItem(PrefKeys.micDevice) ?? "");
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem(PrefKeys.theme) ?? "dark");

  useEffect(() => setModelValue(model), [model]);
  useEffect(() => setProxyValue(proxy), [proxy]);
  useEffect(() => {
    getAutostart()
      .then(setAutostartState)
      .catch(() => {});
  }, []);
  useEffect(() => {
    const sync = () => setVoices(listVoices());
    window.speechSynthesis?.addEventListener?.("voiceschanged", sync);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", sync);
  }, []);
  useEffect(() => {
    const syncMics = () => void listMics().then(setMics);
    syncMics();
    navigator.mediaDevices?.addEventListener?.("devicechange", syncMics);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", syncMics);
  }, []);

  const toggleAutostart = (on: boolean) => {
    setAutostart(on)
      .then(setAutostartState)
      .catch(() => {});
  };

  const save = () => onSave(key.trim() ? key.trim() : null, modelValue, proxyValue);

  return (
    <section className="flex flex-col gap-2.5 px-4 py-3.5 bg-panel border-b border-line">
      <h2 className="m-0 text-sm font-semibold">Настройки</h2>
      <label className="flex flex-col gap-1 text-xs text-muted">
        API-ключ Gemini {hasKey ? "· сохранён ✓" : ""}
        <Input.Password
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onPressEnter={save}
          placeholder={hasKey ? "оставь пустым, чтобы не менять" : "вставь ключ из aistudio.google.com"}
          autoFocus
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted">
        Модель
        <div className="flex gap-1.5">
          <Input value={modelValue} onChange={(e) => setModelValue(e.target.value)} placeholder={DEFAULT_MODEL} />
          <If condition={modelValue.trim() !== DEFAULT_MODEL}>
            <Button size="small" onClick={() => setModelValue(DEFAULT_MODEL)}>
              По умолчанию
            </Button>
          </If>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {MODEL_PRESETS.map((p) => (
            <Button
              key={p.value}
              size="small"
              type={modelValue.trim() === p.value ? "primary" : "default"}
              onClick={() => setModelValue(p.value)}
            >
              {p.label}
            </Button>
          ))}
        </div>
      </label>
      <p className="m-0 text-xs text-muted">
        Ключ: Google AI Studio → Get API key. Он хранится только у тебя на компьютере.
      </p>
      <label className="flex flex-col gap-1 text-xs text-muted">
        Прокси (если нужен для доступа к Google)
        <Input
          value={proxyValue}
          onChange={(e) => setProxyValue(e.target.value)}
          onPressEnter={save}
          placeholder="http://127.0.0.1:10808 или socks5://127.0.0.1:1080"
        />
      </label>
      <label className="flex items-center justify-between text-sm">
        Отвечать голосом
        <Switch size="small" checked={voiceReplies} onChange={onToggleVoice} />
      </label>
      <If condition={voices.length > 0}>
        <div className="flex flex-col gap-1.5 text-xs text-muted">
          <div className="flex items-center gap-1.5">
            <Select
              size="small"
              className="flex-1"
              value={ttsVoice || voices[0]?.voiceURI}
              options={voices.map((v) => ({ value: v.voiceURI, label: `${v.name} (${v.lang})` }))}
              onChange={(val) => {
                setTtsVoice(val);
                localStorage.setItem(PrefKeys.ttsVoice, val);
              }}
            />
            <Button
              size="small"
              icon={<SoundOutlined />}
              onClick={() => speak("Привет! Я Феномен, готов помочь.")}
              title="Проверить голос"
            />
          </div>
          <div className="flex items-center gap-2">
            <span>Скорость: {ttsRate.toFixed(1)}×</span>
            <Slider
              className="flex-1 !my-0"
              min={0.7}
              max={1.5}
              step={0.1}
              value={ttsRate}
              onChange={(val) => {
                setTtsRate(val);
                localStorage.setItem(PrefKeys.ttsRate, String(val));
              }}
            />
          </div>
        </div>
      </If>
      <label className="flex items-center justify-between text-sm">
        Слушать слово «Феномен»
        <Switch size="small" checked={wakeWord} onChange={onToggleWake} />
      </label>
      <If condition={mics.length > 0}>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Микрофон
          <Select
            size="small"
            value={micDevice}
            options={[
              { value: "", label: "Системный по умолчанию" },
              ...mics
                .filter((m) => m.deviceId)
                .map((m, i) => ({ value: m.deviceId, label: m.label || `Микрофон ${i + 1}` })),
            ]}
            onChange={(val) => {
              setMicDevice(val);
              if (val) localStorage.setItem(PrefKeys.micDevice, val);
              else localStorage.removeItem(PrefKeys.micDevice);
            }}
          />
        </label>
      </If>
      <label className="flex items-center justify-between text-sm">
        Стиль Джарвиса (чётко и без воды)
        <Switch size="small" checked={jarvisStyle} onChange={onToggleJarvis} />
      </label>
      <label className="flex items-center justify-between text-sm">
        Запускать вместе с Windows
        <Switch size="small" checked={autostart} onChange={toggleAutostart} />
      </label>
      <div className="flex items-center justify-between text-sm">
        <span>Тема</span>
        <Segmented
          size="small"
          value={themeMode}
          options={[
            { value: "dark", label: "Тёмная" },
            { value: "light", label: "Светлая" },
            { value: "system", label: "Системная" },
          ]}
          onChange={(val) => {
            const next = String(val);
            setThemeMode(next);
            localStorage.setItem(PrefKeys.theme, next);
            window.dispatchEvent(new Event("phenomen-theme-change"));
          }}
        />
      </div>
      <If condition={!!wakeStatus}>
        <p className="m-0 text-xs text-muted">{wakeStatus}</p>
      </If>
      <If condition={!!error}>
        <p className="m-0 text-xs text-danger">{error}</p>
      </If>
      <div className="flex justify-end gap-2">
        <If condition={hasKey}>
          <Button onClick={onCancel}>Отмена</Button>
        </If>
        <Button type="primary" onClick={save}>
          Сохранить
        </Button>
      </div>
    </section>
  );
};
