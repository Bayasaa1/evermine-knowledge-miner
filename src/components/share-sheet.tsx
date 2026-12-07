import { ShareModal } from "@/components/share-modal";
import type { ShareContent } from "@/lib/share-content";

export function ShareSheet({ open, onClose, url, title, content, onTuneFeed }: { open: boolean; onClose: () => void; url: string; title: string; content?: ShareContent | undefined; onTuneFeed?: (() => void) | undefined }) {
  return <ShareModal open={open} onClose={onClose} content={content || { kind: "video", id: url, title, url }} onTuneFeed={onTuneFeed} />;
}