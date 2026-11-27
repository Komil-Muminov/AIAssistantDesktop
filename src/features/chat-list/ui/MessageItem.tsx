import { memo } from "react";
import { Button } from "antd";
import Markdown from "react-markdown";
import type { IMessage } from "@/entities/message";
import { If } from "@/shared/ui";
import { BUBBLE_CLASS } from "../model";

interface IProps {
  message: IMessage;
  onAnswer: (id: number, ok: boolean) => void;
}

const MessageItemBase = ({ message, onAnswer }: IProps) => (
  <div className={BUBBLE_CLASS[message.kind]}>
    <If condition={message.kind === "bot"}>
      <div className="chat__markdown">
        <Markdown>{message.text}</Markdown>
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
    <If condition={message.kind === "confirm" && !!message.answered}>
      <small className="mt-1 block text-muted">{message.approved ? "✓ Разрешено" : "✕ Отменено"}</small>
    </If>
  </div>
);

export const MessageItem = memo(MessageItemBase);
