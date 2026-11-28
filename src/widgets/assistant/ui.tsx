import { useEffect, useRef, useState } from "react";
import { Button } from "antd";
import { AudioOutlined, MessageOutlined, SettingOutlined, StopOutlined } from "@ant-design/icons";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ChatHeader } from "@/features/chat-header";
import { ChatInput } from "@/features/chat-input";
import { ChatList } from "@/features/chat-list";
import { Onboarding } from "@/features/onboarding";
import { SettingsPanel } from "@/features/settings-panel";
import { PrefKeys } from "@/shared/config";
import { usePref } from "@/shared/hooks";
import { subscribeSpeechCaption, subscribeSpeechLevel } from "@/shared/lib/voice";
import { If, RobotCompanion, Tooltip, type TRobotState } from "@/shared/ui";
import { modelLabel, useChat, useConversation, useDictation, useEscapeToHide, usePushToTalk, useSettings, useVoice, useWakeWord } from "./lib";

export const Assistant = () => {
  const s = useSettings();
  const [voiceReplies, setVoiceReplies] = usePref(PrefKeys.voiceReplies, true);
  const [pinned, setPinned] = usePref(PrefKeys.alwaysOnTop, false);
  const [webSearch, setWebSearch] = usePref(PrefKeys.webSearch, false);
  const [jarvisStyle, setJarvisStyle] = usePref(PrefKeys.jarvisStyle, true);
  const [conversation, setConversation] = usePref(PrefKeys.conversation, true);
  const [showChat, setShowChat] = useState(false);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [ttsLevel, setTtsLevel] = useState(0);
  const [caption, setCaption] = useState("");
  const chat = useChat(voiceReplies, webSearch);
  const turnEnd = useRef<() => void>(() => undefined);
  const voice = useVoice(chat.busy, chat.sendAudio, chat.notify, () => turnEnd.current());
  const talk = useConversation({
    enabled: conversation,
    speaking: ttsSpeaking,
    busy: chat.busy,
    recording: voice.recording,
    listen: () => void voice.listenOnce(true),
  });
  turnEnd.current = talk.endTurn;
  const sendTyped = (label: string, parts?: Parameters<typeof chat.sendMessage>[1]) => {
    talk.endTurn();
    void chat.sendMessage(label, parts);
  };
  const wake = useWakeWord(
    (wasHidden) => {
      if (wasHidden) setShowChat(false);
      void voice.listenOnce(true);
    },
    voice.recording || chat.busy || ttsSpeaking || !s.settings.hasKey,
  );
  useEscapeToHide(s.open, s.close, voice.cancel);
  useDictation(chat.notify);
  usePushToTalk(() => void voice.listenOnce(false), voice.finish);
  const activeModel = modelLabel(chat.usage?.model ?? s.settings.model);

  useEffect(() => subscribeSpeechCaption(setCaption), []);

  useEffect(
    () =>
      subscribeSpeechLevel((speaking, level) => {
        setTtsSpeaking(speaking);
        setTtsLevel(level);
      }),
    [],
  );

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    const w = getCurrentWindow();
    const isScreensaver = !showChat && s.settings.hasKey;
    void w.setFullscreen(isScreensaver).catch(() => {});
    void w.setAlwaysOnTop(!isScreensaver && pinned).catch(() => {});
  }, [pinned, showChat, s.settings.hasKey]);

  const robotState: TRobotState = voice.recording
    ? "listening"
    : chat.busy
      ? "thinking"
      : ttsSpeaking
        ? "speaking"
        : "idle";
  const activeLevel = voice.recording ? voice.micLevel : ttsSpeaking ? ttsLevel : 0;
  const lastUser = [...chat.messages].reverse().find((m) => m.kind === "user");
  const lastBot = [...chat.messages].reverse().find((m) => m.kind === "bot" || m.kind === "error");

  if (s.loaded && !s.settings.hasKey) {
    return (
      <div className="flex h-screen flex-col bg-bg text-fg">
        <Onboarding checking={s.checking} error={s.error} onOpenStudio={s.openStudio} onSubmit={s.connect} />
      </div>
    );
  }

  if (!showChat && s.settings.hasKey) {
    return (
      <div
        className="relative flex h-screen flex-col items-center justify-center overflow-hidden bg-bg text-fg select-none"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 48%, rgba(255,138,0,0.20) 0%, rgba(255,183,3,0.07) 42%, transparent 76%)",
        }}
      >
        {/* Fullscreen interactive particle canvas (sphere in idle, disperses across screen on click/voice) */}
        <RobotCompanion
          fullscreen
          state={robotState}
          micLevel={activeLevel}
          onClick={chat.busy ? chat.stop : voice.toggleMic}
        />

        {/* Top bar: subtle controls */}
        <div className="pointer-events-none absolute top-4 right-5 left-5 z-10 flex items-center justify-between">
          <span className="rounded-full bg-black/40 px-3 py-1 text-[11px] font-medium tracking-wider text-white backdrop-blur-md">
            Модель: {activeModel}
          </span>
          <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/40 px-2 py-1 backdrop-blur-md">
            <Tooltip title={wake.enabled ? "Просыпание «Феномен»: вкл" : "Включить просыпание «Феномен»"}>
              <Button
                type={wake.enabled ? "primary" : "text"}
                size="small"
                icon={<AudioOutlined />}
                onClick={() => wake.setEnabled(!wake.enabled)}
              />
            </Tooltip>
            <Tooltip title="Открыть чат">
              <Button type="primary" size="small" icon={<MessageOutlined />} onClick={() => setShowChat(true)}>
                Чат
              </Button>
            </Tooltip>
            <Tooltip title="Настройки">
              <Button
                type="text"
                size="small"
                icon={<SettingOutlined />}
                onClick={() => {
                  setShowChat(true);
                  if (!s.open) s.toggle();
                }}
              />
            </Tooltip>
          </div>
        </div>

        {/* Centered PHENOMEN emblem inside the particle core */}
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <span
            className={`text-sm font-semibold tracking-[0.42em] pl-[0.42em] uppercase transition-all duration-500 ${
              voice.recording
                ? "scale-110 text-amber-200 drop-shadow-[0_0_20px_rgba(255,190,60,0.85)]"
                : chat.busy
                  ? "animate-pulse text-amber-100 drop-shadow-[0_0_18px_rgba(255,140,20,0.85)]"
                  : "text-amber-100/90 drop-shadow-[0_0_14px_rgba(255,140,20,0.65)]"
            }`}
          >
            PHENOMEN
          </span>
        </div>

        {/* Center status */}
        <div className="pointer-events-none relative z-10 mt-[46vh] flex flex-col items-center gap-2 px-6 text-center">
          <If condition={voice.recording || chat.busy || !!chat.status}>
            <span className="rounded-full bg-black/40 px-3 py-1 text-[11px] font-medium tracking-[0.22em] uppercase text-white backdrop-blur-md">
              {voice.recording ? "Слушаю…" : chat.status ? chat.status : "Обрабатываю запрос…"}
            </span>
          </If>
          <If condition={chat.busy}>
            <Button className="pointer-events-auto" size="small" danger icon={<StopOutlined />} onClick={chat.stop}>
              Остановить
            </Button>
          </If>
        </div>

        {/* Last dialogue card at bottom */}
        <If condition={!!caption && !voice.recording}>
          <div className="absolute right-8 bottom-8 left-8 z-10 flex justify-center">
            <p
              key={caption}
              className="caption__line m-0 max-w-3xl rounded-2xl bg-black/55 px-5 py-3 text-center text-base leading-snug text-white backdrop-blur-md"
            >
              {caption}
            </p>
          </div>
        </If>
        <If condition={(!!lastUser || !!lastBot) && !voice.recording && !caption}>
          <div className="absolute right-8 bottom-6 left-8 z-10 flex flex-col gap-1 rounded-2xl border border-orange-500/20 bg-panel/65 px-5 py-3.5 backdrop-blur-md">
            <If condition={!!lastUser}>
              <p className="m-0 truncate text-xs text-muted">{lastUser?.text}</p>
            </If>
            <If condition={!!lastBot}>
              <p className="m-0 line-clamp-3 text-sm text-fg">{lastBot?.text}</p>
            </If>
          </div>
        </If>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-bg text-fg">
      <ChatHeader
        busy={chat.busy || voice.recording}
        model={s.settings.model}
        usage={chat.usage}
        pinned={pinned}
        webSearch={webSearch}
        voiceReplies={voiceReplies}
        wakeWord={wake.enabled}
        wakeStatus={wake.status}
        hasMessages={chat.messages.length > 0}
        chats={chat.chats}
        activeChatId={chat.activeChatId}
        onTogglePin={() => setPinned(!pinned)}
        onToggleWebSearch={() => setWebSearch(!webSearch)}
        onToggleVoiceReplies={() => setVoiceReplies(!voiceReplies)}
        onToggleWakeWord={() => wake.setEnabled(!wake.enabled)}
        onEnterHud={() => setShowChat(false)}
        onExport={chat.exportMarkdown}
        onNewChat={chat.newChat}
        onSelectChat={chat.switchChat}
        onDeleteChat={chat.deleteChat}
        onToggleSettings={s.toggle}
      />
      <If condition={s.settings.hasKey}>
        <If condition={s.open}>
          <SettingsPanel
            hasKey={s.settings.hasKey}
            model={s.settings.model}
            proxy={s.settings.proxy}
            error={s.error}
            voiceReplies={voiceReplies}
            wakeWord={wake.enabled}
            jarvisStyle={jarvisStyle}
            wakeStatus={wake.status}
            onToggleVoice={setVoiceReplies}
            onToggleWake={wake.setEnabled}
            onToggleJarvis={setJarvisStyle}
            conversation={conversation}
            onToggleConversation={setConversation}
            onSave={s.save}
            onCancel={s.close}
          />
        </If>
        <div className="relative flex flex-1 flex-col overflow-hidden">
          <ChatList messages={chat.messages} busy={chat.busy} onAnswer={chat.answer} onRetry={chat.retry} onPick={chat.sendText} />
        </div>
        <ChatInput
          busy={chat.busy}
          status={chat.status}
          queueCount={chat.queueCount}
          focusSignal={chat.focusSignal}
          recording={voice.recording}
          micLevel={voice.micLevel}
          onSend={sendTyped}
          onStop={chat.stop}
          onToggleMic={voice.toggleMic}
        />
      </If>
    </div>
  );
};
