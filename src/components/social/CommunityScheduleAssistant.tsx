/** Community Copilot: AI creates reviewable proposals and never publishes by itself. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Repeat2,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import { PosterImportForm } from "@/components/create/PosterImportForm";
import { Field } from "@/components/create/primitives";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { getLocale } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { reviewQueueKey } from "@/lib/community-publishing";
import { useCity } from "@/lib/city";
import { userMessage } from "@/lib/errors";
import type { ImportedEventDraft } from "@/lib/event-import";
import { geocodeAddress } from "@/lib/geocode";
import {
  proposeCommunitySchedule,
  type AssistantProposal,
} from "@/lib/community-assistant.functions";

type Step = "input" | "analysis" | "results";
type RecurrenceDraft = {
  firstDate: string;
  lastDate: string;
  weeks: string;
  startTime: string;
  endTime: string;
};

const emptyRecurrence = (proposal: AssistantProposal): RecurrenceDraft => ({
  firstDate: proposal.date,
  lastDate: "",
  weeks: "4",
  startTime: proposal.startTime,
  endTime: proposal.endTime,
});

function copy() {
  const ru = getLocale().startsWith("ru");
  return ru
    ? {
        open: "Community Copilot",
        title: "Превратите планы сообщества в события",
        subtitle: "Вставьте расписание, анонс или загрузите афишу. AI подготовит черновики.",
        placeholder: "Вставьте расписание, сообщение из Telegram или анонс…",
        example: "Например: Йога каждый вторник и четверг в 19:00 в парке Молос.",
        create: "Создать черновики событий",
        scan: "Сканировать афишу с AI",
        reading: [
          "Читаем ваши планы…",
          "Ищем даты, места и активности…",
          "Готовим черновики событий…",
        ],
        found: (n: number) =>
          `${n} ${n === 1 ? "черновик события найден" : "черновика событий найдено"}`,
        recurringCount: (n: number) => `${n} повторяющихся`,
        confirmCount: (n: number) => `${n} требует уточнения`,
        ready: "Готово к проверке",
        confirm: "Нужно уточнить",
        recurring: "Повторяющееся событие",
        detected: "Обнаружено повторяющееся расписание",
        firstDate: "Первая дата",
        lastDate: "Последняя дата",
        orWeeks: "или недель",
        start: "Начало",
        end: "Окончание",
        generate: "Создать серию",
        name: "Название",
        date: "Дата",
        place: "Место",
        capacity: "Лимит участников (необязательно)",
        description: "Описание",
        review: (n: number) => `Проверить ${n} событий`,
        saveAll: "Сохранить черновики",
        publish: "Опубликовать",
        save: "Сохранить черновик",
        discard: "Удалить",
        saved: "Черновик сохранён.",
        published: "Событие опубликовано.",
        savedAll: "Черновики сохранены.",
        empty: "События с понятными данными не найдены.",
        needFields: "Заполните название, дату, время и место.",
        poster: "Сканирование афиши",
      }
    : {
        open: "Community Copilot",
        title: "Turn your community plans into events",
        subtitle:
          "Paste a schedule, announcement or upload a poster. AI will prepare drafts for you.",
        placeholder: "Paste a schedule, Telegram message or announcement…",
        example: "Example: Yoga every Tuesday and Thursday at 19:00 in Molos Park.",
        create: "Create event drafts",
        scan: "Scan poster with AI",
        reading: [
          "Reading your plans…",
          "Finding dates, places and activities…",
          "Preparing event drafts…",
        ],
        found: (n: number) => `${n} event draft${n === 1 ? "" : "s"} found`,
        recurringCount: (n: number) => `${n} recurring event${n === 1 ? "" : "s"}`,
        confirmCount: (n: number) => `${n} detail${n === 1 ? "" : "s"} need confirmation`,
        ready: "Ready to review",
        confirm: "Needs confirmation",
        recurring: "Recurring event",
        detected: "Recurring schedule detected",
        firstDate: "First date",
        lastDate: "Last date",
        orWeeks: "or weeks",
        start: "Start",
        end: "End",
        generate: "Generate event series",
        name: "Title",
        date: "Date",
        place: "Location",
        capacity: "Participant limit (optional)",
        description: "Description",
        review: (n: number) => `Review ${n} event${n === 1 ? "" : "s"}`,
        saveAll: "Save drafts",
        publish: "Publish",
        save: "Save draft",
        discard: "Discard",
        saved: "Draft saved.",
        published: "Event published.",
        savedAll: "Drafts saved.",
        empty: "No events with clear details were found.",
        needFields: "Fill in the title, date, time and place.",
        poster: "Poster scan",
      };
}

function localParts(value: string) {
  if (!value) return { date: "", time: "" };
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

function proposalFromPoster(draft: ImportedEventDraft): AssistantProposal {
  const start = localParts(draft.startsAt);
  const end = localParts(draft.endsAt);
  const missing = [
    !start.date && "date",
    !start.time && "start_time",
    !draft.place && "place",
  ].filter(Boolean) as string[];
  return {
    name: draft.name,
    description: draft.description,
    date: start.date,
    startTime: start.time,
    endTime: end.time,
    place: draft.place,
    capacity: "",
    needsConfirmation: missing,
    recurrenceWeekdays: [],
    recurrenceLabel: "",
  };
}

function occurrenceDates(config: RecurrenceDraft, weekdays: number[]) {
  if (!config.firstDate || !weekdays.length) return [];
  const first = new Date(`${config.firstDate}T12:00:00`);
  const last = config.lastDate
    ? new Date(`${config.lastDate}T12:00:00`)
    : new Date(
        first.getTime() + Math.max(1, Number(config.weeks) || 1) * 7 * 86_400_000 - 86_400_000,
      );
  const dates: string[] = [];
  for (
    const day = new Date(first);
    day <= last && dates.length < 52;
    day.setDate(day.getDate() + 1)
  ) {
    const isoDay = day.getDay() === 0 ? 7 : day.getDay();
    if (weekdays.includes(isoDay)) dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}

export function CommunityScheduleAssistant({
  communityId,
  communityName,
}: {
  communityId: string;
  communityName: string;
}) {
  const text = useMemo(copy, []);
  const { user } = useAuth();
  const { city, center } = useCity();
  const queryClient = useQueryClient();
  const propose = useServerFn(proposeCommunitySchedule);
  const contentRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("input");
  const [analysisLine, setAnalysisLine] = useState(0);
  const [notes, setNotes] = useState("");
  const [showPoster, setShowPoster] = useState(false);
  const [proposals, setProposals] = useState<AssistantProposal[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [recurrence, setRecurrence] = useState<Record<number, RecurrenceDraft>>({});

  useEffect(() => {
    if (step !== "analysis") return;
    const timer = window.setInterval(() => setAnalysisLine((line) => Math.min(line + 1, 2)), 1100);
    return () => window.clearInterval(timer);
  }, [step]);

  const analyze = useMutation({
    mutationFn: () => propose({ data: { communityId, text: notes.trim(), locale: getLocale() } }),
    onMutate: () => {
      setStep("analysis");
      setAnalysisLine(0);
    },
    onSuccess: (result) => {
      if (!result.proposals.length) {
        setStep("input");
        toast.message(text.empty);
        return;
      }
      setProposals(result.proposals);
      setRecurrence(Object.fromEntries(result.proposals.map((p, i) => [i, emptyRecurrence(p)])));
      setStep("results");
    },
    onError: (error: Error) => {
      setStep("input");
      toast.error(userMessage(error));
    },
  });

  const save = useMutation({
    mutationFn: async ({
      proposal,
      asDraft,
    }: {
      proposal: AssistantProposal;
      asDraft: boolean;
    }) => {
      if (!user) throw new Error("Sign in required");
      const startsAt = new Date(`${proposal.date}T${proposal.startTime}`);
      if (!proposal.name.trim() || !proposal.place.trim() || Number.isNaN(startsAt.getTime()))
        throw new Error(text.needFields);
      const endsAt = proposal.endTime
        ? new Date(`${proposal.date}T${proposal.endTime}`)
        : new Date(startsAt.getTime() + 7_200_000);
      let coords: { lat: number; lng: number } | null = null;
      try {
        const hit = await geocodeAddress(proposal.place.trim(), center);
        if (hit) coords = { lat: hit.lat, lng: hit.lng };
      } catch {
        coords = null;
      }
      const { error } = await supabase.from("events").insert({
        host_id: user.id,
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
      return { proposal, asDraft };
    },
    onSuccess: async ({ proposal, asDraft }) => {
      setProposals((current) => current.filter((item) => item !== proposal));
      toast.success(asDraft ? text.saved : text.published);
      await queryClient.invalidateQueries({ queryKey: ["community"] });
      await queryClient.invalidateQueries({ queryKey: reviewQueueKey(communityId) });
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const update = (index: number, patch: Partial<AssistantProposal>) =>
    setProposals((current) =>
      current.map((item, i) =>
        i === index
          ? {
              ...item,
              ...patch,
              needsConfirmation: item.needsConfirmation.filter(
                (field) =>
                  !Object.keys(patch).some(
                    (key) =>
                      (
                        ({
                          date: "date",
                          startTime: "start_time",
                          place: "place",
                          name: "name",
                        }) as Record<string, string>
                      )[key] === field,
                  ),
              ),
            }
          : item,
      ),
    );
  const isReady = (p: AssistantProposal) =>
    Boolean(
      p.name.trim() && p.date && p.startTime && p.place.trim() && !p.recurrenceWeekdays.length,
    );
  const recurringCount = proposals.filter((p) => p.recurrenceWeekdays.length).length;
  const confirmCount = proposals.filter((p) => p.needsConfirmation.length).length;

  const generateSeries = (index: number) => {
    const source = proposals[index];
    const config = recurrence[index];
    if (!source || !config?.startTime) {
      toast.error(text.needFields);
      return;
    }
    const dates = occurrenceDates(config, source.recurrenceWeekdays);
    if (!dates.length) {
      toast.error(text.needFields);
      return;
    }
    const generated = dates.map((date) => ({
      ...source,
      date,
      startTime: config.startTime,
      endTime: config.endTime,
      recurrenceWeekdays: [],
      recurrenceLabel: source.recurrenceLabel,
      needsConfirmation: source.needsConfirmation.filter(
        (f) => f !== "date" && f !== "start_time" && f !== "recurrence_range",
      ),
    }));
    setProposals((current) => [
      ...current.slice(0, index),
      ...generated,
      ...current.slice(index + 1),
    ]);
    setExpanded(index);
  };

  const saveAllDrafts = async () => {
    const ready = proposals.filter(isReady);
    for (const proposal of ready) await save.mutateAsync({ proposal, asDraft: true });
    if (ready.length) toast.success(text.savedAll);
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) document.body.style.removeProperty("overflow");
      }}
    >
      <DrawerTrigger asChild>
        <Button variant="glass" className="w-full">
          <Wand2 aria-hidden />
          {text.open}
        </Button>
      </DrawerTrigger>
      <DrawerContent
        onOpenAutoFocus={() => document.body.style.setProperty("overflow", "hidden")}
        className={`bg-copilot mx-auto max-h-[90dvh] max-w-lg overflow-hidden rounded-t-[2rem] border-border shadow-[var(--shadow-float)] ${step === "results" ? "h-[90dvh]" : "h-auto"}`}
      >
        <DrawerHeader className="shrink-0 px-5 pt-3 pb-3 text-left">
          <div className="flex items-center gap-2 text-violet">
            <span className="grid size-8 place-items-center rounded-xl bg-violet/10">
              <Wand2 className="size-4" aria-hidden />
            </span>
            <DrawerDescription className="font-semibold text-violet">
              {communityName} · Copilot
            </DrawerDescription>
          </div>
          <DrawerTitle className="mt-2 text-xl leading-tight">{text.title}</DrawerTitle>
          <DrawerDescription className="text-xs leading-relaxed">{text.subtitle}</DrawerDescription>
        </DrawerHeader>

        <div
          ref={contentRef}
          className={`${step === "results" ? "min-h-0 flex-1" : "max-h-[calc(90dvh-9rem)]"} overflow-y-auto overscroll-contain px-4 pb-4`}
        >
          {step === "input" ? (
            <div className="space-y-3">
              {!showPoster ? (
                <>
                  <Textarea
                    value={notes}
                    rows={5}
                    maxLength={6000}
                    placeholder={text.placeholder}
                    onChange={(e) => setNotes(e.target.value)}
                    className="min-h-32 resize-none bg-surface shadow-sm"
                  />
                  <p className="px-1 text-[0.7rem] leading-relaxed text-muted-foreground">
                    {text.example}
                  </p>
                  <Button
                    className="bg-gradient-copilot h-12 w-full text-primary-foreground shadow-[var(--shadow-glow-brand)]"
                    disabled={notes.trim().length < 10}
                    onClick={() => analyze.mutate()}
                  >
                    <Sparkles aria-hidden />
                    {text.create}
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full text-coral"
                    onClick={() => setShowPoster(true)}
                  >
                    <ImagePlus aria-hidden />
                    {text.scan}
                  </Button>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{text.poster}</p>
                    <Button variant="ghost" size="sm" onClick={() => setShowPoster(false)}>
                      ←
                    </Button>
                  </div>
                  <PosterImportForm
                    onDraft={(draft) => {
                      setProposals([proposalFromPoster(draft)]);
                      setStep("results");
                      setShowPoster(false);
                    }}
                  />
                </div>
              )}
            </div>
          ) : null}

          {step === "analysis" ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
              <div className="relative mb-6 grid size-16 place-items-center rounded-full bg-surface shadow-[var(--shadow-card)]">
                <span className="bg-gradient-copilot animate-copilot-orbit absolute -inset-1 rounded-full p-[3px] [mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)] [mask-composite:exclude]" />
                <Wand2 className="size-6 text-violet" aria-hidden />
              </div>
              <p className="text-base font-semibold">{text.reading[analysisLine]}</p>
              <div className="mt-4 flex gap-1.5">
                {text.reading.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full transition-all ${i === analysisLine ? "w-6 bg-coral" : "w-1.5 bg-violet/20"}`}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {step === "results" ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-surface p-3 shadow-[var(--shadow-card)]">
                <p className="font-semibold">{text.found(proposals.length)}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recurringCount ? (
                    <StatusBadge tone="social" icon={<Repeat2 className="size-3" />}>
                      {text.recurringCount(recurringCount)}
                    </StatusBadge>
                  ) : null}
                  {confirmCount ? (
                    <StatusBadge tone="warning">{text.confirmCount(confirmCount)}</StatusBadge>
                  ) : (
                    <StatusBadge tone="success" icon={<Check className="size-3" />}>
                      {text.ready}
                    </StatusBadge>
                  )}
                </div>
              </div>

              {proposals.map((proposal, index) => {
                const isOpen = expanded === index;
                const recurring = proposal.recurrenceWeekdays.length > 0;
                const ready = isReady(proposal);
                const config = recurrence[index] ?? emptyRecurrence(proposal);
                return (
                  <article
                    key={`${proposal.name}-${proposal.date}-${index}`}
                    className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-card)]"
                  >
                    <button
                      type="button"
                      onClick={() => setExpanded(isOpen ? null : index)}
                      className="flex w-full items-start gap-3 p-3 text-left"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-coral/10 text-coral">
                        <CalendarDays className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {proposal.name || text.confirm}
                        </span>
                        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[0.7rem] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="size-3" />
                            {recurring ? proposal.recurrenceLabel : proposal.date || "—"}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="size-3" />
                            {proposal.startTime || "—"}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" />
                            {proposal.place || "—"}
                          </span>
                        </span>
                        <span className="mt-2 flex flex-wrap gap-1">
                          {recurring ? (
                            <StatusBadge tone="social">{text.recurring}</StatusBadge>
                          ) : null}
                          <StatusBadge tone={ready ? "success" : "warning"}>
                            {ready ? text.ready : text.confirm}
                          </StatusBadge>
                        </span>
                      </span>
                      {isOpen ? (
                        <ChevronUp className="mt-1 size-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="mt-1 size-4 text-muted-foreground" />
                      )}
                    </button>

                    {isOpen ? (
                      <div className="space-y-3 border-t border-border bg-copilot/70 p-3">
                        {recurring ? (
                          <div className="space-y-3 rounded-2xl border border-violet/20 bg-violet/5 p-3">
                            <div className="flex items-center gap-2 text-sm font-semibold text-violet">
                              <Repeat2 className="size-4" />
                              {text.detected}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <Field label={text.firstDate}>
                                <Input
                                  type="date"
                                  value={config.firstDate}
                                  onChange={(e) =>
                                    setRecurrence((r) => ({
                                      ...r,
                                      [index]: { ...config, firstDate: e.target.value },
                                    }))
                                  }
                                />
                              </Field>
                              <Field label={text.lastDate}>
                                <Input
                                  type="date"
                                  value={config.lastDate}
                                  onChange={(e) =>
                                    setRecurrence((r) => ({
                                      ...r,
                                      [index]: { ...config, lastDate: e.target.value },
                                    }))
                                  }
                                />
                              </Field>
                              <Field label={text.orWeeks}>
                                <Input
                                  type="number"
                                  min={1}
                                  max={26}
                                  value={config.weeks}
                                  onChange={(e) =>
                                    setRecurrence((r) => ({
                                      ...r,
                                      [index]: { ...config, weeks: e.target.value },
                                    }))
                                  }
                                />
                              </Field>
                              <Field label={text.start}>
                                <Input
                                  type="time"
                                  value={config.startTime}
                                  onChange={(e) =>
                                    setRecurrence((r) => ({
                                      ...r,
                                      [index]: { ...config, startTime: e.target.value },
                                    }))
                                  }
                                />
                              </Field>
                              <Field label={text.end}>
                                <Input
                                  type="time"
                                  value={config.endTime}
                                  onChange={(e) =>
                                    setRecurrence((r) => ({
                                      ...r,
                                      [index]: { ...config, endTime: e.target.value },
                                    }))
                                  }
                                />
                              </Field>
                            </div>
                            <Button
                              variant="community"
                              size="sm"
                              className="w-full"
                              onClick={() => generateSeries(index)}
                            >
                              {text.generate}
                            </Button>
                          </div>
                        ) : null}
                        <Field label={text.name}>
                          <Input
                            value={proposal.name}
                            onChange={(e) => update(index, { name: e.target.value })}
                          />
                        </Field>
                        <div className="grid grid-cols-2 gap-2">
                          <Field label={text.date}>
                            <Input
                              className={!proposal.date ? "border-warning" : ""}
                              type="date"
                              value={proposal.date}
                              onChange={(e) => update(index, { date: e.target.value })}
                            />
                          </Field>
                          <Field label={text.capacity}>
                            <Input
                              type="number"
                              min={2}
                              max={500}
                              value={proposal.capacity}
                              onChange={(e) => update(index, { capacity: e.target.value })}
                            />
                          </Field>
                          <Field label={text.start}>
                            <Input
                              className={!proposal.startTime ? "border-warning" : ""}
                              type="time"
                              value={proposal.startTime}
                              onChange={(e) => update(index, { startTime: e.target.value })}
                            />
                          </Field>
                          <Field label={text.end}>
                            <Input
                              type="time"
                              value={proposal.endTime}
                              onChange={(e) => update(index, { endTime: e.target.value })}
                            />
                          </Field>
                        </div>
                        <Field label={text.place}>
                          <Input
                            className={!proposal.place ? "border-warning" : ""}
                            value={proposal.place}
                            onChange={(e) => update(index, { place: e.target.value })}
                          />
                        </Field>
                        <Field label={text.description}>
                          <Textarea
                            rows={2}
                            value={proposal.description}
                            onChange={(e) => update(index, { description: e.target.value })}
                          />
                        </Field>
                        <div className="flex gap-2">
                          <Button
                            variant="social"
                            size="sm"
                            className="min-w-0 flex-1"
                            disabled={!ready || save.isPending}
                            onClick={() => save.mutate({ proposal, asDraft: false })}
                          >
                            {text.publish}
                          </Button>
                          <Button
                            variant="glass"
                            size="sm"
                            className="min-w-0 flex-1"
                            disabled={!ready || save.isPending}
                            onClick={() => save.mutate({ proposal, asDraft: true })}
                          >
                            {text.save}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={text.discard}
                            onClick={() =>
                              setProposals((items) => items.filter((_, i) => i !== index))
                            }
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : null}
        </div>

        {step === "results" && proposals.length ? (
          <div className="safe-bottom sticky bottom-0 z-10 grid shrink-0 grid-cols-[1fr_auto] gap-2 border-t border-border bg-copilot/95 px-4 pt-3 [--tw-safe-extra:0.75rem] backdrop-blur-xl">
            <Button
              className="bg-gradient-copilot min-w-0 text-primary-foreground"
              onClick={() => {
                setExpanded(0);
                contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              {text.review(proposals.length)}
            </Button>
            <Button
              variant="glass"
              disabled={!proposals.some(isReady) || save.isPending}
              onClick={saveAllDrafts}
            >
              {save.isPending ? <LoaderCircle className="animate-spin" /> : null}
              {text.saveAll}
            </Button>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
