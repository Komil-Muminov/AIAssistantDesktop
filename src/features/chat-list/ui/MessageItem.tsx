import { memo, useState, type ReactNode } from "react";
import { Button } from "antd";
import { CheckOutlined, CopyOutlined, RedoOutlined, SoundOutlined } from "@ant-design/icons";
import Markdown from "react-markdown";
import type { IMessage } from "@/entities/message";
import { speak } from "@/shared/lib/voice";
import { If } from "@/shared/ui";
import { BUBBLE_CLASS } from "../model";

interface IProps {
  message: IMessage;
  onAnswer: (id: number, ok: boolean) => void;
  onRetry: (id: number) => void;
}

const CopyBtn = ({ text, title = "Копировать" }: { text: string; title?: string }) => {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <Button
      type="text"
      size="small"
      title={title}
      icon={copied ? <CheckOutlined /> : <CopyOutlined />}
      onClick={copy}
    />
  );
};

const extractText = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (node && typeof node === "object" && "props" in node) {
    return extractText((node as { props?: { children?: ReactNode } }).props?.children);
  }
  return "";
};

const MessageItemBase = ({ message, onAnswer, onRetry }: IProps) => (
  <div className={`flex items-start gap-2 ${message.kind === "user" ? "justify-end" : ""}`}>
    <If condition={message.kind === "bot"}>
      <img
        src="/avatar.jpg"
        alt="Феномен"
        className="robot-pop mt-0.5 h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-line"
      />
    </If>
    <div className={`${BUBBLE_CLASS[message.kind]} group relative`}>
      <If condition={message.kind === "bot"}>
        <div className="chat__markdown">
          <Markdown
            components={{
              pre: ({ children }) => (
                <div className="relative group/code">
                  <pre>{children}</pre>
                  <div className="absolute top-1 right-1 opacity-0 group-hover/code:opacity-100 transition-opacity">
                    <CopyBtn text={extractText(children).trimEnd()} title="Копировать код" />
                  </div>
                </div>
              ),
            }}
          >
            {message.text}
          </Markdown>
        </div>
        <div className="mt-1 flex justify-end gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            type="text"
            size="small"
            title="Озвучить ответ"
            icon={<SoundOutlined />}
            onClick={() => speak(message.text)}
          />
          <CopyBtn text={message.text} title="Копировать ответ" />
        </div>
      </If>
      <If condition={message.kind !== "bot"}>
        <p className="m-0 whitespace-pre-wrap break-words">{message.text}</p>
      </If>
      <If condition={message.kind === "confirm" && !message.answered}>
        <div className="mt-2 flex justify-end gap-2">
          <Button onClick={() => onAnswer(message.id, false)}>Нет</Button>
          <Button type="primary" onClick={() => onAnswer(message.id, true)}>
            Да
          </Button>
        </div>
      </If>
      <If condition={message.kind === "error" && !!message.retryable}>
        <div className="mt-2 flex justify-end">
          <Button size="small" icon={<RedoOutlined />} onClick={() => onRetry(message.id)}>
            Повторить
          </Button>
        </div>
      </If>
      <If condition={message.kind === "confirm" && !!message.answered}>
        <small className="mt-1 block text-muted">{message.approved ? "✓ Разрешено" : "✕ Отменено"}</small>
      </If>
    </div>
  </div>
);

export const MessageItem = memo(MessageItemBase);
