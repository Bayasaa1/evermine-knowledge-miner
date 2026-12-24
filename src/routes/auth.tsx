import { startGoogleOAuth } from "@/lib/google-oauth";
import { RequestState } from "@/components/ui/request-state";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { Loader2, Mail, Sparkles, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

import { supabaseErrorMessage } from "@/integrations/supabase/display-error";
import { supabase } from "@/integrations/supabase/client";
import { buildOAuthRedirectUrl, sanitizeNext } from "@/auth-mode";
import { useAuth } from "@/hooks/use-auth";
import { loadFeedInterests, saveFeedInterests } from "@/lib/viewer-brain.functions";
import { writeLocalInterests } from "@/lib/feed-interests";
import { pickCopy, useLang } from "@/lib/i18n";

const AUTH_COPY = {
  en: {
    back: "Back to Evermind",
    heading: "Evermind — Sign In",
    tagline: "A life becomes a mind.",
    magicSent: "Magic link sent",
    confirmEmail: "Confirm your email",
    sentBodyBefore: "We sent a link to",
    sentBodyAfter: ". Open it on this device to reach your Mind Vaults.",
    differentEmail: "Use a different email",
    google: "Continue with Google",
    googleUnavailable: "Google sign-in is currently unavailable. Please use email.",
    apple: "Continue with Apple",
    or: "or",
    yourName: "Your name",
    emailPlaceholder: "you@example.com",
    passwordPlaceholder: "Password",
    submitMagic: "Email me a magic link",
    submitSignup: "Create account",
    submitSignin: "Sign in",
    hasAccount: "I already have an account",
    createAccount: "Create an account",
    usePassword: "Use a password",
    useMagic: "Use a magic link",
    footer: "Your Mind Vaults, Core Brains and chat history stay private to your account. Raw videos never leave your device.",
    errProvider: (name: string) => `Could not continue with ${name}`,
    errSignin: "Sign-in failed",
    errAuth: "Authentication failed",
    magicToast: "Magic link sent",
    magicToastDesc: "Check your inbox to finish signing in.",
    confirmToast: "Almost there",
    confirmToastDesc: "Confirm your email to activate the account.",
  },
  mn: {
    back: "Evermind руу буцах",
    heading: "Evermind — Нэвтрэх",
    tagline: "Амьдрал оюун болно.",
    magicSent: "Нэвтрэх холбоос илгээгдлээ",
    confirmEmail: "Имэйлээ баталгаажуулна уу",
    sentBodyBefore: "Бид",
    sentBodyAfter: " хаяг руу холбоос илгээлээ. Mind Vault руугаа орохын тулд энэ төхөөрөмж дээрээ нээнэ үү.",
    differentEmail: "Өөр имэйл ашиглах",
    google: "Google-ээр үргэлжлүүлэх",
    googleUnavailable: "Google нэвтрэлт одоогоор идэвхгүй байна. Имэйлээр нэвтэрнэ үү.",
    apple: "Apple-аар үргэлжлүүлэх",
    or: "эсвэл",
    yourName: "Таны нэр",
    emailPlaceholder: "you@example.com",
    passwordPlaceholder: "Нууц үг",
    submitMagic: "Имэйлээр холбоос авах",
    submitSignup: "Бүртгэл үүсгэх",
    submitSignin: "Нэвтрэх",
    hasAccount: "Надад бүртгэл байгаа",
    createAccount: "Бүртгэл үүсгэх",
    usePassword: "Нууц үгээр нэвтрэх",
    useMagic: "Имэйл холбоосоор нэвтрэх",
    footer: "Таны Mind Vault, Core Brain болон чатын түүх зөвхөн таны бүртгэлд нууцлагдан хадгалагдана. Эх видео төхөөрөмжөөс тань гарахгүй.",
    errProvider: (name: string) => `${name}-ээр үргэлжлүүлж чадсангүй`,
    errSignin: "Нэвтрэлт амжилтгүй боллоо",
    errAuth: "Баталгаажуулалт амжилтгүй боллоо",
    magicToast: "Холбоос илгээгдлээ",
    magicToastDesc: "Нэвтэрч дуусгахын тулд имэйлээ шалгана уу.",
    confirmToast: "Бараг бэлэн боллоо",
    confirmToastDesc: "Бүртгэлээ идэвхжүүлэхийн тулд имэйлээ баталгаажуулна уу.",
  },
  ko: {
    back: "Evermind로 돌아가기",
    heading: "Evermind — 로그인",
    tagline: "하나의 삶이 하나의 마인드가 됩니다.",
    magicSent: "매직 링크 전송됨",
    confirmEmail: "이메일을 확인해 주세요",
    sentBodyBefore: "링크를",
    sentBodyAfter: " 주소로 보냈습니다. 이 기기에서 열어 Mind Vault에 접속하세요.",
    differentEmail: "다른 이메일 사용",
    google: "Google로 계속하기",
    googleUnavailable: "현재 Google 로그인을 사용할 수 없습니다. 이메일로 로그인해 주세요.",
    apple: "Apple로 계속하기",
    or: "또는",
    yourName: "이름",
    emailPlaceholder: "you@example.com",
    passwordPlaceholder: "비밀번호",
    submitMagic: "이메일로 매직 링크 받기",
    submitSignup: "계정 만들기",
    submitSignin: "로그인",
    hasAccount: "이미 계정이 있습니다",
    createAccount: "계정 만들기",
    usePassword: "비밀번호 사용",
    useMagic: "매직 링크 사용",
    footer: "Mind Vault, Core Brain, 채팅 기록은 계정에 비공개로 보관됩니다. 원본 영상은 기기를 떠나지 않습니다.",
    errProvider: (name: string) => `${name}로 계속할 수 없습니다`,
    errSignin: "로그인에 실패했습니다",
    errAuth: "인증에 실패했습니다",
    magicToast: "매직 링크 전송됨",
    magicToastDesc: "받은편지함에서 로그인을 완료해 주세요.",
    confirmToast: "거의 완료되었습니다",
    confirmToastDesc: "계정을 활성화하려면 이메일을 확인해 주세요.",
  },
} as const;

const InterestOnboardingModal = lazy(() => import("@/components/interest-onboarding-modal").then(m=>({default:m.InterestOnboardingModal})));

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in to Evermind — Your minds, your account" },
      {
        name: "description",
        content:
          "Sign in to Evermind to keep your Mind Vaults, Core Brains and chat history private and synced to your own account.",
      },
      { property: "og:title", content: "Sign in to Evermind" },
      {
        property: "og:description",
        content: "Use email and password or a magic link to reach your Mind Vaults.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "magic";

function AuthPage() {
  const { lang } = useLang();
  const c = pickCopy(AUTH_COPY, lang);
  const navigate = useNavigate();
  const { isAuthenticated, loading, sessionError } = useAuth();
  const [failure, setFailure] = useState("");
  useEffect(() => {
    if (sessionError) setFailure(supabaseErrorMessage(sessionError));
  }, [sessionError]);

  useEffect(() => {
    // getSession() alone discards errors returned while handling OAuth and email callbacks.
    let alive = true;
    const report = (error: unknown) => {
      if (alive && error) setFailure(supabaseErrorMessage(error));
    };
    void supabase.auth
      .initialize()
      .then(({ error }) => report(error))
      .catch(report);
    return () => {
      alive = false;
    };
  }, []);
  const [providers, setProviders] = useState({ google: undefined as boolean | undefined, apple: false });
  useEffect(() => {
    const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if (!apikey) return;
    const controller = new AbortController();
    void fetch(import.meta.env.VITE_SUPABASE_URL + "/auth/v1/settings", {
      headers: { apikey },
      signal: controller.signal,
      redirect: "manual",
    }).then(async response => {
      if (response.status >= 300 && response.status < 400) return;
      if (!response.ok) return;
      const { external } = await response.json();
      if (!controller.signal.aborted) {
        setProviders({ google: external?.google === true, apple: external?.apple === true });
      }
    }).catch(() => { /* Keep email available when discovery fails. */ });
    return () => controller.abort();
  }, []);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<null | "email" | "google" | "apple">(null);
  const [sent, setSent] = useState<null | "magic" | "confirm">(null);

  const next =
    typeof window !== "undefined"
      ? sanitizeNext(new URLSearchParams(window.location.search).get("next"))
      : "/";
  // Preserve the page the visitor was heading to (e.g. an app-connection consent
  // screen) across provider round-trips and emailed links.
  const returnUrl =
    typeof window !== "undefined" ? buildOAuthRedirectUrl(window.location.origin, next) : "/";

  // Step 2 of registration: first-time accounts (no saved interests) pick
  // feed interests before landing; "Skip" always continues.
  const [pickInterests, setPickInterests] = useState(false);
  useEffect(() => {
    if (loading || !isAuthenticated) return;
    let cancelled = false;
    // Optional preferences must not keep an already authenticated visitor at Sign in.
    const timer = setTimeout(() => {
      cancelled = true;
      void navigate({ to: next, replace: true });
    }, 5000);
    loadFeedInterests()
      .then((remote) => {
        if (cancelled) return;
        clearTimeout(timer);
        if (remote && remote.tags.length) {
          writeLocalInterests(remote.tags);
          void navigate({ to: next, replace: true });
        } else setPickInterests(true);
      })
      .catch((error) => {
        if (cancelled) return;
        clearTimeout(timer);
        toast.error(supabaseErrorMessage(error));
        void navigate({ to: next, replace: true });
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [loading, isAuthenticated, navigate, next]);
  const finishInterests = (tags: string[] | null) => {
    setPickInterests(false);
    if (tags && tags.length) {
      writeLocalInterests(tags);
      void saveFeedInterests({ data: { tags } }).catch((error) =>
        toast.error(supabaseErrorMessage(error)),
      );
    }
    void navigate({ to: next, replace: true });
  };

  const [providerHint, setProviderHint] = useState("");
  useEffect(() => {
    // Browser Back can restore a pending redirect from the page cache.
    const restore = () => setBusy(null);
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  const social = async (provider: "google" | "apple") => {
    if (!hydrated || busy) return;
    setFailure("");
    setProviderHint("");
    if (provider === "google" && providers.google === false) {
      setProviderHint(c.googleUnavailable);
      return;
    }
    setBusy(provider);
    try {
      if (provider === "google") {
        await startGoogleOAuth(supabase.auth, window.location.origin);
      } else {
        const result = await supabase.auth.signInWithOAuth({
          provider: "apple", options: { redirectTo: returnUrl },
        });
        if (result.error) throw result.error;
      }
    } catch {
      setFailure(c.errProvider(provider === "google" ? "Google" : "Apple"));
      setBusy(null);
    }
  };

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hydrated || busy || !email.trim()) return;
    setProviderHint("");
    setFailure("");
    setBusy("email");
    try {
      if (mode === "magic") {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: returnUrl },
        });
        if (error) throw error;
        setSent("magic");
        toast.success(c.magicToast, { description: c.magicToastDesc });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: returnUrl,
            data: { full_name: name.trim() || email.trim().split("@")[0] },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setSent("confirm");
          toast.success(c.confirmToast, { description: c.confirmToastDesc });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (err) {
      setFailure(supabaseErrorMessage(err) || c.errAuth);
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="[&_button]:min-h-11 [&_input]:min-h-11 [&_a]:min-h-11 flex min-h-screen items-center justify-center bg-background px-4 py-12">
      {pickInterests && (
        <Suspense fallback={null}><InterestOnboardingModal onSave={(tags) => finishInterests(tags)} onClose={() => finishInterests(null)} /></Suspense>
      )}
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {c.back}
        </Link>

        <div className="rounded-[12px] border border-border bg-card p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-foreground">{c.heading}</h1>
              <p className="text-xs text-muted-foreground">{c.tagline}</p>
            </div>
          </div>

          {failure && <RequestState state="error"><strong className="block">{c.errSignin}</strong>{failure}</RequestState>}


          {sent ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-green/10 text-status-green">
                <Mail className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-foreground">
                {sent === "magic" ? c.magicSent : c.confirmEmail}
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {c.sentBodyBefore} <span className="font-medium text-foreground">{email}</span>{c.sentBodyAfter}
              </p>
              <button
                onClick={() => setSent(null)}
                className="text-xs font-medium text-primary transition-colors hover:underline"
              >
                {c.differentEmail}
              </button>
            </div>
          ) : (
            <>
              <form aria-busy={busy!==null} onSubmit={submitEmail} className="space-y-3">
                {mode === "signup" && (
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    aria-label={c.yourName} placeholder={c.yourName}
                    autoComplete="name"
                    className="w-full rounded-lg border border-border bg-muted px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-label={c.emailPlaceholder} placeholder={c.emailPlaceholder}
                  autoComplete="email"
                  className="w-full rounded-lg border border-border bg-muted px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                />
                {mode !== "magic" && (
                  <input
                    type="password"
                    required
                    minLength={mode === "signup" ? 6 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-label={c.passwordPlaceholder} placeholder={c.passwordPlaceholder}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    className="w-full rounded-lg border border-border bg-muted px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                )}
                <button
                  type="submit"
                  disabled={!hydrated || busy !== null}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                >
                  {(!hydrated || busy === "email") && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === "magic" ? c.submitMagic : mode === "signup" ? c.submitSignup : c.submitSignin}
                </button>
              </form>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  disabled={busy!==null} onClick={() => {setFailure("");setMode(mode === "signup" ? "signin" : "signup")}}
                  className="font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {mode === "signup" ? c.hasAccount : c.createAccount}
                </button>
                <button
                  disabled={busy!==null} onClick={() => {setFailure("");setMode(mode === "magic" ? "signin" : "magic")}}
                  className="font-medium text-primary transition-colors hover:underline"
                >
                  {mode === "magic" ? c.usePassword : c.useMagic}
                </button>
              </div>
            </>
          )}
          <div className="mt-5 space-y-2 border-t pt-4">
            <button type="button" aria-busy={busy === "google"}
              onClick={() => social("google")}
              disabled={!hydrated || busy !== null}
              className="flex w-full items-center justify-center gap-3 rounded-lg border border-border bg-muted px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted/70 disabled:opacity-50"
            >
              {busy === "google" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24z"
                  />
                  <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.6V6.7H1.4a12 12 0 0 0 0 10.8l4-3.1z" />
                  <path
                    fill="#EA4335"
                    d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.7l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"
                  />
                </svg>
              )}
              {c.google}
            </button>
            {providerHint && <p role="status" className="text-center text-sm text-muted-foreground">{providerHint}</p>}
            {providers.apple && <button
              onClick={() => social("apple")}
              disabled={!hydrated || busy !== null}
              className="flex w-full items-center justify-center gap-3 rounded-lg border border-border bg-muted px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted/70 disabled:opacity-50"
            >
              {busy === "apple" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                  <path d="M16.4 12.7c0-2.4 2-3.6 2.1-3.6-1.1-1.7-2.9-1.9-3.6-1.9-1.5-.2-3 .9-3.7.9-.8 0-2-.9-3.2-.9-1.7 0-3.2 1-4.1 2.5-1.7 3-.4 7.5 1.3 10 .8 1.2 1.8 2.5 3 2.5 1.2 0 1.7-.8 3.1-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.4-1-2.4-3.3zM14 4.9c.7-.8 1.1-1.9 1-3-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.5z" />
                </svg>
              )}
              {c.apple}
            </button>}
          </div>
        </div>

        <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
          {c.footer}
        </p>
      </div>
    </main>
  );
}
