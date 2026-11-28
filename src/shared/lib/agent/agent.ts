import { invoke } from "@tauri-apps/api/core";
import { prepareArgs } from "./args";
import { AGENT_MAX_STEPS, AGENT_STEP_DELAY_MS, AgentTexts, HISTORY_MAX_CONTENTS, TauriCommands } from "@/shared/config";
import { confirmationFor } from "./confirm";
import { compactHistory } from "./history";
import { buildSystemPrompt } from "./prompt";
import { streamGenerate, visibleText } from "./stream";
import { TOOL_DECLARATIONS } from "./tools";
import type { IAgentHooks, IContent, TPart } from "./model";

const sleepWithSignal = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new Error(AgentTexts.cancelled));
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error(AgentTexts.cancelled));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

const runCall = async (fc: TPart, hooks: IAgentHooks) => {
  const args = prepareArgs(fc?.name, fc?.args ?? {});
  const question = confirmationFor(fc?.name, args);
  const allowed = question ? await hooks.confirm(question) : true;
  if (!allowed) return { response: { error: AgentTexts.declined }, extra: [] };
  hooks.onTool(fc?.name);
  try {
    const raw = await invoke<TPart>(TauriCommands.runTool, { name: fc?.name, args });
    const { inline_base64: data, inline_mime: mimeType, inline_parts: parts, ...result } = raw ?? {};
    const many: TPart[] = Array.isArray(parts)
      ? parts.map((p: { mime: string; data: string }) => ({ inlineData: { mimeType: p?.mime, data: p?.data } }))
      : [];
    const extra = data ? [{ inlineData: { mimeType, data } }, ...many] : many;
    return { response: { result: extra.length ? { ...result, attachment: "файлы приложены ниже" } : result }, extra };
  } catch (e) {
    return { response: { error: String(e) }, extra: [] };
  }
};

export class Agent {
  private history: IContent[] = [];

  reset = () => {
    this.history = [];
  };

  load = (contents: IContent[]) => {
    this.history = Array.isArray(contents) ? contents : [];
  };

  snapshot = () => compactHistory(this.history);

  private request = async (
    hooks: IAgentHooks,
    step: number,
    systemInstruction: string,
    signal?: AbortSignal,
    googleSearch?: boolean,
  ) => {
    if (signal?.aborted) throw new Error(AgentTexts.cancelled);
    const body = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: this.history,
      tools: [googleSearch ? { googleSearch: {} } : { functionDeclarations: TOOL_DECLARATIONS }],
    };
    const { parts, reason } = await streamGenerate(
      body,
      (text) => {
        hooks.onStatus?.("");
        hooks.onText(step, text);
      },
      hooks.onStatus,
      hooks.onUsage,
    );
    if (!parts.length) throw new Error(`Gemini не ответил (${reason ?? "пустой ответ"}).`);
    this.history.push({ role: "model", parts });
    return parts;
  };

  private step = async (
    hooks: IAgentHooks,
    step: number,
    systemInstruction: string,
    signal?: AbortSignal,
    googleSearch?: boolean,
  ) => {
    const parts = await this.request(hooks, step, systemInstruction, signal, googleSearch);
    const calls = parts.filter((p) => p?.functionCall).map((p) => p.functionCall);
    if (!calls.length) return visibleText(parts) || AgentTexts.done;
    const responses: TPart[] = [];
    const extras: TPart[] = [];
    for (const fc of calls) {
      if (signal?.aborted) throw new Error(AgentTexts.cancelled);
      const { response, extra } = await runCall(fc, hooks);
      responses.push({ functionResponse: { name: fc?.name, ...(fc?.id ? { id: fc.id } : {}), response } });
      extras.push(...extra);
    }
    this.history.push({ role: "user", parts: [...responses, ...extras] });
    return null;
  };

  send = async (parts: TPart[], hooks: IAgentHooks, signal?: AbortSignal, googleSearch?: boolean) => {
    if (this.history.length > HISTORY_MAX_CONTENTS) {
      this.history = compactHistory(this.history);
    }
    const checkpoint = this.history.length;
    this.history.push({ role: "user", parts });
    try {
      const systemInstruction = await buildSystemPrompt();
      for (let i = 0; i < AGENT_MAX_STEPS; i++) {
        if (i > 0) await sleepWithSignal(AGENT_STEP_DELAY_MS, signal);
        const answer = await this.step(hooks, i, systemInstruction, signal, googleSearch);
        if (answer !== null) return answer;
      }
      return AgentTexts.tooLong;
    } catch (e) {
      if (this.history.length <= checkpoint + 1) {
        this.history.length = checkpoint;
      } else if (this.history[this.history.length - 1]?.role === "user") {
        this.history.push({ role: "model", parts: [{ text: "[Выполнение прервано ошибкой]" }] });
      }
      throw e;
    }
  };
}
