import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SocialPageError, SocialPageNotFound, SocialPageView } from "@/components/social/social-page-view";
import { socialPageDescription, socialPageImage, socialPageQuery, socialPageTitle } from "@/lib/social-page";

export const Route = createFileRoute("/persona/$id")({
  loader: ({ params, context }) => context.queryClient.ensureQueryData(socialPageQuery("persona", params.id)),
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
  component: PersonaProfileRoute,
  errorComponent: SocialPageError,
  notFoundComponent: SocialPageNotFound,
});

function PersonaProfileRoute() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(socialPageQuery("persona", id));
  return <SocialPageView page={data} />;
}
