import { AgentTexts } from "@/shared/config";

const NETWORK_PATTERN = /error sending request|нет связи|connection|dns|timed out|tcp|network/i;

export const humanizeError = (raw: string) => {
  const msg = raw.replace(/^Error:\s*/, "").trim();
  return NETWORK_PATTERN.test(msg) ? AgentTexts.noConnection : msg;
};

export const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

export const waitOnline = (signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (!isOffline()) return resolve();
    const done = () => {
      window.removeEventListener("online", done);
      signal.removeEventListener("abort", abort);
      resolve();
    };
    const abort = () => {
      window.removeEventListener("online", done);
      reject(new Error(AgentTexts.cancelled));
    };
    window.addEventListener("online", done);
    signal.addEventListener("abort", abort, { once: true });
  });
