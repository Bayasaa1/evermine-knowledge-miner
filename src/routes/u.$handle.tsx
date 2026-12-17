import { notFound, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SocialPageError, SocialPageNotFound, SocialPageView } from "@/components/social/social-page-view";
import { socialPageDescription, socialPageImage, socialPageQuery, socialPageTitle } from "@/lib/social-page";
import { SocialLoading } from "@/components/social/social-loading";
import { accountTabSearch } from "@/lib/social-navigation";

export const Route = createFileRoute("/u/$handle")({
  validateSearch: accountTabSearch,
  loader: async ({ params, context }) => {
    const page = await context.queryClient.ensureQueryData(socialPageQuery("account", params.handle));
    if (page === null) throw notFound();
    return page;
  },
  head: ({ loaderData }) => {
    const title = socialPageTitle(loaderData);
    const description = socialPageDescription(loaderData);
    const image = socialPageImage(loaderData);
    return { meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title }, { property: "og:description", content: description },
      { property: "og:type", content: "profile" }, { name: "twitter:card", content: image ? "summary_large_image" : "summary" },
      ...(image ? [{ property: "og:image", content: image }, { name: "twitter:image", content: image }] : []),
    ] };
  },
  component: AccountProfileRoute,
  pendingComponent: SocialLoading,
  errorComponent: SocialPageError,
  notFoundComponent: SocialPageNotFound,
});

function AccountProfileRoute() {
  const { handle } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(socialPageQuery("account", handle));
  if (!data) return <SocialPageNotFound />;
  return <SocialPageView key={handle} page={data} selectedTab={tab} onTabChange={(next) => { void navigate({ search: { tab: next }, replace: true, resetScroll: false }); }} />;
}
