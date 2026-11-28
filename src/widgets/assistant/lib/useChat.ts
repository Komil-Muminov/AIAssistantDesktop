import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { IMessage, TMessageKind } from "@/entities/message";
import { cancelGemini } from "@/shared/api";
import { AgentTexts, REMINDER_EVENT, TOOL_LABELS } from "@/shared/config";
import { Agent, type IUsageInfo, type TPart } from "@/shared/lib/agent";
import { playWakeChime, speak, stopSpeaking } from "@/shared/lib/voice";
import { humanizeError, isOffline, waitOnline } from "./chatErrors";
import {
  deriveTitle,
  exportChatMarkdown,
  makeChatId,
  readAllChats,
  writeAllChats,
  type IChatRecord,
  type IChatSummary,
} from "./chatStorage";

interface IQueuedTask {
  parts: TPart[];
  label: string;
  spoken: boolean;
}

const TRANSCRIPT_RE = /^\[Вы:\s*«?([^\]»\n]+?)»?\]\s*\n*/i;

const splitTranscript = (text: string) => {
  const m = text.match(TRANSCRIPT_RE);
  if (!m) return { transcript: "", body: text };
  return { transcript: m[1].trim(), body: text.slice(m[0].length) };
};

export const useChat = (voiceReplies: boolean, webSearch: boolean) => {
  const agent = useRef(new Agent());
  const resolvers = useRef(new Map<number, (ok: boolean) => void>());
  const nextId = useRef(0);
  const messagesRef = useRef<IMessage[]>([]);
  const chatsRef = useRef<IChatRecord[]>([]);
  const activeIdRef = useRef(makeChatId());
  const busyRef = useRef(false);
  const queueRef = useRef<IQueuedTask[]>([]);
  const failedRef = useRef<{ id: number; task: IQueuedTask } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [messages, setMessagesState] = useState<IMessage[]>([]);
  const [chats, setChats] = useState<IChatSummary[]>([]);
  const [activeChatId, setActiveChatId] = useState(activeIdRef.current);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [usage, setUsage] = useState<IUsageInfo | null>(null);
  const [queueCount, setQueueCount] = useState(0);
  const [focusSignal, setFocusSignal] = useState(0);

  const setMessages = useCallback((update: (prev: IMessage[]) => IMessage[]) => {
    messagesRef.current = update(messagesRef.current);
    setMessagesState(messagesRef.current);
  }, []);

  const push = useCallback(
    (kind: TMessageKind, text: string) => {
      const id = ++nextId.current;
      setMessages((prev) => [...prev, { id, kind, text }]);
      return id;
    },
    [setMessages],
  );

  const setText = useCallback(
    (id: number, text: string) => setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text } : m))),
    [setMessages],
  );

  const syncSummaries = useCallback((list: IChatRecord[]) => {
    setChats(list.map(({ id, title, updatedAt }) => ({ id, title, updatedAt })));
  }, []);

  const persist = useCallback(() => {
    const id = activeIdRef.current;
    const msgs = messagesRef.current;
    const contents = agent.current.snapshot();
    const updated: IChatRecord = {
      id,
      title: deriveTitle(msgs),
      updatedAt: Date.now(),
      messages: msgs,
      contents,
    };
    const rest = chatsRef.current.filter((c) => c.id !== id);
    chatsRef.current = msgs.length > 0 ? [updated, ...rest] : rest.length ? rest : [updated];
    syncSummaries(chatsRef.current);
    void writeAllChats(id, chatsRef.current);
  }, [syncSummaries]);

  useEffect(() => {
    readAllChats().then(({ activeId, chats: saved }) => {
      chatsRef.current = saved;
      activeIdRef.current = activeId;
      setActiveChatId(activeId);
      syncSummaries(saved);
      const current = saved.find((c) => c.id === activeId) ?? saved[0];
      agent.current.load(current?.contents ?? []);
      const msgs = current?.messages ?? [];
      nextId.current = msgs.reduce((max, m) => Math.max(max, m?.id ?? 0), 0);
      setMessages(() => msgs);
    });
  }, [setMessages, syncSummaries]);

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    const offFocus = getCurrentWindow().onFocusChanged(({ payload }) => payload && setFocusSignal((n) => n + 1));
    const offReminder = listen<string>(REMINDER_EVENT, ({ payload }) => {
      push("bot", `⏰ ${payload}`);
      playWakeChime();
      speak(`Напоминаю: ${payload}`);
      persist();
    });
    return () => {
      offFocus.then((off) => off?.());
      offReminder.then((off) => off?.());
    };
  }, [push, persist]);

  const execute = useCallback(
    async (task: IQueuedTask) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus("");
      const userMsgId = push("user", task.label);
      if (isOffline()) push("tool", AgentTexts.waitingOnline);
      const streamed = new Map<number, { id: number; text: string }>();
      let lastStreamed = "";
      try {
        await waitOnline(controller.signal);
        const answer = await agent.current.send(
          task.parts,
          {
            onTool: (name) => {
              setStatus("");
              push("tool", TOOL_LABELS[name] ?? name);
            },
            onStatus: setStatus,
            onUsage: (next) =>
              setUsage((prev) => ({
                model: next.model ?? prev?.model,
                promptTokens: (prev?.promptTokens ?? 0) + next.promptTokens,
                outputTokens: (prev?.outputTokens ?? 0) + next.outputTokens,
                totalTokens: (prev?.totalTokens ?? 0) + next.totalTokens,
              })),
            onText: (step, rawText) => {
              let text = rawText;
              if (task.spoken && step === 0) {
                const { transcript, body } = splitTranscript(rawText);
                if (transcript) {
                  setText(userMsgId, `🎙 «${transcript}»`);
                  text = body;
                } else if (/^\[Вы:/i.test(rawText) && !rawText.includes("]")) {
                  return;
                }
              }
              if (!text) return;
              const entry = streamed.get(step);
              lastStreamed = text;
              if (entry) return setText(entry.id, text);
              streamed.set(step, { id: push("bot", text), text });
            },
            confirm: (question) => new Promise((resolve) => resolvers.current.set(push("confirm", question), resolve)),
          },
          controller.signal,
          webSearch,
        );
        const finalText = task.spoken ? splitTranscript(answer).body || answer : answer;
        if (task.spoken) {
          const { transcript } = splitTranscript(answer);
          if (transcript) setText(userMsgId, `🎙 «${transcript}»`);
        }
        if (finalText !== lastStreamed) push("bot", finalText);
        if (voiceReplies || task.spoken) speak(finalText);
      } catch (e) {
        const msg = humanizeError(String(e));
        if (msg === AgentTexts.cancelled) {
          push("tool", `⏹ ${msg}`);
        } else {
          const id = push("error", `⚠ ${msg}`);
          failedRef.current = { id, task };
          setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, retryable: true } : m)));
        }
      } finally {
        abortRef.current = null;
        setStatus("");
        persist();
      }
    },
    [push, setText, setMessages, persist, voiceReplies, webSearch],
  );

  const run = useCallback(
    async (parts: TPart[], label: string, spoken: boolean) => {
      if (busyRef.current) {
        queueRef.current.push({ parts, label, spoken });
        setQueueCount(queueRef.current.length);
        return;
      }
      busyRef.current = true;
      setBusy(true);
      try {
        let current: IQueuedTask | undefined = { parts, label, spoken };
        while (current) {
          await execute(current);
          current = queueRef.current.shift();
          setQueueCount(queueRef.current.length);
        }
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [execute],
  );

  const retry = useCallback(
    (id: number) => {
      const failed = failedRef.current;
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, retryable: false } : m)));
      if (failed?.id !== id) return;
      failedRef.current = null;
      void run(failed.task.parts, failed.task.label, failed.task.spoken);
    },
    [run, setMessages],
  );

  const stop = useCallback(() => {
    queueRef.current = [];
    setQueueCount(0);
    abortRef.current?.abort();
    resolvers.current.forEach((resolve) => resolve(false));
    resolvers.current.clear();
    stopSpeaking();
    cancelGemini().catch(() => {});
  }, []);

  const sendText = useCallback((text: string) => run([{ text }], text, false), [run]);

  const sendMessage = useCallback(
    (label: string, parts?: TPart[]) => run(parts ?? [{ text: label }], label, false),
    [run],
  );

  const sendAudio = useCallback(
    (wavBase64: string) =>
      run(
        [{ inlineData: { mimeType: "audio/wav", data: wavBase64 } }, { text: AgentTexts.voicePrompt }],
        AgentTexts.voiceMessage,
        true,
      ),
    [run],
  );

  const answer = useCallback(
    (id: number, ok: boolean) => {
      resolvers.current.get(id)?.(ok);
      resolvers.current.delete(id);
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, answered: true, approved: ok } : m)));
    },
    [setMessages],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (resolvers.current.size === 0) return;
      const target = e.target as HTMLElement | null;
      const inInput = target?.tagName === "TEXTAREA" || target?.tagName === "INPUT";
      if (inInput && (target as HTMLTextAreaElement).value) return;
      const pendingId = Array.from(resolvers.current.keys()).pop();
      if (pendingId === undefined) return;
      if (e.key === "Enter" || e.key.toLowerCase() === "y") {
        e.preventDefault();
        answer(pendingId, true);
      } else if (e.key === "Escape" || e.key.toLowerCase() === "n") {
        e.preventDefault();
        answer(pendingId, false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [answer]);

  const notify = useCallback((kind: TMessageKind, text: string) => void push(kind, text), [push]);

  const newChat = useCallback(() => {
    stop();
    if (messagesRef.current.length > 0) persist();
    const id = makeChatId();
    activeIdRef.current = id;
    setActiveChatId(id);
    agent.current.reset();
    setUsage(null);
    setMessages(() => []);
    setFocusSignal((n) => n + 1);
    chatsRef.current = [
      { id, title: "Новый чат", updatedAt: Date.now(), messages: [], contents: [] },
      ...chatsRef.current.filter((c) => c.messages.length > 0),
    ];
    syncSummaries(chatsRef.current);
    void writeAllChats(id, chatsRef.current);
  }, [stop, setMessages, persist, syncSummaries]);

  const switchChat = useCallback(
    (id: string) => {
      if (busyRef.current || id === activeIdRef.current) return;
      const target = chatsRef.current.find((c) => c.id === id);
      if (!target) return;
      activeIdRef.current = id;
      setActiveChatId(id);
      agent.current.load(target.contents);
      setUsage(null);
      nextId.current = target.messages.reduce((max, m) => Math.max(max, m?.id ?? 0), 0);
      setMessages(() => target.messages);
      setFocusSignal((n) => n + 1);
      void writeAllChats(id, chatsRef.current);
    },
    [setMessages],
  );

  const deleteChat = useCallback(
    (id: string) => {
      if (busyRef.current) return;
      const remaining = chatsRef.current.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        const freshId = makeChatId();
        chatsRef.current = [{ id: freshId, title: "Новый чат", updatedAt: Date.now(), messages: [], contents: [] }];
        activeIdRef.current = freshId;
        setActiveChatId(freshId);
        agent.current.reset();
        setUsage(null);
        setMessages(() => []);
      } else {
        chatsRef.current = remaining;
        if (activeIdRef.current === id) {
          const next = remaining[0];
          activeIdRef.current = next.id;
          setActiveChatId(next.id);
          agent.current.load(next.contents);
          setUsage(null);
          nextId.current = next.messages.reduce((max, m) => Math.max(max, m?.id ?? 0), 0);
          setMessages(() => next.messages);
        }
      }
      syncSummaries(chatsRef.current);
      void writeAllChats(activeIdRef.current, chatsRef.current);
    },
    [setMessages, syncSummaries],
  );

  const exportMarkdown = useCallback(() => {
    const md = exportChatMarkdown(messagesRef.current);
    if (!md) return;
    void navigator.clipboard.writeText(md).then(() => {
      push("tool", "📋 Переписка скопирована в Markdown");
    });
  }, [push]);

  return {
    messages,
    chats,
    activeChatId,
    busy,
    status,
    usage,
    queueCount,
    focusSignal,
    sendText,
    sendMessage,
    sendAudio,
    answer,
    retry,
    notify,
    newChat,
    switchChat,
    deleteChat,
    exportMarkdown,
    stop,
  };
};
