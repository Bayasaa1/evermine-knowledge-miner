import { COPY } from "./chat-mode-copy";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { pickCopy, useLang } from "@/lib/i18n";

const AgentRunner = lazy(() =>
  import("@/components/agent-runner").then((m) => ({ default: m.AgentRunner })),
);

export function ChatModes({
  children,
  operatorMindId,
  enabled = true,
}: {
  children: ReactNode;
  operatorMindId: string;
  enabled?: boolean;
}) {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const [mode, setMode] = useState<"chat" | "agent">("chat");
  const active = enabled && mode === "agent";
  return (
    <>
      {enabled && (
        <div className="flex shrink-0 gap-1 border-b border-border p-1 text-xs font-medium">
          {(["chat", "agent"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
              className="min-w-0 flex-1 rounded-lg px-2 py-2 text-muted-foreground hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {t[key]}
            </button>
          ))}
        </div>
      )}
      <div className={active ? "hidden" : "contents"}>{children}</div>
      {active && (
        <section aria-label={t.agent} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 px-4 pt-2">
            <p className="text-xs text-muted-foreground">{t.private}</p>
          </div>
          <Suspense
            fallback={
              <p role="status" className="p-4 text-sm">
                {t.loading}
              </p>
            }
          >
            <AgentRunner operatorMindId={operatorMindId} />
          </Suspense>
        </section>
      )}
    </>
  );
}
