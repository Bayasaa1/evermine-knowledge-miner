import { Link } from "@tanstack/react-router";
import { ACCOUNT_COPY, ACCOUNT_NAV, APP_NAV } from "@/lib/app-nav";
import { pickCopy, useLang } from "@/lib/i18n";

export function GuestCard({ page, description }: { page: "profile" | "chats" | "vaults"; description?: string }) {
  const { lang } = useLang();
  const item = page === "profile" ? APP_NAV[4] : page === "chats" ? APP_NAV[2] : ACCOUNT_NAV[1];
  const Icon = item.icon;
  return (
    <div className="grid min-h-[70dvh] place-items-center px-4">
      <section className="w-full max-w-sm rounded-2xl border bg-card p-6 text-center shadow-sm">
        <Icon className="mx-auto mb-4 size-12 rounded-full bg-muted p-3" />
        <h1 className="text-xl font-semibold">{pickCopy(item.label, lang)}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description ?? pickCopy({
          en: "Sign in to see your conversations and join chats.",
          mn: "Харилцан яриагаа үзэж, чатад нэгдэхийн тулд нэвтэрнэ үү.",
          ko: "로그인하여 대화를 확인하고 채팅에 참여하세요.",
        }, lang)}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2 text-sm font-medium">
          <Link to="/auth" className="rounded-full bg-primary px-4 py-2 text-primary-foreground">{pickCopy(ACCOUNT_COPY, lang).signIn}</Link>
          <Link to="/" className="rounded-full border px-4 py-2 hover:bg-muted">{pickCopy(APP_NAV[0].label, lang)}</Link>
        </div>
      </section>
    </div>
  );
}
