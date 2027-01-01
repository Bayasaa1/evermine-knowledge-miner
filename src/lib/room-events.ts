import type { RoomMember } from "./chat-rooms";

// Read receipts are not membership changes. Never refresh a whole room for one.
export function sameMembership(previous: RoomMember | undefined, next: RoomMember) {
  return !!previous && previous.id === next.id && previous.user_id === next.user_id &&
    previous.role === next.role && previous.display_name === next.display_name;
}
