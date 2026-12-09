/** Privileged reads and writes require an active administrator, not just a role. */
export async function assertActiveAdmin(context: {
  supabase: { rpc: (fn: never, args: never) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
  userId: string;
}): Promise<void> {
  const role = await context.supabase.rpc("has_role" as never, { _user_id: context.userId, _role: "admin" } as never);
  if (role.error || role.data !== true) throw new Error("Forbidden");
  const ban = await context.supabase.rpc("is_banned" as never, { _user_id: context.userId } as never);
  if (ban.error || ban.data !== false) throw new Error("Forbidden");
}