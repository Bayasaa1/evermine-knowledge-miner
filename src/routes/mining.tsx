import { createFileRoute, redirect } from "@tanstack/react-router";

// Preserve old job notifications and bookmarks.
export const Route = createFileRoute("/mining")({
  beforeLoad: () => {
    throw redirect({ to: "/creator", hash: "progress", replace: true });
  },
});
