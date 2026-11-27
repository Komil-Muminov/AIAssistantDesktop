import { invoke } from "@tauri-apps/api/core";
import { AGENT_MAX_STEPS, AgentTexts, TauriCommands } from "@/shared/config";
import { confirmationFor } from "./confirm";
import { buildSystemPrompt } from "./prompt";
import { TOOL_DECLARATIONS } from "./tools";
import type { IAgentHooks, IContent, TPart } from "./model";

const extractText = (parts: TPart[]) =>
  parts
    .filter((p) => typeof p?.text === "string" && !p?.thought)
    .map((p) => p.text)
    .join("")
    .trim();

const runCall = async (fc: TPart, hooks: IAgentHooks) => {
  const args = fc?.args ?? {};
  const question = confirmationFor(fc?.name, args);
  const allowed = question ? await hooks.confirm(question) : true;
  if (!allowed) return { response: { error: AgentTexts.declined }, extra: [] };
  hooks.onTool(fc?.name);
  try {
    const { image_jpeg_base64: image, ...result } = await invoke<TPart>(TauriCommands.runTool, { name: fc?.name, args });
    const extra = image ? [{ inlineData: { mimeType: "image/jpeg", data: image } }] : [];
    return { response: { result: image ? { screenshot: "прикреплён ниже" } : result }, extra };
  } catch (e) {
    return { response: { error: String(e) }, extra: [] };
  }
};

export class Agent {
  private history: IContent[] = [];

  reset = () => {
    this.history = [];
  };

  private request = async () => {
    const res = await invoke<any>(TauriCommands.geminiGenerate, {
      body: {
        systemInstruction: { parts: [{ text: await buildSystemPrompt() }] },
        contents: this.history,
        tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
      },
    });
    const cand = res?.candidates?.[0];
    const parts: TPart[] | undefined = cand?.content?.parts;
    if (!parts?.length) {
      const reason = res?.promptFeedback?.blockReason ?? cand?.finishReason ?? "пустой ответ";
      throw new Error(`Gemini не ответил (${reason}).`);
    }
    this.history.push({ role: "model", parts });
    return parts;
  };

  private step = async (hooks: IAgentHooks) => {
    const parts = await this.request();
    const calls = parts.filter((p) => p?.functionCall).map((p) => p.functionCall);
    if (!calls.length) return extractText(parts) || AgentTexts.done;
    const responses: TPart[] = [];
    const extras: TPart[] = [];
    for (const fc of calls) {
      const { response, extra } = await runCall(fc, hooks);
      responses.push({ functionResponse: { name: fc?.name, ...(fc?.id ? { id: fc.id } : {}), response } });
      extras.push(...extra);
    }
    this.history.push({ role: "user", parts: [...responses, ...extras] });
    return null;
  };

  send = async (parts: TPart[], hooks: IAgentHooks) => {
    const checkpoint = this.history.length;
    this.history.push({ role: "user", parts });
    try {
      for (let i = 0; i < AGENT_MAX_STEPS; i++) {
        const answer = await this.step(hooks);
        if (answer !== null) return answer;
      }
      return AgentTexts.tooLong;
    } catch (e) {
      this.history.length = checkpoint;
      throw e;
    }
  };
}
