import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { Button, Input, Tag } from "antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import { AudioOutlined, PaperClipOutlined, SendOutlined, StopOutlined } from "@ant-design/icons";
import type { TPart } from "@/shared/lib/agent";
import { If, Tooltip } from "@/shared/ui";

interface IAttachment {
  id: number;
  name: string;
  mimeType: string;
  data: string;
}

interface IProps {
  busy: boolean;
  status: string;
  queueCount: number;
  focusSignal: number;
  recording: boolean;
  micLevel: number;
  onSend: (label: string, parts?: TPart[]) => void;
  onStop: () => void;
  onToggleMic: () => void;
}

const MAX_FILE_BYTES = 18 * 1024 * 1024;

const readAsBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result ?? "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export const ChatInput = ({
  busy,
  status,
  queueCount,
  focusSignal,
  recording,
  micLevel,
  onSend,
  onStop,
  onToggleMic,
}: IProps) => {
  const [value, setValue] = useState("");
  const [attachments, setAttachments] = useState<IAttachment[]>([]);
  const [dragging, setDragging] = useState(false);
  const ref = useRef<TextAreaRef>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const nextAttachId = useRef(0);

  useEffect(() => {
    ref.current?.focus();
  }, [focusSignal]);

  const addFiles = async (files: File[]) => {
    const added: IAttachment[] = [];
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) continue;
      const data = await readAsBase64(file);
      added.push({
        id: ++nextAttachId.current,
        name: file.name || "вложение",
        mimeType: file.type || "application/octet-stream",
        data,
      });
    }
    if (added.length) setAttachments((prev) => [...prev, ...added]);
  };

  const submit = () => {
    const text = value.trim();
    if (!text && !attachments.length) return;
    const parts: TPart[] = attachments.map((a) => ({ inlineData: { mimeType: a.mimeType, data: a.data } }));
    parts.push({ text: text || "Посмотри прикреплённые файлы и помоги с ними." });
    const label = attachments.length
      ? `${text ? `${text}\n` : ""}📎 ${attachments.map((a) => a.name).join(", ")}`
      : text;
    setValue("");
    setAttachments([]);
    onSend(label, parts);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    submit();
  };

  const onPaste = (e: ClipboardEvent) => {
    const files = Array.from(e.clipboardData?.items ?? [])
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((f): f is File => !!f);
    if (files.length) {
      e.preventDefault();
      void addFiles(files);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length) void addFiles(files);
  };

  return (
    <footer
      className={`flex flex-col gap-1.5 px-4 py-3 border-t ${dragging ? "border-accent bg-panel" : "border-line"}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,.csv,.json"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void addFiles(files);
        }}
      />
      <If condition={recording}>
        <div className="flex items-center gap-2 text-xs text-muted">
          <span>🎙 Слушаю…</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <div
              className="h-full bg-accent transition-[width] duration-75"
              style={{ width: `${Math.round(Math.max(4, micLevel * 100))}%` }}
            />
          </div>
        </div>
      </If>
      <If condition={!!status || queueCount > 0}>
        <div className="flex items-center justify-between text-xs text-muted">
          <span>{status}</span>
          <If condition={queueCount > 0}>
            <span>В очереди: {queueCount}</span>
          </If>
        </div>
      </If>
      <If condition={attachments.length > 0}>
        <div className="flex flex-wrap gap-1">
          {attachments.map((a) => (
            <Tag key={a.id} closable onClose={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))}>
              📎 {a.name}
            </Tag>
          ))}
        </div>
      </If>
      <div className="flex gap-2">
        <Tooltip title="Прикрепить файл или картинку (можно Ctrl+V или перетащить)">
          <Button icon={<PaperClipOutlined />} onClick={() => fileRef.current?.click()} disabled={recording} />
        </Tooltip>
        <Input.TextArea
          ref={ref}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          autoSize={{ minRows: 1, maxRows: 5 }}
          placeholder={
            recording
              ? "Слушаю… говори"
              : busy
                ? "Можно написать следующее сообщение в очередь…"
                : "Спроси, вставь картинку (Ctrl+V) или перетащи файл…"
          }
          disabled={recording}
        />
        <Tooltip title={recording ? "Остановить и отправить" : "Сказать голосом"}>
          <Button
            danger={recording}
            icon={recording ? <StopOutlined /> : <AudioOutlined />}
            onClick={onToggleMic}
            disabled={busy && !recording}
          />
        </Tooltip>
        <If condition={busy}>
          <Tooltip title="Остановить">
            <Button danger icon={<StopOutlined />} onClick={onStop} />
          </Tooltip>
        </If>
        <Tooltip title={busy ? "В очередь" : "Отправить"}>
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={submit}
            disabled={!value.trim() && !attachments.length}
          />
        </Tooltip>
      </div>
    </footer>
  );
};
