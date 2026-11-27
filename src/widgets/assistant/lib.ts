import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { IMessage, TMessageKind } from "@/entities/message";
import { fetchSettings, saveSettings } from "@/shared/api";
import { AgentTexts, DEFAULT_MODEL, TOOL_LABELS } from "@/shared/config";
import { Agent } from "@/shared/lib/agent";
import type { ISettings } from "@/shared/model";

export const useAssistant = () => {
  const agent = useRef(new Agent());
  const resolvers = useRef(new Map<number, (ok: boolean) => void>());
  const nextId = useRef(0);
  const [messages, setMessages] = useState<IMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<ISettings>({ hasKey: false, model: DEFAULT_MODEL });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [focusSignal, setFocusSignal] = useState(0);

  useEffect(() => {
    fetchSettings()
      .then((s) => {
        setSettings(s);
        setSettingsOpen(!s?.hasKey);
      })
      .catch((e) => setSettingsError(String(e)));
  }, []);

  useEffect(() => {
    const unlisten = getCurrentWindow().onFocusChanged(({ payload }) => payload && setFocusSignal((n) => n + 1));
    return () => {
      unlisten.then((off) => off?.());
    };
  }, []);

  const push = useCallback((kind: TMessageKind, text: string) => {
    const id = ++nextId.current;
    setMessages((prev) => [...prev, { id, kind, text }]);
    return id;
  }, []);

  const send = useCallback(
    async (text: string) => {
      if (busy) return;
      if (!settings.hasKey) return setSettingsOpen(true);
      setBusy(true);
      push("user", text);
      try {
        const answer = await agent.current.send(text, {
          onTool: (name) => push("tool", TOOL_LABELS[name] ?? name),
          confirm: (question) => new Promise((resolve) => resolvers.current.set(push("confirm", question), resolve)),
        });
        push("bot", answer);
      } catch (e) {
        push("error", `⚠ ${String(e).replace(/^Error:\s*/, "")}`);
      } finally {
        setBusy(false);
      }
    },
    [busy, settings.hasKey, push],
  );

  const answer = useCallback((id: number, ok: boolean) => {
    resolvers.current.get(id)?.(ok);
    resolvers.current.delete(id);
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, answered: true, approved: ok } : m)));
  }, []);

  const newChat = useCallback(() => {
    agent.current.reset();
    setMessages([]);
    setFocusSignal((n) => n + 1);
  }, []);

  const save = useCallback(async (apiKey: string | null, model: string) => {
    setSettingsError("");
    try {
      const s = await saveSettings(apiKey, model);
      setSettings(s);
      setSettingsOpen(!s?.hasKey);
      if (!s?.hasKey) setSettingsError(AgentTexts.noKey);
    } catch (e) {
      setSettingsError(String(e));
    }
  }, []);

  const toggleSettings = useCallback(() => setSettingsOpen((v) => !v), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  return {
    messages,
    busy,
    settings,
    settingsOpen,
    settingsError,
    focusSignal,
    send,
    answer,
    newChat,
    save,
    toggleSettings,
    closeSettings,
  };
};

export const useEscapeToHide = (settingsOpen: boolean, hasKey: boolean, closeSettings: () => void) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (settingsOpen && hasKey) return closeSettings();
      if (!settingsOpen) getCurrentWindow().hide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settingsOpen, hasKey, closeSettings]);
};
