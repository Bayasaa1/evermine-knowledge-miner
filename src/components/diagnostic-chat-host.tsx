import { lazy, Suspense, useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ARCHITECT_OPEN_EVENT } from "@/components/architect-launcher";
import { getCapturedErrors, subscribeCapturedErrors } from "@/lib/error-capture";
import { useLang } from "@/lib/i18n";

const DiagnosticChat = lazy(() => import("@/components/diagnostic-chat").then((m) => ({ default: m.DiagnosticChat })));

export function DiagnosticChatHost() {
  const { t } = useLang();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [opened, setOpened] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [unseen, setUnseen] = useState(0);
  useEffect(() => {
    const onOpen = (event: Event) => {
      setProjectId((event as CustomEvent<{ projectId: string | null }>).detail?.projectId ?? null);
      setOpened(true);
    };
    window.addEventListener(ARCHITECT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ARCHITECT_OPEN_EVENT, onOpen);
  }, []);
  useEffect(() => subscribeCapturedErrors(() => setUnseen(getCapturedErrors().length)), []);
  if (opened) return <Suspense fallback={null}><DiagnosticChat initialOpen initialProjectId={projectId} /></Suspense>;
  if (pathname === "/") return null;
  return (
    <Button size="icon" aria-label={t("botFab")} onClick={() => setOpened(true)}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] left-4 z-40 h-12 w-12 rounded-full shadow-lg">
      <Bot className="h-5 w-5" />
      {unseen > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-destructive px-1 text-[10px] text-destructive-foreground">{unseen > 9 ? "9+" : unseen}</span>}
    </Button>
  );
}