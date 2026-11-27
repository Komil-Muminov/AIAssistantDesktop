import { HISTORY_MAX_CONTENTS } from "@/shared/config";
import type { IContent, TPart } from "./model";

const stripPart = (p: TPart): TPart =>
  p?.inlineData ? { text: `[вложение ${p.inlineData?.mimeType ?? ""} — уже не доступно]` } : p;

const isUserText = (c: IContent) => c?.role === "user" && c?.parts?.some((p) => typeof p?.text === "string");

export const compactHistory = (history: IContent[]) => {
  const stripped = history.map((c) => ({ role: c.role, parts: (c.parts ?? []).map(stripPart) }));
  let start = Math.max(0, stripped.length - HISTORY_MAX_CONTENTS);
  while (start < stripped.length && !isUserText(stripped[start])) start++;
  return stripped.slice(start);
};
