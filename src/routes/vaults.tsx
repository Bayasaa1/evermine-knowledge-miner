import { createFileRoute, redirect } from "@tanstack/react-router";
import { profileSearch } from "@/lib/profile-search";

export const Route = createFileRoute("/vaults")({
  validateSearch: profileSearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/profile", search, replace: true });
  },
});
