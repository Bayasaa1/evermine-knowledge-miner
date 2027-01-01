import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CALLBACK_PATH, finishGoogleOAuth } from "@/lib/google-oauth";
import { pickCopy, useLang } from "@/lib/i18n";

// A non-nested route keeps the sign-in page and its onboarding effects unmounted.
export const Route = createFileRoute("/auth_/callback")({
  headers: () => ({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: GoogleCallback,
});

const copy = {
  en: {
    pending: "Signing you in…",
    cancelled: "Google sign-in was cancelled.",
    failed: "Could not complete sign-in. Please try again in the same browser.",
    retry: "Back to sign in",
  },
  mn: {
    pending: "Нэвтэрч байна…",
    cancelled: "Google нэвтрэлтийг цуцаллаа.",
    failed: "Нэвтэрч чадсангүй. Энэ хөтөч дээрээ дахин оролдоно уу.",
    retry: "Нэвтрэх хуудас руу буцах",
  },
  ko: {
    pending: "로그인 중…",
    cancelled: "Google 로그인이 취소되었습니다.",
    failed: "로그인할 수 없습니다. 같은 브라우저에서 다시 시도해 주세요.",
    retry: "로그인으로 돌아가기",
  },
};

function GoogleCallback() {
  const { lang } = useLang();
  const text = pickCopy(copy, lang);
  const [status, setStatus] = useState<"pending" | "failed" | "cancelled">("pending");
  const drive = useRef(false);
  const exchange = useRef<ReturnType<typeof finishGoogleOAuth> | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("drive")) {
      if (!drive.current) {
        drive.current = true;
        void import("@/lib/drive-consent")
          .then(({ finishDrive }) => finishDrive(url))
          .catch(() => window.location.replace("/settings?panel=connectors"));
      }
      return;
    }
    let active = true;
    // Reuse the single-use exchange across Strict Mode effect replays.
    exchange.current ??= finishGoogleOAuth(supabase.auth, new URL(window.location.href));
    void exchange.current.then((result) => {
      if (!active) return;
      if (result === "success") {
        window.location.replace("/");
        return;
      }
      window.history.replaceState(window.history.state, "", CALLBACK_PATH);
      setStatus(result);
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
      {status === "pending" && <Loader2 aria-hidden className="mx-auto size-6 animate-spin" />}
      <p role="status">{text[status]}</p>
      {status !== "pending" && (
        <Link replace to="/auth" className="py-3 font-medium underline">
          {text.retry}
        </Link>
      )}
    </main>
  );
}
