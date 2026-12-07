import { supabase } from "@/integrations/supabase/client";

export type ConnectionDirection = "followers" | "following";

export type SocialConnection = {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  isFollowing: boolean;
};

export async function loadSocialConnections(accountId: string, direction: ConnectionDirection): Promise<SocialConnection[]> {
  const { data, error } = await supabase.rpc("get_social_connections", { _account_id: accountId, _direction: direction });
  if (error) throw error;
  return Array.isArray(data) ? data as SocialConnection[] : [];
}

export function filterSocialConnections(connections: readonly SocialConnection[], query: string): SocialConnection[] {
  const needle = query.trim().replace(/^@/, "").toLocaleLowerCase();
  if (!needle) return [...connections];
  return connections.filter((person) => person.name.toLocaleLowerCase().includes(needle) || person.username.toLocaleLowerCase().includes(needle));
}

export function withConnectionFollow(connections: readonly SocialConnection[], id: string, isFollowing: boolean): SocialConnection[] {
  return connections.map((person) => person.id === id ? { ...person, isFollowing } : person);
}

export function followerCountAfter(count: number, previous: boolean, next: boolean): number {
  if (previous === next) return Math.max(0, count);
  return Math.max(0, count + (next ? 1 : -1));
}
