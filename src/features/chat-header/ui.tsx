import { Button } from "antd";
import { PlusOutlined, SettingOutlined } from "@ant-design/icons";
import { HOTKEY_LABEL } from "@/shared/config";
import { Tooltip } from "@/shared/ui";
import "./style.css";

interface IProps {
  busy: boolean;
  onNewChat: () => void;
  onToggleSettings: () => void;
}

export const ChatHeader = ({ busy, onNewChat, onToggleSettings }: IProps) => (
  <header className="flex items-center justify-between px-4 py-3 border-b border-line">
    <div className="flex items-center gap-2.5">
      <span className={busy ? "header__orb header__orb-busy" : "header__orb"} />
      <div className="flex flex-col leading-tight">
        <h1 className="m-0 text-base font-semibold">Феномен</h1>
        <small className="text-muted text-[11px]">{busy ? "думаю…" : HOTKEY_LABEL}</small>
      </div>
    </div>
    <div className="flex gap-1.5">
      <Tooltip title="Новый чат">
        <Button type="text" icon={<PlusOutlined />} onClick={onNewChat} disabled={busy} />
      </Tooltip>
      <Tooltip title="Настройки">
        <Button type="text" icon={<SettingOutlined />} onClick={onToggleSettings} />
      </Tooltip>
    </div>
  </header>
);
