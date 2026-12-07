import { lazy, Suspense, useEffect, useState } from "react";
import { ARCHITECT_OPEN_EVENT } from "@/components/architect-launcher";

const DiagnosticChat = lazy(() => import("@/components/diagnostic-chat").then((m) => ({ default: m.DiagnosticChat })));

export function DiagnosticChatHost() {
  const [opened, setOpened] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);
  useEffect(() => {
    const onOpen = (event: Event) => {
      setProjectId((event as CustomEvent<{ projectId: string | null }>).detail?.projectId ?? null);
      setOpened(true);
    };
    window.addEventListener(ARCHITECT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ARCHITECT_OPEN_EVENT, onOpen);
  }, []);
  if (!opened) return null;
  return <Suspense fallback={null}><DiagnosticChat initialOpen initialProjectId={projectId} /></Suspense>;
}