import { lazy, Suspense, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { useEventCompanies } from "@/lib/event-companies";
import { companyAuthRedirect, companyDraft, externalEventEnd } from "@/lib/event-company";
import { formatEventRange, useNowTick } from "@/lib/agenda";
import type { ExternalEvent } from "@/lib/external-events";

const EventForm = lazy(() =>
  import("@/components/create/EventForm").then((m) => ({
    default: m.EventForm,
  })),
);

export function EventCompanies({ event }: { event: ExternalEvent }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { company?: string };
  const [open, setOpen] = useState(false);
  const [dismissedIntent, setDismissedIntent] = useState(false);
  const companies = useEventCompanies(event.id, user?.id);
  useNowTick();
  const sourceEnd = externalEventEnd(event);
  const finished = !Number.isFinite(sourceEnd) || sourceEnd <= Date.now();
  const ready = companies.isSuccess;
  const intentOpen = search.company === "create" && Boolean(user) && !dismissedIntent;

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setDismissedIntent(true);
  };
  const create = () => {
    if (!user) {
      void navigate({
        to: "/auth",
        search: { redirect: companyAuthRedirect(event.id) },
      });
      return;
    }
    setOpen(true);
  };

  return (
    <section className="space-y-3 rounded-2xl border border-social/30 bg-social/5 p-3">
      <h2 className="text-base font-semibold">{t("company.title")}</h2>
      <p className="text-xs text-muted-foreground">{t("company.hint")}</p>
      {companies.isPending ? <p className="text-xs">{t("common.loading")}</p> : null}
      {companies.isError ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{t("company.unavailable")}</p>
          <Button variant="outline" size="sm" onClick={() => void companies.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : ready && !companies.data.length ? (
        <p className="text-xs text-muted-foreground">{t("company.empty")}</p>
      ) : null}
      {companies.data?.map((company) => (
        <Link
          key={company.id}
          to="/event/$eventId"
          params={{ eventId: company.id }}
          className="block space-y-1 rounded-xl border border-border bg-card p-3"
        >
          <span className="block break-words text-sm font-semibold">{company.name}</span>
          <span className="block text-xs text-muted-foreground">
            {formatEventRange(company.starts_at, company.ends_at)}
          </span>
          <span className="block break-words text-xs text-muted-foreground">{company.place}</span>
          <span className="block text-xs font-semibold text-social">{t("company.view")}</span>
        </Link>
      ))}
      <Button
        type="button"
        variant="social"
        className="w-full"
        disabled={!ready || finished}
        onClick={create}
      >
        <Users aria-hidden />
        {t("company.create")}
      </Button>
      {finished ? <p className="text-xs text-muted-foreground">{t("company.finished")}</p> : null}
      <p className="text-xs text-muted-foreground">{t("company.disclaimer")}</p>
      <Sheet open={ready && !finished && (open || intentOpen)} onOpenChange={changeOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="mb-4 text-left">
            <SheetTitle>{t("company.create")}</SheetTitle>
            <p className="text-xs text-muted-foreground">{t("company.meetingHint")}</p>
          </SheetHeader>
          {(open || intentOpen) && user ? (
            <Suspense fallback={<p>{t("common.loading")}</p>}>
              <EventForm
                key={event.id}
                externalEvent={event}
                initialDraft={companyDraft(event, t("company.namePrefix"))}
                onDone={() => changeOpen(false)}
              />
            </Suspense>
          ) : null}
        </SheetContent>
      </Sheet>
    </section>
  );
}
