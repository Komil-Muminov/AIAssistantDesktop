import { useEffect, useState } from "react";
import { Button, Input, Switch } from "antd";
import { DEFAULT_MODEL } from "@/shared/config";
import { If } from "@/shared/ui";

interface IProps {
  hasKey: boolean;
  model: string;
  error: string;
  voiceReplies: boolean;
  wakeWord: boolean;
  wakeStatus: string;
  onToggleVoice: (on: boolean) => void;
  onToggleWake: (on: boolean) => void;
  onSave: (apiKey: string | null, model: string) => void;
  onCancel: () => void;
}

export const SettingsPanel = ({
  hasKey,
  model,
  error,
  voiceReplies,
  wakeWord,
  wakeStatus,
  onToggleVoice,
  onToggleWake,
  onSave,
  onCancel,
}: IProps) => {
  const [key, setKey] = useState("");
  const [modelValue, setModelValue] = useState(model);

  useEffect(() => setModelValue(model), [model]);

  const save = () => onSave(key.trim() ? key.trim() : null, modelValue);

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
        <Input value={modelValue} onChange={(e) => setModelValue(e.target.value)} placeholder={DEFAULT_MODEL} />
      </label>
      <p className="m-0 text-xs text-muted">
        Ключ: Google AI Studio → Get API key. Он хранится только у тебя на компьютере.
      </p>
      <label className="flex items-center justify-between text-sm">
        Отвечать голосом
        <Switch size="small" checked={voiceReplies} onChange={onToggleVoice} />
      </label>
      <label className="flex items-center justify-between text-sm">
        Слушать слово «Феномен»
        <Switch size="small" checked={wakeWord} onChange={onToggleWake} />
      </label>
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
