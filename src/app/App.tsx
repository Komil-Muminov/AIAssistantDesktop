import { lazy, Suspense, useEffect, useState } from "react";
import { ConfigProvider, Spin, theme } from "antd";
import { ErrorBoundary } from "react-error-boundary";
import { ACCENT_COLOR, PrefKeys } from "@/shared/config";

const ChatPage = lazy(() => import("@/pages/chat/ui"));

export type TThemeMode = "dark" | "light" | "system";

const readThemeMode = (): TThemeMode => {
  const val = localStorage.getItem(PrefKeys.theme);
  return val === "light" || val === "system" ? val : "dark";
};

const resolveDark = (mode: TThemeMode) =>
  mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

const Fallback = ({ error }: { error: unknown }) => (
  <div className="flex h-screen flex-col items-center justify-center gap-2 p-6 text-center text-danger">
    <div>Что-то сломалось. Перезапусти Феномен.</div>
    <pre className="max-w-full overflow-auto text-xs text-muted whitespace-pre-wrap">
      {error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error)}
    </pre>
  </div>
);

export const App = () => {
  const [mode, setMode] = useState<TThemeMode>(readThemeMode);
  const [isDark, setIsDark] = useState(() => resolveDark(readThemeMode()));

  useEffect(() => {
    const apply = () => {
      const m = readThemeMode();
      setMode(m);
      const dark = resolveDark(m);
      setIsDark(dark);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    window.addEventListener("phenomen-theme-change", apply);
    return () => {
      mq.removeEventListener("change", apply);
      window.removeEventListener("phenomen-theme-change", apply);
    };
  }, [mode]);

  return (
    <ConfigProvider
      theme={{
        algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: { colorPrimary: ACCENT_COLOR, fontFamily: '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif' },
      }}
    >
      <ErrorBoundary FallbackComponent={Fallback}>
        <Suspense fallback={<Spin fullscreen />}>
          <ChatPage />
        </Suspense>
      </ErrorBoundary>
    </ConfigProvider>
  );
};
