import type { TMessageKind } from "@/entities/message";

const BUBBLE = "max-w-[88%] rounded-2xl px-3.5 py-2.5 break-words";

export const BUBBLE_CLASS: Record<TMessageKind, string> = {
  user: `${BUBBLE} self-end rounded-br-sm bg-accent`,
  bot: `${BUBBLE} self-start rounded-bl-sm bg-panel-2`,
  error: `${BUBBLE} self-start border border-danger/40 bg-danger/10 text-red-200`,
  tool: "self-start pl-1 text-xs text-muted",
  confirm: `${BUBBLE} self-start border border-accent bg-panel`,
};
