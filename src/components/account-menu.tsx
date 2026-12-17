import { ACCOUNT_COPY, ACCOUNT_NAV } from "@/lib/app-nav";
import { pickCopy, useLang } from "@/lib/i18n";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut, User as UserIcon } from "lucide-react";

import { useAuth } from "@/hooks/use-auth";
import { EntityImage } from "@/components/entity-image";
import { clearUserScopedLocalData } from "@/lib/user-scope";
import { clearActiveKeyVault } from "@/lib/key-vault";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Avatar + account menu for the top navigation. Falls back to a Sign in button. */
export function AccountMenu({ compact = false }: { compact?: boolean }) {
  const { lang } = useLang();
  const t = pickCopy(ACCOUNT_COPY, lang);
  const { profile, isAuthenticated, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  if (loading) {
    return <div className="h-9 w-9 animate-pulse rounded-full border border-border bg-muted" />;
  }

  if (!isAuthenticated || !profile) {
    return (
      <button
        aria-label={t.signIn}
        onClick={() =>
          void navigate({
            to: "/auth",
            search: { next: typeof window !== "undefined" ? window.location.pathname : "/" },
          })
        }
        className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-terracotta-dark"
      >
        <LogIn className="h-4 w-4" />
        {!compact && <span>{t.signIn}</span>}
      </button>
    );
  }

  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await clearActiveKeyVault(); // wipe this account's API keys + cached tokens
    clearUserScopedLocalData();
    await signOut();
    void navigate({ to: "/auth", replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="flex items-center gap-2 rounded-full border border-border bg-card p-1 pr-1 transition-colors hover:border-primary/40"
          aria-label={t.menu}
        >
          <EntityImage
            entityId={profile.id}
            src={profile.avatarUrl}
            name={profile.displayName}
            className="h-8 w-8 rounded-full text-xs font-semibold"
          />
          {!compact && (
            <span className="max-w-[120px] truncate pr-2 text-sm font-medium text-foreground">
              {profile.displayName}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex items-center gap-2">
          <UserIcon className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">
              {profile.displayName}
            </span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {profile.email}
            </span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ACCOUNT_NAV.map(({ to, icon: Icon, label }) => (
          <DropdownMenuItem key={to} onSelect={() => void navigate({ to })}>
            <Icon className="mr-2 h-4 w-4" />
            {pickCopy(label, lang)}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => void handleSignOut()}
          className="text-destructive focus:text-destructive"
        >
          <LogOut className="mr-2 h-4 w-4" />
          {t.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
