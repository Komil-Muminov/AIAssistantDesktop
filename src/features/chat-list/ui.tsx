import { useEffect, useRef } from "react";
import type { IMessage } from "@/entities/message";
import { If } from "@/shared/ui";
import { EmptyState } from "./ui/EmptyState";
import { MessageItem } from "./ui/MessageItem";
import "./style.css";

interface IProps {
  messages: IMessage[];
  busy: boolean;
  onAnswer: (id: number, ok: boolean) => void;
  onRetry: (id: number) => void;
  onPick: (text: string) => void;
}

export const ChatList = ({ messages, busy, onAnswer, onRetry, onPick }: IProps) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current?.scrollHeight ?? 0, behavior: "smooth" });
  }, [messages, busy]);

  return (
    <div ref={ref} className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-4">
      <If condition={messages.length === 0}>
        <EmptyState onPick={onPick} />
      </If>
      {messages.map((m) => (
        <MessageItem key={m.id} message={m} onAnswer={onAnswer} onRetry={onRetry} />
      ))}
      <If condition={busy}>
        <div className="chat__typing">
          <span />
          <span />
          <span />
        </div>
      </If>
    </div>
  );
};
