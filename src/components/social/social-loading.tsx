import { Skeleton } from "@/components/ui/skeleton";
import { pickCopy, useLang } from "@/lib/i18n";

export function SocialLoading({ variant = "page" }: { variant?: "page" | "connections" | "archive" }) {
  const { lang } = useLang();
  const label = pickCopy({ en: "Loading…", mn: "Ачаалж байна…", ko: "불러오는 중…" }, lang);
  const content = variant === "connections" ? <div className="space-y-4 py-4">{[0, 1, 2, 3].map((id) => <div key={id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3"><Skeleton className="size-11 rounded-full" /><div className="min-w-0 space-y-2"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/3" /></div><Skeleton className="h-9 w-20 rounded-full" /></div>)}</div>
    : <>{variant === "page" && <><Skeleton className="mb-6 h-14 w-full" /><div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4"><Skeleton className="size-20 rounded-full" /><div className="space-y-3"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-10 w-full" /></div></div><Skeleton className="my-6 h-10 w-full" /></>}<div className="grid grid-cols-3 gap-2">{[0, 1, 2, 3, 4, 5].map((id) => <Skeleton key={id} className="aspect-[3/4] w-full rounded-lg" />)}</div></>;
  return <div role="status" aria-label={label} className={variant === "page" ? "workspace-page mx-auto min-h-screen max-w-3xl bg-background px-4 pb-28 pt-[calc(env(safe-area-inset-top)+8px)]" : "w-full"}><span className="sr-only">{label}</span><div aria-hidden="true">{content}</div></div>;
}