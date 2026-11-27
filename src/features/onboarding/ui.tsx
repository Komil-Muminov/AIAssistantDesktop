import { useState } from "react";
import { Button, Input, Steps } from "antd";
import { KeyOutlined, LinkOutlined } from "@ant-design/icons";
import { If, RobotCompanion } from "@/shared/ui";

interface IProps {
  checking: boolean;
  error: string;
  onOpenStudio: () => void;
  onSubmit: (key: string) => void;
}

const STEPS = [
  { title: "Открой Google AI Studio", content: "Войди в Google-аккаунт" },
  { title: "Нажми «Create API key»", content: "Скопируй ключ целиком" },
  { title: "Вставь ключ ниже", content: "Я проверю его и сохраню у тебя на компьютере" },
];

export const Onboarding = ({ checking, error, onOpenStudio, onSubmit }: IProps) => {
  const [key, setKey] = useState("");
  const submit = () => key.trim() && onSubmit(key.trim());

  return (
    <section className="m-auto flex w-full max-w-90 flex-col gap-5 p-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <RobotCompanion state="idle" size={108} />
        <h2 className="m-0 text-lg font-semibold">Привет, я Феномен</h2>
        <p className="m-0 text-muted">Чтобы я заработал, подключи бесплатный ключ Gemini.</p>
      </div>
      <Steps orientation="vertical" size="small" current={key ? 2 : 0} items={STEPS} />
      <Button icon={<LinkOutlined />} onClick={onOpenStudio} block>
        Открыть Google AI Studio
      </Button>
      <Input.Password
        prefix={<KeyOutlined />}
        value={key}
        onChange={(e) => setKey(e.target.value)}
        onPressEnter={submit}
        placeholder="AIza…"
        autoFocus
      />
      <If condition={!!error}>
        <p className="m-0 text-xs text-danger">{error}</p>
      </If>
      <Button type="primary" onClick={submit} loading={checking} disabled={!key.trim()} block>
        Проверить и сохранить
      </Button>
    </section>
  );
};
