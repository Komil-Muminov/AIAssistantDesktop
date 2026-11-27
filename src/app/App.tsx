import { lazy, Suspense } from "react";
import { ConfigProvider, Spin, theme } from "antd";
import { ErrorBoundary } from "react-error-boundary";
import { ACCENT_COLOR } from "@/shared/config";

const ChatPage = lazy(() => import("@/pages/chat/ui"));

const Fallback = () => (
  <div className="flex h-screen items-center justify-center p-6 text-center text-danger">
    Что-то сломалось. Перезапусти Феномен.
  </div>
);

export const App = () => (
  <ConfigProvider
    theme={{
      algorithm: theme.darkAlgorithm,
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
