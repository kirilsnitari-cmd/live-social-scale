import { Link } from "@tanstack/react-router";
import { useCompanySource } from "@/lib/event-companies";
import { useI18n } from "@/i18n";
import { useAuth } from "@/hooks/useAuth";

export function CompanySource({ eventId }: { eventId: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const source = useCompanySource(eventId, user?.id);
  if (!source.data) return null;
  return (
    <aside className="my-3 space-y-2 rounded-2xl border border-social/30 bg-social/5 p-3">
      <p className="text-xs text-muted-foreground">{t("company.disclaimer")}</p>
      <Link
        to="/x/$externalId"
        params={{ externalId: source.data }}
        className="text-sm font-semibold text-social"
      >
        {t("company.source")}
      </Link>
    </aside>
  );
}
