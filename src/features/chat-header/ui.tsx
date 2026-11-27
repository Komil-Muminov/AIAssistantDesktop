import { Button, Dropdown, type MenuProps } from "antd";
import {
  AudioOutlined,
  CompressOutlined,
  DeleteOutlined,
  ExportOutlined,
  GlobalOutlined,
  HistoryOutlined,
  PlusOutlined,
  PushpinFilled,
  PushpinOutlined,
  SettingOutlined,
  SoundOutlined,
} from "@ant-design/icons";
import { HOTKEY_LABEL } from "@/shared/config";
import type { IUsageInfo } from "@/shared/lib/agent";
import { If, Tooltip } from "@/shared/ui";
import "./style.css";

interface IChatSummary {
  id: string;
  title: string;
}

interface IProps {
  busy: boolean;
  model: string;
  usage: IUsageInfo | null;
  pinned: boolean;
  webSearch: boolean;
  voiceReplies: boolean;
  wakeWord: boolean;
  wakeStatus: string;
  hasMessages: boolean;
  chats: IChatSummary[];
  activeChatId: string;
  onTogglePin: () => void;
  onToggleWebSearch: () => void;
  onToggleVoiceReplies: () => void;
  onToggleWakeWord: () => void;
  onEnterHud: () => void;
  onExport: () => void;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onToggleSettings: () => void;
}

const formatTokens = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

export const ChatHeader = ({
  busy,
  model,
  usage,
  pinned,
  webSearch,
  voiceReplies,
  wakeWord,
  wakeStatus,
  hasMessages,
  chats,
  activeChatId,
  onTogglePin,
  onToggleWebSearch,
  onToggleVoiceReplies,
  onToggleWakeWord,
  onEnterHud,
  onExport,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  onToggleSettings,
}: IProps) => {
  const activeModel = usage?.model ?? model;
  const subtitle = busy
    ? "думаю…"
    : usage?.totalTokens
      ? `${activeModel} · ${formatTokens(usage.totalTokens)} ток.`
      : webSearch
        ? `${activeModel} · поиск Google`
        : activeModel || HOTKEY_LABEL;
  const tooltip = usage?.totalTokens
    ? `Модель: ${activeModel} | Вход: ${usage.promptTokens} | Выход: ${usage.outputTokens} | ${HOTKEY_LABEL}`
    : `${activeModel} · ${HOTKEY_LABEL}`;

  const historyItems: MenuProps["items"] = chats.map((c) => ({
    key: c.id,
    label: (
      <div className="flex items-center justify-between gap-3 max-w-56">
        <span className={`truncate ${c.id === activeChatId ? "font-semibold" : ""}`}>{c.title}</span>
        <DeleteOutlined
          className="text-muted hover:text-danger"
          onClick={(e) => {
            e.stopPropagation();
            onDeleteChat(c.id);
          }}
        />
      </div>
    ),
    onClick: () => onSelectChat(c.id),
  }));

  return (
    <header className="flex items-center justify-between px-4 py-3 border-b border-line">
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src="/avatar.jpg"
          alt="Феномен"
          className={`h-8 w-8 shrink-0 rounded-full object-cover ring-1 ${busy ? "ring-accent animate-pulse" : "ring-line"}`}
        />
        <div className="flex flex-col leading-tight min-w-0">
          <h1 className="m-0 text-base font-semibold">Феномен</h1>
          <Tooltip title={tooltip}>
            <small className="text-muted text-[11px] truncate">{subtitle}</small>
          </Tooltip>
        </div>
      </div>
      <div className="flex gap-1 shrink-0">
        <Tooltip title={wakeStatus || (wakeWord ? "Просыпание «Феномен»: вкл" : "Включить просыпание «Феномен»")}>
          <Button
            type={wakeWord ? "primary" : "text"}
            size="small"
            icon={<AudioOutlined />}
            onClick={onToggleWakeWord}
          />
        </Tooltip>
        <Tooltip title={voiceReplies ? "Голосовые ответы: вкл" : "Включить голосовые ответы"}>
          <Button
            type={voiceReplies ? "primary" : "text"}
            size="small"
            icon={<SoundOutlined />}
            onClick={onToggleVoiceReplies}
          />
        </Tooltip>
        <Tooltip title={webSearch ? "Поиск в Google: вкл (инструменты ПК отключены)" : "Включить поиск в Google"}>
          <Button
            type={webSearch ? "primary" : "text"}
            size="small"
            icon={<GlobalOutlined />}
            onClick={onToggleWebSearch}
          />
        </Tooltip>
        <Tooltip title="Режим заставки (Джарвис)">
          <Button type="text" size="small" icon={<CompressOutlined />} onClick={onEnterHud} />
        </Tooltip>
        <Tooltip title={pinned ? "Открепить окно" : "Закрепить поверх всех окон"}>
          <Button
            type={pinned ? "primary" : "text"}
            size="small"
            icon={pinned ? <PushpinFilled /> : <PushpinOutlined />}
            onClick={onTogglePin}
          />
        </Tooltip>
        <If condition={hasMessages}>
          <Tooltip title="Скопировать чат в Markdown">
            <Button type="text" size="small" icon={<ExportOutlined />} onClick={onExport} />
          </Tooltip>
        </If>
        <Dropdown menu={{ items: historyItems }} trigger={["click"]} disabled={busy || chats.length === 0}>
          <Tooltip title="История чатов">
            <Button type="text" size="small" icon={<HistoryOutlined />} disabled={busy} />
          </Tooltip>
        </Dropdown>
        <Tooltip title="Новый чат">
          <Button type="text" size="small" icon={<PlusOutlined />} onClick={onNewChat} disabled={busy} />
        </Tooltip>
        <Tooltip title="Настройки">
          <Button type="text" size="small" icon={<SettingOutlined />} onClick={onToggleSettings} />
        </Tooltip>
      </div>
    </header>
  );
};
