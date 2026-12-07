import { Check, ListOrdered, Pause, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type RoomMessage, type RoomMind } from "@/lib/chat-rooms";
import { MindRoster } from "./mind-roster";
import { RoomMedia } from "./room-media";
import type { AttachedMind } from "@/lib/architect-types";
export function ModeratorBar({ pending, minds, busy, paused, onSpeak, onComplete, onPause, labels, roster }: {
  pending: RoomMessage[]; minds: RoomMind[]; busy: boolean; paused: boolean;
  onSpeak: (minds: RoomMind[]) => void; onComplete: () => void; onPause: () => void;
  labels: { moderator: string; queued: string; order: string; done: string; pause: string; waiting: string };
  roster?: { choices: AttachedMind[]; onChange: (ids: string[]) => void };
}) {
  return <section aria-label={labels.moderator} className="shrink-0 space-y-2 rounded-xl border border-border bg-muted/30 px-3 py-3">
    {roster && <MindRoster rosterOnly ids={minds.map((m) => m.mind_id)} choices={roster.choices} onChange={roster.onChange} />}
    <div className="flex items-center gap-2 text-xs font-medium"><Scale className="h-4 w-4" />{labels.queued}<span className="ml-auto text-muted-foreground">{pending.length}</span></div>
    {pending[0]?.body ? <p className="line-clamp-2 break-words text-sm text-muted-foreground">{pending[0].body}</p> : pending[0]?.attachment?.kind === "image" ? <RoomMedia compact attachment={pending[0].attachment} onMind={() => {}} openLabel={labels.waiting} /> : <p className="line-clamp-2 break-words text-sm text-muted-foreground">{pending[0]?.attachment?.name || labels.waiting}</p>}
    <div className="flex gap-2 overflow-x-auto pb-1">{minds.map((m) => <Button key={m.id} size="sm" variant="outline" disabled={busy || !pending.length} onClick={() => onSpeak([m])}>{m.mind_name}</Button>)}</div>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" className="h-auto min-h-8 max-w-full whitespace-normal text-left" disabled={busy || !pending.length || !minds.length} onClick={() => onSpeak(minds)}><ListOrdered />{labels.order}: {minds.map((m) => m.mind_name).join(" → ")}</Button>
      <Button variant="ghost" size="sm" disabled={busy || !pending.length} onClick={onComplete}><Check />{labels.done}</Button>
      {busy && <Button variant="outline" size="sm" onClick={onPause} disabled={paused}><Pause />{labels.pause}</Button>}
    </div>
  </section>;
}