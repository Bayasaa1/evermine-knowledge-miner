import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SocialPageError, SocialPageNotFound, SocialPageView } from "@/components/social/social-page-view";
import { socialPageDescription, socialPageImage, socialPageQuery, socialPageTitle } from "@/lib/social-page";

export const Route = createFileRoute("/u/$handle")({
  loader: ({ params, context }) => context.queryClient.ensureQueryData(socialPageQuery("account", params.handle)),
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
  errorComponent: SocialPageError,
  notFoundComponent: SocialPageNotFound,
});

function AccountProfileRoute() {
  const { handle } = Route.useParams();
  const { data } = useSuspenseQuery(socialPageQuery("account", handle));
  return <SocialPageView page={data} />;
}
