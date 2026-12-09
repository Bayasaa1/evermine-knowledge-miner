import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { readSocialPage } from "@/lib/social-page.functions";
import type { SocialPage } from "@/lib/social-page";

export function useSocialMore(page: SocialPage | undefined, key: string) {
  const client = useQueryClient();
  const read = useServerFn(readSocialPage);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const loadMore = async () => {
    if (!page || busy) return false;
    setBusy(true); setFailed(false);
    try {
      const offset = Math.max(page.personas.length, page.projects.length, page.videos.length);
      const next = await read({ data: { kind: page.kind, key, offset } });
      if (next) client.setQueryData<SocialPage>(["social-page", page.kind, key], (current) => {
        if (!current) return current;
        const merge = <T extends { id: string }>(a: T[], b: T[]) => [...new Map([...a, ...b].map((item) => [item.id, item])).values()];
        return { ...current, personas: merge(current.personas, next.personas), projects: merge(current.projects, next.projects), videos: merge(current.videos, next.videos) };
      });
      return true;
    } catch { setFailed(true); return false; } finally { setBusy(false); }
  };
  return { loadMore, busy, failed };
}
