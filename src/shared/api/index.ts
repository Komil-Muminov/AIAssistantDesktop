import { invoke } from "@tauri-apps/api/core";
import { TauriCommands } from "@/shared/config";
import type { ISettings } from "@/shared/model";

interface IRawSettings {
  has_key: boolean;
  model: string;
}

const toSettings = (raw: IRawSettings): ISettings => ({ hasKey: raw?.has_key ?? false, model: raw?.model ?? "" });

export const fetchSettings = async () => toSettings(await invoke<IRawSettings>(TauriCommands.getSettings));

export const verifyKey = (key: string) => invoke<void>(TauriCommands.verifyKey, { key });

export const openUrl = (url: string) => invoke(TauriCommands.runTool, { name: "open_url", args: { url } });

export const loadWakeModel = () => invoke<ArrayBuffer>(TauriCommands.loadWakeModel);

export const saveSettings =async (apiKey: string | null, model: string) =>
  toSettings(await invoke<IRawSettings>(TauriCommands.saveSettings, { apiKey, model }));
