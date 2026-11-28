import { useEffect, useState } from "react";
import { Button, Input } from "antd";
import { GoogleOutlined } from "@ant-design/icons";
import { connectGoogle, disconnectGoogle, googleStatus, openUrl } from "@/shared/api";
import { GOOGLE_CONSOLE_URL } from "@/shared/config";
import { If } from "@/shared/ui";

export const GoogleConnect = () => {
  const [connected, setConnected] = useState(false);
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    googleStatus()
      .then(setConnected)
      .catch(() => setConnected(false));
  }, []);

  const connect = () => {
    setBusy(true);
    setError("");
    connectGoogle(clientId, secret)
      .then(() => setConnected(true))
      .catch((e) => setError(String(e).replace(/^Error:\s*/, "")))
      .finally(() => setBusy(false));
  };

  const disconnect = () => {
    void disconnectGoogle().then(() => setConnected(false));
  };

  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted">
      <span className="text-sm text-fg">Gmail и Google Календарь {connected ? "· подключены ✓" : ""}</span>
      <If condition={connected}>
        <Button size="small" onClick={disconnect}>
          Отключить Google
        </Button>
      </If>
      <If condition={!connected}>
        <span>
          Нужен свой OAuth-клиент типа «Desktop app» в Google Cloud с включёнными Gmail API и Calendar API.{" "}
          <Button type="link" size="small" className="p-0!" onClick={() => void openUrl(GOOGLE_CONSOLE_URL)}>
            Открыть консоль
          </Button>
        </span>
        <Input size="small" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="Client ID" />
        <Input.Password size="small" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Client secret" />
        <Button size="small" icon={<GoogleOutlined />} loading={busy} disabled={!clientId.trim() || !secret.trim()} onClick={connect}>
          Подключить Google
        </Button>
        <If condition={!!error}>
          <span className="text-red-400">⚠ {error}</span>
        </If>
      </If>
    </div>
  );
};
