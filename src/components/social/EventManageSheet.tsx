/**
 * Host-only event management: edit the basics, cancel or delete.
 *
 * Deliberately compact — it reuses the existing events table, RLS and the
 * community cover upload pattern instead of introducing a second editor.
 */
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ImagePlus, Settings2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { uploadAvatar } from "@/lib/avatar";
import { useAuth } from "@/hooks/useAuth";
import { eventKey, type EventDetails } from "@/lib/participation";
import { useI18n } from "@/i18n";
import {
  endForNewStart,
  friendlyEventError,
  localInputToISO,
  toLocalInput,
  validateEventTimes,
} from "@/lib/event-time";

export function EventManageSheet({ event }: { event: EventDetails }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState(event.name);
  const [place, setPlace] = useState(event.place);
  const [description, setDescription] = useState(event.description ?? "");
  const [startsAt, setStartsAt] = useState(toLocalInput(event.starts_at));
  const [endsAt, setEndsAt] = useState(toLocalInput(event.ends_at));
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(event.cover_src);

  const timeIssue = validateEventTimes(startsAt, endsAt);
  const timeError =
    timeIssue === "endBeforeStart"
      ? t("eventTime.endAfterStart")
      : timeIssue === "endMissing"
        ? t("eventTime.endMissing")
        : timeIssue
          ? t("eventTime.invalid")
          : null;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: eventKey(event.id, user?.id) });
    await queryClient.invalidateQueries({ queryKey: ["events"] });
    await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
    await queryClient.invalidateQueries({ queryKey: ["agenda"] });
  };

  const save = useMutation({
    mutationFn: async () => {
      const starts = localInputToISO(startsAt);
      const ends = localInputToISO(endsAt);
      if (!name.trim() || !place.trim() || !starts)
        throw new Error("Заполните название, место и время");
      // The database constraint stays; this simply never sends an invalid pair.
      if (timeIssue) throw new Error(timeError!);
      const coverPath = cover ? await uploadAvatar(user!.id, cover) : undefined;
      const { error } = await supabase
        .from("events")
        .update({
          name: name.trim(),
          place: place.trim(),
          description: description.trim() || null,
          starts_at: starts,
          ends_at: ends,
          ...(coverPath !== undefined ? { cover_url: coverPath } : {}),
          ...(coverPreview === null && !cover ? { cover_url: null } : {}),
        })
        .eq("id", event.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Событие обновлено");
      setOpen(false);
    },
    onError: (error: Error) =>
      toast.error(
        friendlyEventError(error.message, t("eventTime.saveFailed"), t("eventTime.checkTime")),
      ),
  });

  const cancel = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("events")
        .update({ status: "cancelled" })
        .eq("id", event.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Событие отменено — участники увидят обновление");
      setOpen(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("events").delete().eq("id", event.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Событие удалено");
      setOpen(false);
      navigate({ to: "/meetings" });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="live" className="w-full">
          <Settings2 className="size-4" aria-hidden /> Управлять событием
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-3xl">
        <SheetHeader className="text-left">
          <SheetTitle>Управление событием</SheetTitle>
          <SheetDescription>Измените детали, отмените или удалите событие.</SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="glass flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left"
          >
            {coverPreview ? (
              <img src={coverPreview} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="bg-social/15 text-social grid size-12 shrink-0 place-items-center rounded-xl">
                <ImagePlus className="size-5" aria-hidden />
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-sm">
              {coverPreview ? "Заменить фото" : "Добавить фото"}
            </span>
          </button>
          {coverPreview ? (
            <button
              type="button"
              onClick={() => {
                setCover(null);
                setCoverPreview(null);
                if (fileRef.current) fileRef.current.value = "";
              }}
              className="inline-flex items-center gap-1.5 text-[0.7rem] text-muted-foreground"
            >
              <Trash2 className="size-3.5" aria-hidden /> Убрать фото
            </button>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              setCover(file);
              setCoverPreview(file ? URL.createObjectURL(file) : null);
            }}
          />

          <div className="space-y-1.5">
            <Label htmlFor="event-name">Название</Label>
            <Input
              id="event-name"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="event-place">Место</Label>
            <Input
              id="event-place"
              value={place}
              maxLength={120}
              onChange={(e) => setPlace(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="event-start">Начало</Label>
              <Input
                id="event-start"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => {
                  const next = e.target.value;
                  // Moving the start carries the existing duration with it.
                  setEndsAt(endForNewStart(startsAt, endsAt, next));
                  setStartsAt(next);
                }}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="event-end">Окончание</Label>
              <Input
                id="event-end"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                aria-invalid={timeIssue === "endBeforeStart" || timeIssue === "endInvalid"}
              />
            </div>
          </div>
          {timeError ? (
            <p className="text-destructive text-xs" role="alert">
              {timeError}
            </p>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="event-description">Описание</Label>
            <Textarea
              id="event-description"
              rows={3}
              maxLength={280}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <Button
            variant="live"
            className="w-full"
            disabled={save.isPending || Boolean(timeIssue)}
            onClick={() => save.mutate()}
          >
            {save.isPending ? "Сохраняем…" : "Сохранить изменения"}
          </Button>

          <div className="grid gap-2 sm:grid-cols-2">
            {event.status !== "cancelled" ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="glass" className="w-full">
                    Отменить событие
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="glass">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Отменить событие?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Участники получат уведомление, событие уйдёт с карты и останется в истории.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Оставить</AlertDialogCancel>
                    <AlertDialogAction onClick={() => cancel.mutate()}>
                      Отменить событие
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" className="text-destructive w-full">
                  Удалить
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="glass">
                <AlertDialogHeader>
                  <AlertDialogTitle>Удалить событие?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Это действие нельзя отменить — событие исчезнет вместе со списком участников.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Отмена</AlertDialogCancel>
                  <AlertDialogAction onClick={() => remove.mutate()}>Удалить</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
