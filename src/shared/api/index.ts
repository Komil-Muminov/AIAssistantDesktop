import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_MODEL, TauriCommands } from "@/shared/config";
import type { ISettings } from "@/shared/model";

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

interface IRawSettings {
  has_key: boolean;
  model: string;
  proxy?: string;
}

const toSettings = (raw: IRawSettings): ISettings => ({
  hasKey: raw?.has_key ?? false,
  model: raw?.model ?? "",
  proxy: raw?.proxy ?? "",
});

export const fetchSettings = async (): Promise<ISettings> =>
  isTauri()
    ? toSettings(await invoke<IRawSettings>(TauriCommands.getSettings))
    : { hasKey: false, model: DEFAULT_MODEL, proxy: "" };

export const verifyKey = (key: string) => invoke<void>(TauriCommands.verifyKey, { key });

export const openUrl = (url: string) => invoke(TauriCommands.runTool, { name: "open_url", args: { url } });

export const loadStore = async <T,>(name: string): Promise<T | null> =>
  isTauri() ? invoke<T | null>(TauriCommands.storeGet, { name }) : null;

export const saveStore = async (name: string, value: unknown): Promise<void> =>
  isTauri() ? invoke<void>(TauriCommands.storeSet, { name, value }) : undefined;

export const loadWakeModel = () => invoke<ArrayBuffer>(TauriCommands.loadWakeModel);

export const saveSettings = async (apiKey: string | null, model: string, proxy?: string) =>
  toSettings(await invoke<IRawSettings>(TauriCommands.saveSettings, { apiKey, model, proxy }));

export const getAutostart = async () => (isTauri() ? invoke<boolean>(TauriCommands.getAutostart) : false);

export const setAutostart = (enabled: boolean) => invoke<boolean>(TauriCommands.setAutostart, { enabled });

export const cancelGemini = () => invoke<void>(TauriCommands.geminiCancel);

export const transcribeAudio = (audio: string) => invoke<string>(TauriCommands.transcribeAudio, { audio });

export const pasteText = (text: string) => invoke<void>(TauriCommands.pasteText, { text });

export const connectGoogle = (clientId: string, clientSecret: string) =>
  invoke<void>(TauriCommands.googleConnect, { clientId, clientSecret });

export const googleStatus = async () => (isTauri() ? invoke<boolean>(TauriCommands.googleStatus) : false);

export const disconnectGoogle = () => invoke<void>(TauriCommands.googleDisconnect);
