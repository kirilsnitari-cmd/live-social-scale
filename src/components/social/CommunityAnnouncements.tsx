import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, intlLocale } from "@/i18n";
import { useCommunitySchedule } from "@/lib/community-schedule";
import {
  useAnnouncements,
  useDeleteAnnouncement,
  usePublishAnnouncement,
  useCommunityRequest,
} from "@/lib/community-announcements";

export function CommunityAnnouncements({
  communityId,
  canPublish,
  focusId,
}: {
  communityId: string;
  canPublish: boolean;
  focusId?: string;
}) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const list = useAnnouncements(communityId, user?.id, focusId);
  const publish = usePublishAnnouncement(communityId, user?.id);
  const remove = useDeleteAnnouncement(communityId);
  const respond = useCommunityRequest(communityId);
  const schedule = useCommunitySchedule(communityId, user?.id);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<"members" | "event_attendees">("members");
  const [eventId, setEventId] = useState("");
  const [needsHelp, setNeedsHelp] = useState(false);
  const items = list.data ?? [];
  useEffect(() => {
    if (focusId && list.data?.some((i) => i.id === focusId))
      document
        .getElementById(`announcement-${focusId}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focusId, list.data]);
  const fail = (error: Error) =>
    toast.error(
      t(
        error.message.includes("request_already_claimed")
          ? "requests.claimed"
          : error.message.includes("message_rate_limit")
            ? "requests.rateLimit"
            : "requests.failed",
      ),
    );
  const act = (id: string, action: "help" | "withdraw" | "resolve" | "reopen") =>
    respond.mutate({ id, action }, { onError: fail });
  if (!user) return null;
  return (
    <Section title={t("requests.title")}>
      <div className="space-y-3">
        {canPublish ? (
          <Button
            variant="glass"
            className="w-full"
            disabled={list.isError || list.isLoading}
            onClick={() => {
              const first = schedule.data?.[0];
              setAudience(first ? "event_attendees" : "members");
              setEventId(first?.id ?? "");
              setOpen(true);
            }}
          >
            <Megaphone className="size-4" aria-hidden />
            {t("requests.compose")}
          </Button>
        ) : null}
        {list.isError ? (
          <GlassCard>
            <p className="text-sm">{t("requests.unavailable")}</p>
            <Button variant="glass" onClick={() => void list.refetch()}>
              {t("common.retry")}
            </Button>
          </GlassCard>
        ) : null}
        {open ? (
          <GlassCard className="space-y-3">
            <Label>{t("requests.audience")}</Label>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={audience === "event_attendees" ? "live" : "glass"}
                onClick={() => setAudience("event_attendees")}
              >
                {t("requests.eventAudience")}
              </Button>
              <Button
                variant={audience === "members" ? "live" : "glass"}
                onClick={() => setAudience("members")}
              >
                {t("requests.allAudience")}
              </Button>
            </div>
            {audience === "event_attendees" ? (
              <div>
                <Label htmlFor="request-event">{t("requests.event")}</Label>
                <select
                  id="request-event"
                  className="w-full rounded-xl border bg-background p-3 text-sm"
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                >
                  <option value="">{t("requests.chooseEvent")}</option>
                  {schedule.data?.map((e) => (
                    <option key={e.id} value={e.id}>
                      {new Intl.DateTimeFormat(intlLocale[locale], {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(e.starts_at))}{" "}
                      · {e.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <Label htmlFor="request-subject">{t("requests.subject")}</Label>
            <Input
              id="request-subject"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Label htmlFor="request-message">{t("requests.message")}</Label>
            <Textarea
              id="request-message"
              maxLength={600}
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t("requests.placeholder")}
            />
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="request-help">{t("requests.needsHelp")}</Label>
              <Switch id="request-help" checked={needsHelp} onCheckedChange={setNeedsHelp} />
            </div>
            <p className="text-xs text-muted-foreground">{t("requests.delivery")}</p>
            <div className="flex gap-2">
              <Button
                variant="live"
                disabled={
                  publish.isPending ||
                  (!title.trim() && !body.trim()) ||
                  (audience === "event_attendees" && !eventId)
                }
                onClick={() => {
                  const subject = title.trim() || body.trim().split("\n")[0].slice(0, 120);
                  publish.mutate(
                    {
                      title: subject,
                      body: body.trim() === subject ? null : body,
                      audience,
                      eventId: audience === "event_attendees" ? eventId : null,
                      needsHelp,
                    },
                    {
                      onSuccess: () => {
                        setOpen(false);
                        setTitle("");
                        setBody("");
                        setNeedsHelp(false);
                        toast.success(t("requests.published"));
                      },
                      onError: fail,
                    },
                  );
                }}
              >
                {t("requests.publish")}
              </Button>
              <Button variant="glass" disabled={publish.isPending} onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </Button>
            </div>
          </GlassCard>
        ) : null}
        {focusId && !list.isLoading && !list.isError && !items.some((i) => i.id === focusId) ? (
          <p className="text-sm">{t("requests.notFound")}</p>
        ) : null}
        {items.map((item) => (
          <div id={`announcement-${item.id}`} key={item.id}>
            <GlassCard className={`space-y-2 ${item.id === focusId ? "border-social/60" : ""}`}>
              <p className="text-xs text-muted-foreground">
                {t(
                  item.audience === "event_attendees"
                    ? "requests.eventAudience"
                    : "requests.allAudience",
                )}
              </p>
              <h3 className="break-words text-sm font-semibold">{item.title}</h3>
              {item.body ? (
                <p className="whitespace-pre-wrap break-words text-sm">{item.body}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {new Intl.DateTimeFormat(intlLocale[locale], {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(item.created_at))}
              </p>
              {item.resolved_at ? (
                <p role="status" className="text-sm font-medium">
                  ✓ {t("requests.resolved")}
                </p>
              ) : item.helper_id ? (
                <p role="status" className="text-sm">
                  🙋{" "}
                  {item.helper_name
                    ? t("requests.helper", { name: item.helper_name })
                    : t("requests.someoneHelps")}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {item.needs_help && !item.resolved_at && item.author_id !== user.id ? (
                  <Button
                    variant="glass"
                    size="sm"
                    disabled={
                      respond.isPending || Boolean(item.helper_id && item.helper_id !== user.id)
                    }
                    onClick={() => act(item.id, item.helper_id === user.id ? "withdraw" : "help")}
                  >
                    {t(
                      item.helper_id === user.id
                        ? "requests.withdraw"
                        : item.helper_id
                          ? "requests.claimed"
                          : "requests.help",
                    )}
                  </Button>
                ) : null}
                {canPublish && item.needs_help ? (
                  <Button
                    variant="glass"
                    size="sm"
                    disabled={respond.isPending}
                    onClick={() => act(item.id, item.resolved_at ? "reopen" : "resolve")}
                  >
                    {t(item.resolved_at ? "requests.reopen" : "requests.resolve")}
                  </Button>
                ) : null}
                {item.author_id === user.id ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(t("requests.deleteConfirm")))
                        remove.mutate(item.id, { onError: fail });
                    }}
                  >
                    {t("ui.k87")}
                  </Button>
                ) : null}
              </div>
            </GlassCard>
          </div>
        ))}
      </div>
    </Section>
  );
}
