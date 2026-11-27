import { Channel, invoke } from "@tauri-apps/api/core";
import { TauriCommands } from "@/shared/config";
import type { IUsageInfo, TPart } from "./model";

const isPlainText = (p: TPart) => typeof p?.text === "string" && !p?.functionCall;

const mergePart = (parts: TPart[], p: TPart) => {
  const last = parts[parts.length - 1];
  const joinable = last && isPlainText(last) && isPlainText(p) && !!last.thought === !!p.thought && !last.thoughtSignature;
  if (!joinable) return void parts.push({ ...p });
  last.text += p.text;
  if (p.thoughtSignature) last.thoughtSignature = p.thoughtSignature;
};

export const visibleText = (parts: TPart[]) =>
  parts
    .filter((p) => typeof p?.text === "string" && !p?.thought)
    .map((p) => p.text)
    .join("")
    .trim();

export const streamGenerate = async (
  body: object,
  onText: (text: string) => void,
  onStatus?: (status: string) => void,
  onUsage?: (usage: IUsageInfo) => void,
) => {
  const parts: TPart[] = [];
  let reason: string | undefined;
  let streamError: string | undefined;
  let model: string | undefined;
  let usage: IUsageInfo | undefined;
  const channel = new Channel<TPart>();
  channel.onmessage = (chunk) => {
    if (typeof chunk?.model === "string") {
      model = chunk.model;
      return;
    }
    if (typeof chunk?.status === "string") {
      onStatus?.(chunk.status);
      return;
    }
    if (chunk?.error?.message) {
      streamError = chunk.error.message;
      return;
    }
    if (chunk?.modelVersion && !model) model = chunk.modelVersion;
    if (chunk?.usageMetadata) {
      const u = chunk.usageMetadata;
      usage = {
        model,
        promptTokens: u.promptTokenCount ?? 0,
        outputTokens: u.candidatesTokenCount ?? 0,
        totalTokens: u.totalTokenCount ?? 0,
      };
    }
    const cand = chunk?.candidates?.[0];
    reason = chunk?.promptFeedback?.blockReason ?? cand?.finishReason ?? reason;
    (cand?.content?.parts ?? []).forEach((p: TPart) => mergePart(parts, p));
    const text = visibleText(parts);
    if (text) onText(text);
  };
  await invoke(TauriCommands.geminiStream, { body, onChunk: channel });
  if (streamError && !parts.length) throw new Error(streamError);
  if (usage) onUsage?.(usage);
  return { parts, reason };
};
