import type { IMessage } from "@/entities/message";
import { loadStore, saveStore } from "@/shared/api";
import { HISTORY_MAX_MESSAGES, StoreNames } from "@/shared/config";
import type { IContent } from "@/shared/lib/agent";

export interface IChatRecord {
  id: string;
  title: string;
  updatedAt: number;
  messages: IMessage[];
  contents: IContent[];
}

export interface IChatSummary {
  id: string;
  title: string;
  updatedAt: number;
}

interface IStoredHistory {
  activeId?: string;
  chats?: IChatRecord[];
  messages?: IMessage[];
  contents?: IContent[];
}

const MAX_CHATS = 20;

const settle = (m: IMessage): IMessage => (m.kind === "confirm" && !m.answered ? { ...m, answered: true, approved: false } : m);

export const makeChatId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const deriveTitle = (messages: IMessage[]) => {
  const first = messages.find((m) => m.kind === "user")?.text?.trim();
  if (!first) return "Новый чат";
  return first.length > 36 ? `${first.slice(0, 36)}…` : first;
};

export const readAllChats = async (): Promise<{ activeId: string; chats: IChatRecord[] }> => {
  const stored = await loadStore<IStoredHistory>(StoreNames.history).catch(() => null);
  if (Array.isArray(stored?.chats) && stored.chats.length > 0) {
    const chats = stored.chats.map((c) => ({
      id: c.id || makeChatId(),
      title: c.title || deriveTitle(c.messages ?? []),
      updatedAt: c.updatedAt || Date.now(),
      messages: Array.isArray(c.messages) ? c.messages.map(settle) : [],
      contents: Array.isArray(c.contents) ? c.contents : [],
    }));
    const activeId = stored.activeId && chats.some((c) => c.id === stored.activeId) ? stored.activeId : chats[0].id;
    return { activeId, chats };
  }
  const legacyMessages = Array.isArray(stored?.messages) ? stored.messages.map(settle) : [];
  const legacyContents = Array.isArray(stored?.contents) ? stored.contents : [];
  const id = makeChatId();
  return {
    activeId: id,
    chats: [
      {
        id,
        title: deriveTitle(legacyMessages),
        updatedAt: Date.now(),
        messages: legacyMessages,
        contents: legacyContents,
      },
    ],
  };
};

export const writeAllChats = (activeId: string, chats: IChatRecord[]) => {
  const trimmed = chats.slice(0, MAX_CHATS).map((c) => ({
    ...c,
    messages: c.messages.slice(-HISTORY_MAX_MESSAGES).map(settle),
  }));
  return saveStore(StoreNames.history, { activeId, chats: trimmed }).catch(() => undefined);
};

export const exportChatMarkdown = (messages: IMessage[]) =>
  messages
    .filter((m) => m.kind === "user" || m.kind === "bot")
    .map((m) => `### ${m.kind === "user" ? "Вы" : "Феномен"}\n\n${m.text}`)
    .join("\n\n---\n\n");
