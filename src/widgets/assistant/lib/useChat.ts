import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { IMessage, TMessageKind } from "@/entities/message";
import { AgentTexts, TOOL_LABELS } from "@/shared/config";
import { Agent, type TPart } from "@/shared/lib/agent";
import { speak } from "@/shared/lib/voice";

export const useChat = (voiceReplies: boolean) => {
  const agent = useRef(new Agent());
  const resolvers = useRef(new Map<number, (ok: boolean) => void>());
  const nextId = useRef(0);
  const [messages, setMessages] = useState<IMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);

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

  const run = useCallback(
    async (parts: TPart[], label: string, spoken: boolean) => {
      if (busy) return;
      setBusy(true);
      push("user", label);
      try {
        const answer = await agent.current.send(parts, {
          onTool: (name) => push("tool", TOOL_LABELS[name] ?? name),
          confirm: (question) => new Promise((resolve) => resolvers.current.set(push("confirm", question), resolve)),
        });
        push("bot", answer);
        if (voiceReplies || spoken) speak(answer);
      } catch (e) {
        push("error", `⚠ ${String(e).replace(/^Error:\s*/, "")}`);
      } finally {
        setBusy(false);
      }
    },
    [busy, push, voiceReplies],
  );

  const sendText = useCallback((text: string) => run([{ text }], text, false), [run]);

  const sendAudio = useCallback(
    (wavBase64: string) =>
      run(
        [{ inlineData: { mimeType: "audio/wav", data: wavBase64 } }, { text: AgentTexts.voicePrompt }],
        AgentTexts.voiceMessage,
        true,
      ),
    [run],
  );

  const answer = useCallback((id: number, ok: boolean) => {
    resolvers.current.get(id)?.(ok);
    resolvers.current.delete(id);
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, answered: true, approved: ok } : m)));
  }, []);

  const notify = useCallback((kind: TMessageKind, text: string) => void push(kind, text), [push]);

  const newChat = useCallback(() => {
    agent.current.reset();
    setMessages([]);
    setFocusSignal((n) => n + 1);
  }, []);

  return { messages, busy, focusSignal, sendText, sendAudio, answer, notify, newChat };
};
