import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, MapPin, Users, X } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import {
  useEventMutations,
  useEventParticipants,
  useEvents,
  type EventRow,
} from "@/lib/objects";

export const Route = createFileRoute("/events")({
  head: () => ({
    meta: [
      { title: "События — Live Social" },
      {
        name: "description",
        content:
          "Ближайшие события Live Social в Лимассоле: забеги, встречи и активности рядом с вами.",
      },
      { property: "og:title", content: "События — Live Social" },
      {
        property: "og:description",
        content: "Присоединяйтесь к живым событиям рядом — офлайн, а не в переписке.",
      },
    ],
  }),
  component: EventsPage,
});

export function DiscoverTabs({ active }: { active: "communities" | "events" | "places" }) {
  const tabs = [
    { to: "/communities", label: "Сообщества", id: "communities" as const },
    { to: "/events", label: "События", id: "events" as const },
    { to: "/places", label: "Места", id: "places" as const },
  ];
  return (
    <div className="flex gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          to={tab.to}
          className={
            active === tab.id
              ? "bg-social text-social-foreground rounded-full px-3.5 py-1.5 text-xs font-medium"
              : "glass rounded-full px-3.5 py-1.5 text-xs font-medium text-muted-foreground"
          }
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function EventsPage() {
  const { user } = useAuth();
  const events = useEvents(user?.id);
  const [openEvent, setOpenEvent] = useState<EventRow | null>(null);

  return (
    <AppShell title="События" subtitle="Ближайшие активности рядом">
      <div className="mt-2">
        <DiscoverTabs active="events" />
      </div>

      <Section title="Скоро" hint={events.isLoading ? "Загрузка…" : undefined}>
        <div className="grid gap-3">
          {(events.data ?? []).map((event) => (
            <EventCard
              key={event.id}
              event={event}
              userId={user?.id}
              onOpen={() => setOpenEvent(event)}
            />
          ))}

          {!events.isLoading && (events.data?.length ?? 0) === 0 ? (
            <EmptyState
              title="Событий пока нет"
              description="Создайте первое событие через «+» — оно сразу появится на карте."
            />
          ) : null}
        </div>
      </Section>

      <EventSheet
        event={openEvent}
        userId={user?.id}
        onOpenChange={(open) => !open && setOpenEvent(null)}
      />
    </AppShell>
  );
}

function EventCard({
  event,
  userId,
  onOpen,
}: {
  event: EventRow;
  userId?: string;
  onOpen: () => void;
}) {
  const { join, leave } = useEventMutations(userId);
  const full = event.capacity != null && event.participants >= event.capacity && !event.joined;

  return (
    <GlassCard className="space-y-3">
      <button type="button" className="w-full text-left" onClick={onOpen}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{event.name}</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5 text-live" aria-hidden />
              {formatWhen(event.starts_at)}
            </p>
            <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <MapPin className="size-3.5 text-social" aria-hidden />
              {event.place}
            </p>
          </div>
          <span className="bg-social/15 text-social shrink-0 rounded-full px-2.5 py-1 text-[0.65rem]">
            {event.participants}
            {event.capacity ? `/${event.capacity}` : ""} чел.
          </span>
        </div>
      </button>

      {event.isHost ? (
        <p className="text-[0.65rem] text-muted-foreground">Вы организатор — управление в профиле</p>
      ) : event.joined ? (
        <Button
          variant="glass"
          size="sm"
          className="w-full"
          disabled={leave.isPending}
          onClick={() =>
            leave.mutate(event.id, { onSuccess: () => toast.success("Участие отменено") })
          }
        >
          Отменить участие
        </Button>
      ) : (
        <Button
          variant="live"
          size="sm"
          className="w-full"
          disabled={join.isPending || full}
          onClick={() =>
            join.mutate(event.id, {
              onSuccess: () => toast.success("Вы записаны"),
              onError: (error: Error) => toast.error(error.message),
            })
          }
        >
          {full ? "Мест нет" : "Пойду"}
        </Button>
      )}
    </GlassCard>
  );
}

function EventSheet({
  event,
  userId,
  onOpenChange,
}: {
  event: EventRow | null;
  userId?: string;
  onOpenChange: (open: boolean) => void;
}) {
  const participants = useEventParticipants(event?.id);
  const { leave: removeSelf } = useEventMutations(userId);

  return (
    <Drawer open={Boolean(event)} onOpenChange={onOpenChange}>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {event ? (
          <div className="space-y-4 pt-2">
            <DrawerTitle className="text-base">{event.name}</DrawerTitle>
            <p className="text-xs text-muted-foreground">
              {formatWhen(event.starts_at)} · {event.place}
            </p>
            {event.description ? (
              <p className="text-sm text-muted-foreground">{event.description}</p>
            ) : null}

            <div className="space-y-2">
              <p className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
                Участники ({event.participants})
              </p>
              {(participants.data ?? []).map((person) => (
                <div key={person.id} className="glass flex items-center gap-2 rounded-2xl px-3 py-2">
                  <Users className="size-3.5 text-social" aria-hidden />
                  <span className="truncate text-sm">{person.display_name ?? "Участник"}</span>
                </div>
              ))}
              {(participants.data?.length ?? 0) === 0 ? (
                <p className="text-xs text-muted-foreground">Пока никто не записался.</p>
              ) : null}
            </div>

            {event.joined && !event.isHost ? (
              <Button
                variant="glass"
                className="w-full"
                onClick={() =>
                  removeSelf.mutate(event.id, {
                    onSuccess: () => {
                      toast.success("Участие отменено");
                      onOpenChange(false);
                    },
                  })
                }
              >
                <X className="size-4" aria-hidden /> Отменить участие
              </Button>
            ) : null}
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
