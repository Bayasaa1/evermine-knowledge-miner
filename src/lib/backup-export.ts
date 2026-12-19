/**
 * Temporary account backup: which of the signed-in owner's tables are exported
 * and how big the next page may be. Shared by the browser page and the server
 * route so both agree on the list.
 */
export type BackupTable = {
  table: string;
  /** Column that must equal the caller's account id. */
  owner: string;
  /** Unique column the pages are ordered by. */
  key: string;
  /** Columns left out of the file because they are credentials. */
  omit?: readonly string[];
};

const own = (
  table: string,
  owner = "user_id",
  key = "id",
  omit?: readonly string[],
): BackupTable => (omit ? { table, owner, key, omit } : { table, owner, key });

export const BACKUP_TABLES: readonly BackupTable[] = [
  own("profiles", "id"),
  own("creator_personas"),
  own("persona_clones"),
  own("projects"),
  own("project_content"),
  own("project_outlines", "user_id", "project_id"),
  own("project_concepts"),
  own("mining_jobs", "user_id", "id", ["ai_credential"]),
  own("mind_vaults"),
  own("mind_versions"),
  own("mind_qa"),
  own("mind_specs"),
  own("graph_links"),
  own("robot_packages", "user_id", "id", ["deploy_token"]),
  own("creator_updates", "creator_user_id"),
  own("viewer_brains"),
  own("viewer_signals"),
  own("chat_messages"),
  own("mind_comments"),
  own("mind_reviews"),
  own("mind_purchases"),
  own("subscriptions"),
  own("chat_rooms", "owner_id"),
  own("chat_room_members"),
  own("chat_room_messages", "sender_user_id"),
  own("chat_room_minds", "added_by"),
  own("user_posts"),
  own("user_stories"),
  own("post_comments"),
  own("agent_runs", "user_id", "id", ["lease_token"]),
  own("agent_run_steps"),
  own("user_ai_roles"),
  own("ai_usage_events"),
];

/** Left out on purpose: they hold secrets or payment details, not mined data. */
export const BACKUP_EXCLUDED = [
  "user_ai_keys",
  "user_connectors",
  "creator_wallets",
  "creator_payout_accounts",
  "crypto_payment_intents",
  "crypto_payouts",
  "mind_payment_orders",
] as const;

export const BACKUP_BUCKETS = ["creator-videos", "user-media", "room-media", "user_media"] as const;
export type BackupBucket = (typeof BACKUP_BUCKETS)[number];

export const BACKUP_MAX_PAGE = 1000;
export const BACKUP_START_PAGE = 20;
/** Download links for stored files stay valid this long (seconds). */
export const BACKUP_LINK_SECONDS = 7 * 24 * 60 * 60;

export function backupTable(name: string): BackupTable | undefined {
  return BACKUP_TABLES.find((t) => t.table === name);
}

/**
 * Next page size from the size of the page just received: big Mind rows
 * shrink the page so the server never holds too much, small rows grow it.
 */
export function nextPageLimit(limit: number, bytes: number): number {
  if (bytes > 6_000_000) return Math.max(1, Math.floor(limit / 2));
  if (bytes < 1_500_000) return Math.min(BACKUP_MAX_PAGE, limit * 2);
  return limit;
}

/**
 * A table is complete only when both full counts and the exported total agree.
 * A changing count requires another export, never a partial success.
 */
export function tableComplete(exported: number, countBefore: number, countAfter: number): boolean {
  return exported === countBefore && exported === countAfter;
}
