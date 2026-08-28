/**
 * Legacy Go Live route.
 *
 * The canonical Go Live experience is the central "+" flow (`GoLiveForm`), so
 * this URL only survives as a redirect: old links land on the map with the
 * Go Live sheet already open instead of a second competing form.
 */
import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { openCreate } from "@/components/create/create-store";
import { useI18n, translate, getLocale } from "@/i18n";

export const Route = createFileRoute("/_authenticated/live")({
  head: () => ({
    meta: [
      { title: "Go Live — Live Social" },
      {
        name: "description",
        content: translate(getLocale(), "live.k1"),
      },
      { property: "og:title", content: "Go Live — Live Social" },
      {
        property: "og:description",
        content: translate(getLocale(), "live.k2"),
      },
    ],
  }),
  component: LiveRedirect,
});

function LiveRedirect() {
  const { t } = useI18n();
  const navigate = useNavigate();

  useEffect(() => {
    void navigate({ to: "/", replace: true }).then(() => openCreate("live"));
  }, [navigate]);

  return (
    <div className="grid min-h-[50vh] place-items-center px-4 text-sm text-muted-foreground">
      Открываем «В эфир»…
    </div>
  );
}
