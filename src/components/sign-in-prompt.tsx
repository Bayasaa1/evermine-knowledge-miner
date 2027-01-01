import { Link } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { ACCOUNT_COPY } from "@/lib/app-nav";
import { pickCopy, useLang } from "@/lib/i18n";

export function SignInPrompt({ next, message }: { next: "/profile" | "/mining" | "/creator"; message: string }) {
  const { lang } = useLang();
  return (
    <div className="px-4 py-16 text-center">
      <p className="mb-4 text-sm text-muted-foreground">{message}</p>
      <Link
        to="/auth"
        search={{ next }}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground"
      >
        <LogIn aria-hidden className="size-4" />
        {pickCopy(ACCOUNT_COPY, lang).signIn}
      </Link>
    </div>
  );
}
