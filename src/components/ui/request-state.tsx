import type { ReactNode } from "react";
import { Skeleton } from "./skeleton";

export function RequestState({
  state,
  children,
}: {
  state: "loading" | "empty" | "error";
  children: ReactNode;
}) {
  return (
    <div
      role={state === "error" ? "alert" : "status"}
      className={
        state === "error"
          ? "mb-4 max-w-full rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm [overflow-wrap:anywhere]"
          : "max-w-sm space-y-3 text-sm leading-relaxed"
      }
    >
      {state === "loading" && (
        <Skeleton
          aria-hidden
          className="mx-auto h-2 w-32 bg-current/20 motion-reduce:animate-none"
        />
      )}
      {children}
    </div>
  );
}
