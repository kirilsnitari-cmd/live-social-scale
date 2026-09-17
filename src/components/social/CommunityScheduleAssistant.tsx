/**
 * Host tool: paste a schedule, get event proposals to review.
 *
 * The assistant NEVER publishes anything by itself. It fills in what the pasted
 * text actually says, marks anything unclear for confirmation, and the host
 * decides per proposal: publish, save as a draft (invisible until approved), or
 * discard. Empty required fields keep the publish button disabled.
 */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarClock, LoaderCircle, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Field } from "@/components/create/primitives";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { getLocale } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";
import { geocodeAddress } from "@/lib/geocode";
import { userMessage } from "@/lib/errors";
import { reviewQueueKey } from "@/lib/community-publishing";
import {
  proposeCommunitySchedule,
  type AssistantProposal,
} from "@/lib/community-assistant.functions";

function copy() {
  const ru = getLocale().startsWith("ru");
  return ru
    ? {
        open: "Помощник расписания",
        title: "Помощник расписания сообщества",
        body: "Вставьте расписание, планы или анонс — помощник предложит события. Ничего не публикуется без вашего решения.",
        placeholder:
          "Например: тренировки по вторникам и четвергам в 19:00 на набережной; 14 марта в 18:30 квиз в кафе Deja Vu…",
        analyze: "Разобрать текст",
        analyzing: "Читаем текст…",
        empty: "В тексте не нашлось событий с понятными данными.",
        proposals: "Предложения",
        confirm: "Требует подтверждения",
        name: "Название",
        date: "Дата",
        start: "Начало",
        end: "Окончание",
        place: "Место",
        capacity: "Ожидается участников",
        description: "Описание",
        publish: "Опубликовать",
        draft: "Сохранить черновик",
        discard: "Убрать",
        published: "Событие опубликовано.",
        saved: "Черновик сохранён — он не виден участникам.",
        failed: "Не удалось сохранить событие.",
        needFields: "Заполните название, дату, время и место.",
      }
    : {
        open: "Schedule assistant",
        title: "Community schedule assistant",
        body: "Paste a schedule, plans or an announcement and the assistant proposes events. Nothing is published without your decision.",
        placeholder:
          "e.g. training every Tuesday and Thursday 19:00 at the seafront; 14 March 18:30 quiz at Deja Vu…",
        analyze: "Read the text",
        analyzing: "Reading the text…",
        empty: "No events with clear details were found in this text.",
        proposals: "Proposals",
        confirm: "Needs confirmation",
        name: "Title",
        date: "Date",
        start: "Start",
        end: "End",
        place: "Place",
        capacity: "Expected participants",
        description: "Description",
        publish: "Publish",
        draft: "Save as draft",
        discard: "Discard",
        published: "Event published.",
        saved: "Draft saved — members cannot see it yet.",
        failed: "Could not save this event.",
        needFields: "Fill in the title, date, time and place.",
      };
}

const FIELD_LABELS: Record<string, string> = {
  date: "date",
  start_time: "start",
  end_time: "end",
  place: "place",
  name: "title",
  capacity: "capacity",
};

