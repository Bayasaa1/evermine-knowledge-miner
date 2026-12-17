import { notFound, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SocialPageError, SocialPageNotFound, SocialPageView } from "@/components/social/social-page-view";
import { socialPageDescription, socialPageImage, socialPageQuery, socialPageTitle } from "@/lib/social-page";
import { SocialLoading } from "@/components/social/social-loading";

export const Route = createFileRoute("/project/$id")({
  loader: async ({ params, context }) => {
    const page = await context.queryClient.ensureQueryData(socialPageQuery("project", params.id));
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
      { property: "og:type", content: "website" }, { name: "twitter:card", content: image ? "summary_large_image" : "summary" },
      ...(image ? [{ property: "og:image", content: image }, { name: "twitter:image", content: image }] : []),
    ] };
  },
  component: ProjectHubRoute,
  pendingComponent: SocialLoading,
  errorComponent: SocialPageError,
  notFoundComponent: SocialPageNotFound,
});

function ProjectHubRoute() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(socialPageQuery("project", id));
  if (!data) return <SocialPageNotFound />;
  return <SocialPageView key={id} page={data} />;
}
