import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, Input } from "antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import { AudioOutlined, SendOutlined, StopOutlined } from "@ant-design/icons";
import { Tooltip } from "@/shared/ui";

interface IProps {
  disabled: boolean;
  focusSignal: number;
  recording: boolean;
  onSend: (text: string) => void;
  onToggleMic: () => void;
}

export const ChatInput = ({ disabled, focusSignal, recording, onSend, onToggleMic }: IProps) => {
  const [value, setValue] = useState("");
  const ref = useRef<TextAreaRef>(null);

  useEffect(() => {
    if (!disabled) ref.current?.focus();
  }, [disabled, focusSignal]);

  const submit = () => {
    const text = value.trim();
    if (!text || disabled) return;
    setValue("");
    onSend(text);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    submit();
  };

  return (
    <footer className="flex gap-2 px-4 py-3 border-t border-line">
      <Input.TextArea
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        autoSize={{ minRows: 1, maxRows: 5 }}
        placeholder={recording ? "Слушаю… говори" : "Спроси или попроси что-нибудь…"}
        disabled={disabled || recording}
      />
      <Tooltip title={recording ? "Остановить и отправить" : "Сказать голосом"}>
        <Button
          danger={recording}
          icon={recording ? <StopOutlined /> : <AudioOutlined />}
          onClick={onToggleMic}
          disabled={disabled && !recording}
        />
      </Tooltip>
      <Tooltip title="Отправить">
        <Button type="primary" icon={<SendOutlined />} onClick={submit} disabled={disabled || !value.trim()} />
      </Tooltip>
    </footer>
  );
};
