import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n";

type OAuthDetails = {
  client?: { name?: string | null } | null;
  redirect_url?: string | null;
  redirect_to?: string | null;
};

type OAuthApi = {
  getAuthorizationDetails: (
    id: string,
  ) => Promise<{ data: OAuthDetails | null; error: Error | null }>;
  approveAuthorization: (id: string) => Promise<{ data: OAuthDetails | null; error: Error | null }>;
  denyAuthorization: (id: string) => Promise<{ data: OAuthDetails | null; error: Error | null }>;
};

function oauthApi(): OAuthApi {
  return (supabase.auth as unknown as { oauth: OAuthApi }).oauth;
}

export const Route = createFileRoute("/.lovable/oauth/consent")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s.authorization_id === "string" ? s.authorization_id : "",
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("Missing authorization_id");
    const { data } = await supabase.auth.getSession();
    const next = location.pathname + location.searchStr;
    if (!data.session) throw redirect({ to: "/auth", search: { redirect: next } });
  },
  loader: async ({ location }) => {
    const authorizationId = new URLSearchParams(location.search).get("authorization_id")!;
    const { data, error } = await oauthApi().getAuthorizationDetails(authorizationId);
    if (error) throw error;
    const immediate = data?.redirect_url ?? data?.redirect_to;
    if (immediate && !data?.client) throw redirect({ href: immediate });
    return data;
  },
  component: Consent,
  errorComponent: ({ error }) => (
    <main className="flex min-h-[100dvh] items-center justify-center px-6">
      <div className="glass max-w-sm rounded-3xl p-8 text-center text-sm text-muted-foreground">
        Не удалось загрузить запрос доступа: {String((error as Error)?.message ?? error)}
      </div>
    </main>
  ),
});

function Consent() {
  const { t } = useI18n();
  const details = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientName = details?.client?.name ?? t("lovableOauthConsent.k1");

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    const api = oauthApi();
    const { data, error: err } = approve
      ? await api.approveAuthorization(authorization_id)
      : await api.denyAuthorization(authorization_id);
    if (err) {
      setBusy(false);
      setError(err.message);
      return;
    }
    const target = data?.redirect_url ?? data?.redirect_to;
    if (!target) {
      setBusy(false);
      setError(t("lovableOauthConsent.k2"));
      return;
    }
    window.location.href = target;
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center px-6">
      <div className="glass w-full max-w-sm rounded-3xl p-8">
        <h1 className="font-display text-xl font-semibold">Подключить {clientName}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {clientName} сможет работать с Live Social от вашего имени: смотреть события, сообщества,
          вашу личную повестку и создавать события.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2">
          <button
            disabled={busy}
            onClick={() => decide(true)}
            className="bg-gradient-live glow-live inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold text-live-foreground disabled:opacity-60"
          >
            Разрешить
          </button>
          <button
            disabled={busy}
            onClick={() => decide(false)}
            className="glass inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            Отклонить
          </button>
        </div>
      </div>
    </main>
  );
}
