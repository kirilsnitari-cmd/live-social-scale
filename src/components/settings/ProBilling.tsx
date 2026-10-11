import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { GlassCard, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, intlLocale } from "@/i18n";
import { useProBilling } from "@/lib/pro-billing";
import { formatPrice, paymentLink } from "@/lib/payment-links";
import { ProInterest } from "./ProInterest";

export function ProBilling() {
  const { user, isAdmin } = useAuth();
  const { t, locale } = useI18n();
  const billing = useProBilling(user?.id, isAdmin);
  const offer = billing.offer.data;
  const [termsInput, setTermsInput] = useState<string | null>(null);
  const [contactInput, setContactInput] = useState<string | null>(null);
  const terms = termsInput ?? offer?.payment_terms ?? "";
  const contact = contactInput ?? offer?.support_contact ?? "";
  const order = billing.orders.data?.find(
    (o) => o.user_id === user?.id && ["created", "reported"].includes(o.status),
  );
  const expires = billing.access.data?.valid_until;
  const active = expires && Date.parse(expires) > Date.now();
  const checkout = order ? paymentLink(order.payment_url) : null;
  const date = (value: string) =>
    new Intl.DateTimeFormat(intlLocale[locale], { dateStyle: "medium", timeStyle: "short" }).format(
      new Date(value),
    );
  const failed = () => toast.error(t("proBilling.failed"));
  return (
    <>
      {billing.offer.isLoading ? (
        <p role="status">{t("payment.loading")}</p>
      ) : billing.offer.isError ? (
        <Section title="LiveSocial Pro">
          <GlassCard>{t("proBilling.unavailable")}</GlassCard>
        </Section>
      ) : !offer?.enabled && !order && !expires ? (
        <ProInterest />
      ) : (
        <Section title="LiveSocial Pro">
          <GlassCard className="space-y-3">
            <p className="text-lg font-semibold">
              {formatPrice(offer?.amount_cents ?? 1500, locale)} · {t("proBilling.period")}
            </p>
            <p className="text-sm text-muted-foreground">{t("proBilling.features")}</p>
            <p className="text-xs text-muted-foreground">{t("proBilling.terms")}</p>
            <p className="whitespace-pre-wrap text-sm">
              {order?.payment_terms ?? offer?.payment_terms}
            </p>
            <p className="break-words text-sm">
              {t("proBilling.contact")}: {order?.support_contact ?? offer?.support_contact}
            </p>
            <Link to="/terms" className="text-xs underline">
              {t("proBilling.legal")}
            </Link>
            {billing.access.isError || billing.orders.isError ? (
              <p role="alert">{t("proBilling.unavailable")}</p>
            ) : (
              <>
                {active ? (
                  <p role="status" className="text-sm font-medium">
                    {t("proBilling.activeUntil", { date: date(expires!) })}
                  </p>
                ) : expires ? (
                  <p className="text-sm">{t("proBilling.expired", { date: date(expires) })}</p>
                ) : null}
                {order?.status === "reported" ? (
                  <p role="status" className="text-sm">
                    {t("proBilling.reported")}
                  </p>
                ) : order && checkout ? (
                  <>
                    <p className="text-sm">{t("proBilling.recipient")}: csnitari</p>
                    <p className="text-xs text-muted-foreground">{t("proBilling.referenceHint")}</p>
                    <code className="block break-all rounded-xl border p-3 text-xs">
                      LS-{order.id}
                    </code>
                    <Button
                      variant="glass"
                      size="sm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(`LS-${order.id}`);
                          toast.success(t("proBilling.copied"));
                        } catch {
                          failed();
                        }
                      }}
                    >
                      {t("proBilling.copy")}
                    </Button>
                    <Button variant="live" className="w-full" asChild>
                      <a href={checkout} target="_blank" rel="noopener noreferrer">
                        {t("payment.pay", { amount: formatPrice(order.amount_cents, locale) })} ↗
                      </a>
                    </Button>
                    <p className="text-xs text-muted-foreground">{t("proBilling.returnHint")}</p>
                    <Button
                      variant="glass"
                      className="w-full"
                      disabled={billing.report.isPending}
                      onClick={() => {
                        if (window.confirm(t("payment.reportConfirm")))
                          billing.report.mutate(order.id, { onError: failed });
                      }}
                    >
                      {t("payment.iPaid")}
                    </Button>
                  </>
                ) : offer?.enabled ? (
                  <>
                    {billing.orders.data?.some(
                      (o) => o.user_id === user?.id && o.status === "declined",
                    ) ? (
                      <p className="text-sm">{t("proBilling.declined")}</p>
                    ) : null}
                    <Button
                      variant="live"
                      className="w-full"
                      disabled={
                        billing.create.isPending ||
                        billing.orders.isLoading ||
                        billing.access.isLoading
                      }
                      onClick={() => billing.create.mutate(undefined, { onError: failed })}
                    >
                      {active ? t("proBilling.extend") : t("proBilling.start")}
                    </Button>
                  </>
                ) : (
                  <p>{t("proBilling.paused")}</p>
                )}
              </>
            )}
          </GlassCard>
        </Section>
      )}
      {isAdmin && offer ? (
        <Section title={t("proBilling.adminTitle")}>
          <GlassCard className="space-y-3">
            <p className="text-sm">€15 · 30 {t("proBilling.days")} · revolut.me/csnitari</p>
            <p className="text-xs text-muted-foreground">{t("proBilling.launchHint")}</p>
            {!offer.enabled ? (
              <>
                <Label htmlFor="pro-payment-terms">{t("proBilling.paymentTerms")}</Label>
                <Textarea
                  id="pro-payment-terms"
                  maxLength={2000}
                  value={terms}
                  onChange={(e) => setTermsInput(e.target.value)}
                />
                <Label htmlFor="pro-contact">{t("proBilling.contact")}</Label>
                <Input
                  id="pro-contact"
                  maxLength={200}
                  value={contact}
                  onChange={(e) => setContactInput(e.target.value)}
                />
              </>
            ) : null}
            <Button
              variant="glass"
              disabled={
                billing.sales.isPending || (!offer.enabled && (!terms.trim() || !contact.trim()))
              }
              onClick={() => {
                if (window.confirm(t("proBilling.launchConfirm")))
                  billing.sales.mutate(
                    { enabled: !offer.enabled, terms, contact },
                    { onError: failed },
                  );
              }}
            >
              {offer.enabled ? t("proBilling.pauseSales") : t("proBilling.enableSales")}
            </Button>
            <h3 className="text-sm font-semibold">{t("proBilling.pendingTitle")}</h3>
            {billing.pending.isError ? (
              <p role="alert">{t("proBilling.unavailable")}</p>
            ) : billing.pending.data?.length === 0 ? (
              <p className="text-xs">{t("proBilling.noPending")}</p>
            ) : (
              billing.pending.data?.map((item) => (
                <div key={item.id} className="space-y-2 rounded-2xl border p-3">
                  <p className="text-sm">
                    {formatPrice(item.amount_cents, locale)} ·{" "}
                    {date(item.reported_at ?? item.created_at)}
                  </p>
                  <p className="break-all text-xs">LS-{item.id}</p>
                  <p className="break-all text-xs">User: {item.user_id}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="glass"
                      size="sm"
                      disabled={billing.review.isPending}
                      onClick={() => {
                        if (window.confirm(t("proBilling.confirmReceipt")))
                          billing.review.mutate(
                            { id: item.id, confirm: true },
                            { onError: failed },
                          );
                      }}
                    >
                      {t("proBilling.confirm")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={billing.review.isPending}
                      onClick={() => {
                        if (window.confirm(t("proBilling.declineConfirm")))
                          billing.review.mutate(
                            { id: item.id, confirm: false },
                            { onError: failed },
                          );
                      }}
                    >
                      {t("payment.decline")}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </GlassCard>
        </Section>
      ) : null}
    </>
  );
}