export function CommunityScheduleAssistant({
  communityId,
  communityName,
}: {
  communityId: string;
  communityName: string;
}) {
  const text = copy();
  const { user } = useAuth();
  const { city, center } = useCity();
  const queryClient = useQueryClient();
  const propose = useServerFn(proposeCommunitySchedule);
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [proposals, setProposals] = useState<AssistantProposal[] | null>(null);

  const analyze = useMutation({
    mutationFn: async () =>
      propose({
        data: { communityId, text: notes.trim(), locale: getLocale() },
      }),
    onSuccess: (result) => {
      setProposals(result.proposals);
      if (!result.proposals.length) toast.message(text.empty);
    },
    onError: (error: Error) => toast.error(userMessage(error)),
  });

  const save = useMutation({
    mutationFn: async (input: { proposal: AssistantProposal; asDraft: boolean }) => {
      const { proposal, asDraft } = input;
      const startsAt = new Date(`${proposal.date}T${proposal.startTime}`);
      if (!proposal.name.trim() || !proposal.place.trim() || Number.isNaN(startsAt.getTime())) {
        throw new Error(text.needFields);
      }
      const endsAt = proposal.endTime
        ? new Date(`${proposal.date}T${proposal.endTime}`)
        : new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);

      // A real point only — never an invented one. Without a match the event is
      // still saved and the host can set the point in the event editor.
      let coords: { lat: number; lng: number } | null = null;
      try {
        const hit = await geocodeAddress(proposal.place.trim(), center);
        if (hit) coords = { lat: hit.lat, lng: hit.lng };
      } catch {
        coords = null;
      }

      const { error } = await supabase.from("events").insert({
        host_id: user!.id,
        name: proposal.name.trim(),
        description: proposal.description.trim() || null,
        place: proposal.place.trim(),
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        capacity: proposal.capacity ? Number(proposal.capacity) : null,
        visibility: "public",
        city: city?.name ?? null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        community_id: communityId,
        show_in_city: false,
        ...(asDraft ? { review_status: "draft" as const } : {}),
      });
      if (error) throw error;
      return asDraft;
    },
    onSuccess: async (asDraft, variables) => {
      setProposals((current) => (current ?? []).filter((p) => p !== variables.proposal));
      toast.success(asDraft ? text.saved : text.published);
      await queryClient.invalidateQueries({ queryKey: ["community"] });
      await queryClient.invalidateQueries({ queryKey: reviewQueueKey(communityId) });
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
    onError: (error: Error) => toast.error(error.message || text.failed),
  });

  const update = (index: number, patch: Partial<AssistantProposal>) =>
    setProposals((current) =>
      (current ?? []).map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button variant="glass" className="w-full">
          <Wand2 className="size-4" aria-hidden />
          {text.open}
        </Button>
      </DrawerTrigger>
      <DrawerContent className="glass mx-auto max-h-[92dvh] max-w-lg overflow-y-auto rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <DrawerHeader className="px-0 text-left">
          <DrawerTitle className="text-base">{text.title}</DrawerTitle>
          <DrawerDescription>{communityName}</DrawerDescription>
        </DrawerHeader>

        <div className="space-y-4 pb-2">
          <p className="text-xs leading-relaxed text-muted-foreground">{text.body}</p>
          <Textarea
            value={notes}
            rows={6}
            maxLength={6000}
            placeholder={text.placeholder}
            onChange={(event) => setNotes(event.target.value)}
          />
          <Button
            variant="gradient"
            className="w-full"
            disabled={notes.trim().length < 10 || analyze.isPending}
            onClick={() => analyze.mutate()}
          >
            {analyze.isPending ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="size-4" aria-hidden />
            )}
            {analyze.isPending ? text.analyzing : text.analyze}
          </Button>

          {proposals?.length ? (
            <div className="space-y-3">
              <p className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
                {text.proposals}
              </p>
              {proposals.map((proposal, index) => {
                const ready =
                  proposal.name.trim().length > 1 &&
                  proposal.place.trim().length > 1 &&
                  Boolean(proposal.date) &&
                  Boolean(proposal.startTime);
                return (
                  <div
                    key={`${proposal.name}-${index}`}
                    className="space-y-3 rounded-3xl border border-border bg-surface p-3"
                  >
                    {proposal.needsConfirmation.length ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone="warning">
                          <CalendarClock className="size-3" aria-hidden />
                          {text.confirm}
                        </StatusBadge>
                        {proposal.needsConfirmation.map((field) => (
                          <span key={field} className="text-[0.7rem] text-muted-foreground">
                            {FIELD_LABELS[field] ?? field}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <Field label={text.name}>
                      <Input
                        value={proposal.name}
                        maxLength={80}
                        onChange={(event) => update(index, { name: event.target.value })}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label={text.date}>
                        <Input
                          type="date"
                          value={proposal.date}
                          onChange={(event) => update(index, { date: event.target.value })}
                        />
                      </Field>
                      <Field label={text.capacity}>
                        <Input
                          type="number"
                          min={2}
                          max={500}
                          value={proposal.capacity}
                          onChange={(event) => update(index, { capacity: event.target.value })}
                        />
                      </Field>
                      <Field label={text.start}>
                        <Input
                          type="time"
                          value={proposal.startTime}
                          onChange={(event) => update(index, { startTime: event.target.value })}
                        />
                      </Field>
                      <Field label={text.end}>
                        <Input
                          type="time"
                          value={proposal.endTime}
                          onChange={(event) => update(index, { endTime: event.target.value })}
                        />
                      </Field>
                    </div>
                    <Field label={text.place}>
                      <Input
                        value={proposal.place}
                        maxLength={160}
                        onChange={(event) => update(index, { place: event.target.value })}
                      />
                    </Field>
                    <Field label={text.description}>
                      <Textarea
                        value={proposal.description}
                        rows={2}
                        maxLength={280}
                        onChange={(event) => update(index, { description: event.target.value })}
                      />
                    </Field>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="social"
                        size="sm"
                        className="min-w-0 flex-1"
                        disabled={!ready || save.isPending}
                        onClick={() => save.mutate({ proposal, asDraft: false })}
                      >
                        <span className="truncate">{text.publish}</span>
                      </Button>
                      <Button
                        variant="glass"
                        size="sm"
                        className="min-w-0 flex-1"
                        disabled={!ready || save.isPending}
                        onClick={() => save.mutate({ proposal, asDraft: true })}
                      >
                        <span className="truncate">{text.draft}</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setProposals((current) =>
                            (current ?? []).filter((_, i) => i !== index),
                          )
                        }
                        aria-label={text.discard}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
