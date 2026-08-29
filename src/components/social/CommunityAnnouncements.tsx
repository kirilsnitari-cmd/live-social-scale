/**
 * Announcements block on the community page + the host publish form.
 *
 * Publishing writes one row; the database trigger delivers it to the audience's
 * Notification Center. Members only ever see the list.
 */
import { useState } from "react";
import { Megaphone, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, systemIntlLocale } from "@/i18n";
import {
import { userMessage } from "@/lib/errors";
  useAnnouncements,
  useDeleteAnnouncement,
  usePublishAnnouncement,
} from "@/lib/community-announcements";

function formatWhen(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat(systemIntlLocale(), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function CommunityAnnouncements({
  communityId,
  canPublish,
}: {
  communityId: string;
  canPublish: boolean;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const list = useAnnouncements(communityId);
  const publish = usePublishAnnouncement(communityId, user?.id);
  const remove = useDeleteAnnouncement(communityId);
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const items = list.data ?? [];
  // Empty + no publishing rights = nothing useful to render at all.
  if (!items.length && !canPublish) return null;

  return (
    <Section title={t("communityAnnouncements.k1")}>
      <div className="grid gap-3">
        {items.map((item) => (
          <GlassCard key={item.id} className="space-y-1.5">
            <p className="text-social flex items-center gap-1.5 text-[0.65rem] font-semibold tracking-wide uppercase">
              <Megaphone className="size-3.5" aria-hidden />
              {item.audience === "event_attendees"
                ? t("communityAnnouncements.k2")
                : t("communityAnnouncements.k3")}
            </p>
            <p className="text-sm font-semibold">{item.title}</p>
            {item.body ? <p className="text-xs text-muted-foreground">{item.body}</p> : null}
            <p className="text-[0.65rem] text-muted-foreground">{formatWhen(item.created_at)}</p>
            {item.author_id === user?.id ? (
              <button
                type="button"
                onClick={() =>
                  remove.mutate(item.id, {
                    onSuccess: () => toast.success(t("communityAnnouncements.k4")),
                    onError: (error: Error) => toast.error(userMessage(error)),
                  })
                }
                className="inline-flex items-center gap-1 text-[0.65rem] text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3" aria-hidden />
                {t("ui.k87")}
              </button>
            ) : null}
          </GlassCard>
        ))}

        {!items.length && canPublish ? (
          <p className="text-xs text-muted-foreground">{t("ui.k88")}</p>
        ) : null}

        {canPublish ? (
          composerOpen ? (
            <GlassCard className="space-y-2">
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t("communityAnnouncements.k5")}
                maxLength={120}
              />
              <Textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder={t("communityAnnouncements.k6")}
                rows={3}
                maxLength={600}
              />
              <div className="flex gap-2">
                <Button
                  variant="social"
                  className="flex-1"
                  disabled={publish.isPending || !title.trim()}
                  onClick={() =>
                    publish.mutate(
                      { title, body },
                      {
                        onSuccess: () => {
                          toast.success(t("communityAnnouncements.k7"));
                          setTitle("");
                          setBody("");
                          setComposerOpen(false);
                        },
                        onError: (error: Error) => toast.error(userMessage(error)),
                      },
                    )
                  }
                >
                  <Send className="size-4" aria-hidden />
                  {publish.isPending ? t("communityActions.k8") : t("communityAnnouncements.k9")}
                </Button>
                <Button variant="glass" onClick={() => setComposerOpen(false)}>
                  {t("ui.k89")}
                </Button>
              </div>
            </GlassCard>
          ) : (
            <Button variant="glass" className="w-full" onClick={() => setComposerOpen(true)}>
              <Megaphone className="size-4" aria-hidden />
              {t("ui.k90")}
            </Button>
          )
        ) : null}
      </div>
    </Section>
  );
}
