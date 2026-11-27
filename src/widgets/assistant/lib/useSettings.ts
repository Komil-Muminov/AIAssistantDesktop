import { useCallback, useEffect, useState } from "react";
import { fetchSettings, openUrl, saveSettings, verifyKey } from "@/shared/api";
import { AI_STUDIO_URL, AgentTexts, DEFAULT_MODEL } from "@/shared/config";
import type { ISettings } from "@/shared/model";

const errorText = (e: unknown) => String(e).replace(/^Error:\s*/, "");

export const useSettings = () => {
  const [settings, setSettings] = useState<ISettings>({ hasKey: false, model: DEFAULT_MODEL, proxy: "" });
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    fetchSettings()
      .then(setSettings)
      .catch((e) => setError(errorText(e)))
      .finally(() => setLoaded(true));
  }, []);

  const save = useCallback(async (apiKey: string | null, model: string, proxy: string) => {
    setError("");
    try {
      const s = await saveSettings(apiKey, model, proxy);
      setSettings(s);
      setOpen(!s?.hasKey);
      if (!s?.hasKey) setError(AgentTexts.noKey);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  const connect = useCallback(
    async (key: string) => {
      setError("");
      setChecking(true);
      try {
        await verifyKey(key);
        setSettings(await saveSettings(key, settings.model));
      } catch (e) {
        setError(errorText(e));
      } finally {
        setChecking(false);
      }
    },
    [settings.model],
  );

  const openStudio = useCallback(() => {
    openUrl(AI_STUDIO_URL).catch((e) => setError(errorText(e)));
  }, []);

  const toggle = useCallback(() => setOpen((v) => !v), []);
  const close = useCallback(() => setOpen(false), []);

  return { settings, loaded, open, error, checking, save, connect, openStudio, toggle, close };
};
