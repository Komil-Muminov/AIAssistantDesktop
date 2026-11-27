import { useState } from "react";
import { Button, Input, Tag } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { PrefKeys, SUGGESTIONS } from "@/shared/config";
import { If, RobotCompanion } from "@/shared/ui";

interface IProps {
  onPick: (text: string) => void;
}

const loadTemplates = (): string[] => {
  try {
    const raw = localStorage.getItem(PrefKeys.templates);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.length ? parsed : [...SUGGESTIONS];
  } catch {
    return [...SUGGESTIONS];
  }
};

export const EmptyState = ({ onPick }: IProps) => {
  const [templates, setTemplatesState] = useState<string[]>(loadTemplates);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const setTemplates = (next: string[]) => {
    setTemplatesState(next);
    try {
      localStorage.setItem(PrefKeys.templates, JSON.stringify(next));
    } catch {}
  };

  const add = () => {
    const val = draft.trim();
    if (val && !templates.includes(val)) {
      setTemplates([...templates, val]);
    }
    setDraft("");
    setAdding(false);
  };

  return (
    <div className="m-auto flex flex-col items-center gap-3 text-center">
      <RobotCompanion state="idle" size={124} />
      <p className="m-0 text-[15px]">Привет! Я Феномен. Что сделать?</p>
      <div className="flex max-w-95 flex-wrap items-center justify-center gap-1.5">
        {templates.map((s) => (
          <Tag
            key={s}
            closable={templates.length > 1}
            onClose={(e) => {
              e.preventDefault();
              setTemplates(templates.filter((t) => t !== s));
            }}
            onClick={() => onPick(s)}
            className="cursor-pointer select-none !m-0"
          >
            {s}
          </Tag>
        ))}
        <If condition={!adding}>
          <Button size="small" shape="round" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
            Шаблон
          </Button>
        </If>
      </div>
      <If condition={adding}>
        <div className="flex w-72 gap-1.5">
          <Input
            size="small"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onPressEnter={add}
            placeholder="Своя быстрая команда…"
            autoFocus
          />
          <Button size="small" type="primary" onClick={add}>
            Ок
          </Button>
          <Button size="small" onClick={() => setAdding(false)}>
            Отмена
          </Button>
        </div>
      </If>
    </div>
  );
};
