import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { GlassCard } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { useEventPayment } from "@/lib/event-payments";
import { paymentLink, priceCents, formatPrice } from "@/lib/payment-links";

type Attendee = { id: string; display_name: string | null };
export function EventPaymentPanel({
  eventId,
  isHost = false,
  going = false,
  active = true,
  attendees = [],
}: {
  eventId: string;
  isHost?: boolean;
  going?: boolean;
  active?: boolean;
  attendees?: Attendee[];
}) {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const payment = useEventPayment(eventId, user?.id, isHost);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("link");
  const [url, setUrl] = useState("");
  const [recipient, setRecipient] = useState("");
  const [instructions, setInstructions] = useState("");
  const terms = payment.terms.data;
  const reports = payment.reports.data ?? [];
  const allAttendees = payment.roster.data ?? attendees;
  const mine = reports.find((r) => r.user_id === user?.id);
  const safeLink = terms?.payment_url ? paymentLink(terms.payment_url) : null;
  const locked = reports.length > 0;
  const fail = (error: Error) =>
    toast.error(
      error.message.includes("pro_required")
        ? t("proBilling.required")
        : t(error.message.includes("payment_terms_locked") ? "payment.locked" : "payment.failed"),
    );
  const edit = () => {
    setAmount(terms ? String(terms.amount_cents / 100) : "");
    setMethod(terms?.method ?? "link");
    setUrl(terms?.payment_url ?? "");
    setRecipient(terms?.recipient ?? "");
    setInstructions(terms?.instructions ?? "");
    setEditing(true);
  };
  const save = (remove = false) => {
    const cents = priceCents(amount);
    const link = method === "link" ? paymentLink(url) : null;
    if (
      !remove &&
      (cents === null || !recipient.trim() || !instructions.trim() || (method === "link" && !link))
    ) {
      toast.error(t("payment.invalid"));
      return;
    }
    payment.save.mutate(
      { amount: remove ? null : cents, method, url: link, recipient, instructions },
      {
        onSuccess: () => {
          setEditing(false);
          toast.success(t("payment.saved"));
        },
        onError: fail,
      },
    );
  };
  if (payment.terms.isLoading)
    return (
      <p className="py-3 text-xs text-muted-foreground" role="status">
        {t("payment.loading")}
      </p>
    );
  if (payment.terms.isError)
    return (
      <GlassCard>
        <p className="text-sm">{t("payment.unavailable")}</p>
        <Button variant="glass" size="sm" onClick={() => void payment.terms.refetch()}>
          {t("payment.retry")}
        </Button>
      </GlassCard>
    );
  if (!terms && !isHost) return null;
  const statusText = (status?: string) =>
    t(
      status === "confirmed"
        ? "payment.confirmed"
        : status === "reported"
          ? "payment.reported"
          : status === "declined"
            ? "payment.declined"
            : "payment.pending",
    );
  return (
    <GlassCard className="my-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{t("payment.title")}</h2>
        {isHost && !editing ? (
          <Button
            variant="glass"
            size="sm"
            disabled={payment.reports.isLoading || payment.reports.isError || locked}
            onClick={edit}
          >
            {t("payment.configure")}
          </Button>
        ) : null}
      </div>
      {editing ? (
        <div className="space-y-3">
          <div>
            <Label htmlFor="payment-amount">{t("payment.amount")}</Label>
            <Input
              id="payment-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="15.00"
            />
          </div>
          {payment.save.error?.message.includes("pro_required") ? (
            <Button variant="glass" asChild>
              <Link to="/settings">LiveSocial Pro</Link>
            </Button>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant={method === "link" ? "live" : "glass"}
              onClick={() => setMethod("link")}
            >
              {t("payment.linkMethod")}
            </Button>
            <Button
              variant={method === "on_site" ? "live" : "glass"}
              onClick={() => setMethod("on_site")}
            >
              {t("payment.onSite")}
            </Button>
          </div>
          {method === "link" ? (
            <div>
              <Label htmlFor="payment-url">{t("payment.url")}</Label>
              <Input
                id="payment-url"
                type="url"
                maxLength={2000}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://revolut.me/…"
              />
              <p className="text-xs text-muted-foreground">{t("payment.providers")}</p>
            </div>
          ) : null}
          <div>
            <Label htmlFor="payment-recipient">{t("payment.recipient")}</Label>
            <Input
              id="payment-recipient"
              maxLength={100}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="payment-instructions">{t("payment.instructions")}</Label>
            <Textarea
              id="payment-instructions"
              maxLength={500}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t("payment.instructionsHint")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="live" disabled={payment.save.isPending} onClick={() => save()}>
              {t("payment.save")}
            </Button>
            <Button
              variant="glass"
              disabled={payment.save.isPending}
              onClick={() => setEditing(false)}
            >
              {t("payment.close")}
            </Button>
            {terms ? (
              <Button
                variant="outline"
                disabled={payment.save.isPending}
                onClick={() => save(true)}
              >
                {t("payment.remove")}
              </Button>
            ) : null}
          </div>
        </div>
      ) : terms ? (
        <>
          <p className="text-lg font-semibold">{formatPrice(terms.amount_cents, locale)}</p>
          <p className="text-sm">
            {t("payment.recipient")}: {terms.recipient}
          </p>
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">{terms.instructions}</p>
          <p className="text-xs text-muted-foreground">{t("payment.bookingNotice")}</p>
          {terms.method === "on_site" ? <p className="text-sm">{t("payment.onSite")}</p> : null}
          {!isHost &&
          going &&
          active &&
          payment.reports.isSuccess &&
          (!mine || mine.status === "declined") &&
          terms.method === "link" &&
          safeLink ? (
            <>
              <Button variant="live" className="w-full" asChild>
                <a href={safeLink} target="_blank" rel="noopener noreferrer">
                  {t("payment.pay", { amount: formatPrice(terms.amount_cents, locale) })} ↗
                </a>
              </Button>
              <p className="break-all text-xs text-muted-foreground">
                {new URL(safeLink).hostname} · {t("payment.external")}
              </p>
              <Button
                variant="glass"
                className="w-full"
                disabled={
                  payment.report.isPending || payment.reports.isLoading || payment.reports.isError
                }
                onClick={() => {
                  if (window.confirm(t("payment.reportConfirm")))
                    payment.report.mutate(undefined, { onError: fail });
                }}
              >
                {t("payment.iPaid")}
              </Button>
            </>
          ) : null}
          {!isHost && !going && !mine && active ? (
            <p className="text-sm text-muted-foreground">{t("payment.joinFirst")}</p>
          ) : null}
          {!active ? (
            <p className="text-sm text-muted-foreground">{t("payment.inactive")}</p>
          ) : null}
          {!isHost && user ? (
            payment.reports.isError ? (
              <p role="alert" className="text-sm">
                {t("payment.statusUnavailable")}
              </p>
            ) : (
              <p role="status" className="text-sm font-medium">
                {payment.reports.isLoading ? t("payment.loading") : statusText(mine?.status)}
              </p>
            )
          ) : null}
          {isHost ? (
            <>
              {locked ? (
                <p className="text-xs text-muted-foreground">{t("payment.locked")}</p>
              ) : null}
              <h3 className="text-sm font-semibold">{t("payment.participants")}</h3>
              {payment.reports.isError ? (
                <p role="alert">{t("payment.statusUnavailable")}</p>
              ) : (
                [...new Set([...allAttendees.map((a) => a.id), ...reports.map((r) => r.user_id)])]
                  .filter((id) => id !== user?.id)
                  .map((id) => {
                    const record = reports.find((r) => r.user_id === id);
                    return (
                      <div key={id} className="space-y-2 rounded-2xl border p-3">
                        <p className="break-words text-sm">
                          {allAttendees.find((a) => a.id === id)?.display_name ||
                            t("payment.formerParticipant")}
                        </p>
                        <p className="break-all text-[0.65rem] text-muted-foreground">ID: {id}</p>
                        <p className="text-xs text-muted-foreground">
                          {statusText(record?.status)}
                        </p>
                        {record?.status !== "confirmed" &&
                        (record || terms.method === "on_site") ? (
                          <Button
                            size="sm"
                            variant="glass"
                            disabled={payment.review.isPending}
                            onClick={() => {
                              if (window.confirm(t("payment.reviewConfirm")))
                                payment.review.mutate(
                                  { userId: id, confirm: true },
                                  { onError: fail },
                                );
                            }}
                          >
                            {t("payment.confirm")}
                          </Button>
                        ) : null}
                        {record && record.status !== "declined" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={payment.review.isPending}
                            onClick={() => {
                              if (window.confirm(t("payment.declineConfirm")))
                                payment.review.mutate(
                                  { userId: id, confirm: false },
                                  { onError: fail },
                                );
                            }}
                          >
                            {t("payment.decline")}
                          </Button>
                        ) : null}
                      </div>
                    );
                  })
              )}
            </>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t("payment.setupHint")}</p>
      )}
    </GlassCard>
  );
}
