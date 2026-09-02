import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "@/components/legal/LegalPage";
import { legalMeta } from "@/lib/legal-content";

const meta = legalMeta.guidelines;

export const Route = createFileRoute("/community-guidelines")({
  head: () => ({
    meta: [
      { title: meta.title },
      { name: "description", content: meta.description },
      { property: "og:title", content: meta.title },
      { property: "og:description", content: meta.description },
      { property: "og:type", content: "article" },
      { property: "og:url", content: `https://livesocial.app${meta.path}` },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: `https://livesocial.app${meta.path}` }],
  }),
  component: () => <LegalPage doc="guidelines" />,
});
