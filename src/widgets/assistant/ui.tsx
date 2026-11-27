import { ChatHeader } from "@/features/chat-header";
import { ChatInput } from "@/features/chat-input";
import { ChatList } from "@/features/chat-list";
import { Onboarding } from "@/features/onboarding";
import { SettingsPanel } from "@/features/settings-panel";
import { PrefKeys } from "@/shared/config";
import { usePref } from "@/shared/hooks";
import { If } from "@/shared/ui";
import { useChat, useEscapeToHide, useSettings, useVoice, useWakeWord } from "./lib";

export const Assistant = () => {
  const s = useSettings();
  const [voiceReplies, setVoiceReplies] = usePref(PrefKeys.voiceReplies, false);
  const chat = useChat(voiceReplies);
  const voice = useVoice(chat.busy, chat.sendAudio, chat.notify);
  const wake = useWakeWord(voice.listenOnce, voice.recording || chat.busy || !s.settings.hasKey);
  useEscapeToHide(s.open, s.close, voice.cancel);

  return (
    <div className="flex h-screen flex-col bg-bg text-fg">
      <ChatHeader busy={chat.busy || voice.recording} onNewChat={chat.newChat} onToggleSettings={s.toggle} />
      <If condition={s.loaded && !s.settings.hasKey}>
        <Onboarding checking={s.checking} error={s.error} onOpenStudio={s.openStudio} onSubmit={s.connect} />
      </If>
      <If condition={s.settings.hasKey}>
        <If condition={s.open}>
          <SettingsPanel
            hasKey={s.settings.hasKey}
            model={s.settings.model}
            error={s.error}
            voiceReplies={voiceReplies}
            wakeWord={wake.enabled}
            wakeStatus={wake.status}
            onToggleVoice={setVoiceReplies}
            onToggleWake={wake.setEnabled}
            onSave={s.save}
            onCancel={s.close}
          />
        </If>
        <ChatList messages={chat.messages} busy={chat.busy} onAnswer={chat.answer} onPick={chat.sendText} />
        <ChatInput
          disabled={chat.busy}
          focusSignal={chat.focusSignal}
          recording={voice.recording}
          onSend={chat.sendText}
          onToggleMic={voice.toggleMic}
        />
      </If>
    </div>
  );
};
