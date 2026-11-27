import { ChatHeader } from "@/features/chat-header";
import { ChatInput } from "@/features/chat-input";
import { ChatList } from "@/features/chat-list";
import { SettingsPanel } from "@/features/settings-panel";
import { If } from "@/shared/ui";
import { useAssistant, useEscapeToHide } from "./lib";

export const Assistant = () => {
  const a = useAssistant();
  useEscapeToHide(a.settingsOpen, a.settings.hasKey, a.closeSettings);

  return (
    <div className="flex h-screen flex-col bg-bg text-fg">
      <ChatHeader busy={a.busy} onNewChat={a.newChat} onToggleSettings={a.toggleSettings} />
      <If condition={a.settingsOpen}>
        <SettingsPanel
          hasKey={a.settings.hasKey}
          model={a.settings.model}
          error={a.settingsError}
          onSave={a.save}
          onCancel={a.closeSettings}
        />
      </If>
      <ChatList messages={a.messages} busy={a.busy} onAnswer={a.answer} onPick={a.send} />
      <ChatInput disabled={a.busy} focusSignal={a.focusSignal} onSend={a.send} />
    </div>
  );
};
