import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bookmark, Bot, Folder, Play } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { EntityImage } from "@/components/entity-image";
import { pickCopy, useLang } from "@/lib/i18n";

export type BookmarkItem = { kind: "persona" | "project" | "video"; id: string; title: string; image?: string | null | undefined; projectId?: string | undefined };
export function BookmarkButton({ item, className, rail = false }: { item: BookmarkItem; className?: string; rail?: boolean }) {
  const { userId } = useAuth();
  const { lang } = useLang();
  const client = useQueryClient();
  const key = ["social-bookmark", userId, item.kind, item.id];
  const { data: saved = false, isFetching } = useQuery({ queryKey: key, enabled: Boolean(userId), staleTime: 60_000, queryFn: async () => {
    const { data, error } = await supabase.from("social_bookmarks").select("entity_id").eq("user_id", userId ?? "").eq("kind", item.kind).eq("entity_id", item.id).maybeSingle();
    if (error) throw error; return Boolean(data);
  } });
  const label = pickCopy(saved ? { en: "Unsave", mn: "Хадгалснаас хасах", ko: "저장 취소" } : { en: "Save", mn: "Хадгалах", ko: "저장" }, lang);
  const icon = <Bookmark className={saved ? "fill-current" : ""} />;
  return <Button variant={rail ? "ghost" : "secondary"} className={className} size="icon" aria-label={label} title={label} disabled={isFetching} onClick={async () => {
    if (!userId) { toast.error(pickCopy({ en: "Sign in to save", mn: "Хадгалахын тулд нэвтэрнэ үү", ko: "저장하려면 로그인하세요" }, lang)); return; }
    const result = saved ? await supabase.from("social_bookmarks").delete().eq("user_id", userId).eq("kind", item.kind).eq("entity_id", item.id)
      : await supabase.from("social_bookmarks").insert({ user_id: userId, kind: item.kind, entity_id: item.id, title: item.title, image_url: item.image ?? null, project_id: item.projectId ?? null });
    if (result.error) { toast.error(pickCopy({ en: "Could not save. Try again.", mn: "Хадгалж чадсангүй. Дахин оролдоно уу.", ko: "저장하지 못했습니다. 다시 시도하세요." }, lang)); return; }
    client.setQueryData(key, !saved); await client.invalidateQueries({ queryKey: ["social-bookmarks", userId] });
  }}>{rail && !className ? <span data-rail-glyph aria-hidden="true">{icon}</span> : icon}{rail && <span className={className ? "block w-full truncate text-center text-xs leading-3 text-feed-muted" : undefined}>{label}</span>}</Button>;
}
export function SocialSavedGrid() {
  const { userId } = useAuth();
  const { lang } = useLang();
  const query = useInfiniteQuery({ queryKey: ["social-bookmarks", userId], enabled: Boolean(userId), initialPageParam: 0, staleTime: 60_000, gcTime: 300_000,
    queryFn: async ({ pageParam }) => { const { data, error } = await supabase.from("social_bookmarks").select("kind,entity_id,title,image_url,project_id,created_at").eq("user_id", userId ?? "").order("created_at", { ascending: false }).range(pageParam, pageParam + 23); if (error) throw error; return data; },
    getNextPageParam: (last, pages) => last.length === 24 ? pages.length * 24 : undefined });
  const items = query.data?.pages.flat() ?? [];
  return <><div className="social-grid grid grid-cols-3 gap-0.5">{items.map((item) => {
    const body = <><EntityImage kind={item.kind === "persona" ? "persona" : item.kind === "project" ? "project" : "video"} entityId={item.entity_id} src={item.image_url} name={item.title} className="aspect-square w-full" /><span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-background/85 p-1 text-[10px]">{item.kind === "persona" ? <Bot className="size-3 shrink-0" /> : item.kind === "project" ? <Folder className="size-3 shrink-0" /> : <Play className="size-3 shrink-0" />}<span className="truncate">{item.title}</span></span></>;
    const cls = "relative min-w-0 block";
    return item.kind === "persona" ? <Link key={`persona:${item.entity_id}`} to="/persona/$id" params={{ id: item.entity_id }} className={cls}>{body}</Link> : item.kind === "project" ? <Link key={`project:${item.entity_id}`} to="/project/$id" params={{ id: item.entity_id }} className={cls}>{body}</Link> : <Link key={`video:${item.entity_id}`} to="/" search={{ video: item.entity_id, project: item.project_id ?? "" }} className={cls}>{body}</Link>;
  })}</div>{query.isError ? <Button variant="outline" onClick={() => void query.refetch()}>{pickCopy({ en: "Try again", mn: "Дахин оролдох", ko: "다시 시도" }, lang)}</Button> : !query.isPending && !items.length && <p className="py-12 text-center text-sm text-muted-foreground">{pickCopy({ en: "No saved items yet.", mn: "Хадгалсан зүйл алга.", ko: "저장한 항목이 없습니다." }, lang)}</p>}{query.hasNextPage && <Button variant="outline" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{pickCopy({ en: "Load more", mn: "Цааш үзэх", ko: "더 보기" }, lang)}</Button>}</>;
}
