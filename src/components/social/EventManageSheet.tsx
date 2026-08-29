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
import { userMessage } from "@/lib/errors";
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
  // Community events carry their own distribution choice.
  const [showInCity, setShowInCity] = useState(event.show_in_city);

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
      if (!name.trim() || !place.trim() || !starts) throw new Error(t("eventManageSheet.k1"));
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
          ...(event.community ? { show_in_city: showInCity } : {}),
          ...(coverPath !== undefined ? { cover_url: coverPath } : {}),
          ...(coverPreview === null && !cover ? { cover_url: null } : {}),
        })
        .eq("id", event.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success(t("eventManageSheet.k2"));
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
      toast.success(t("eventManageSheet.k3"));
      setOpen(false);
    },
    onError: (error: Error) => toast.error(userMessage(error)),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("events").delete().eq("id", event.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success(t("eventManageSheet.k4"));
      setOpen(false);
      navigate({ to: "/meetings" });
    },
    onError: (error: Error) => toast.error(userMessage(error)),
  });

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="live" className="w-full">
          <Settings2 className="size-4" aria-hidden />
          {t("ui.k76")}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-3xl">
        <SheetHeader className="text-left">
          <SheetTitle>{t("eventManageSheet.k9")}</SheetTitle>
          <SheetDescription>{t("eventManageSheet.k10")}</SheetDescription>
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
              {coverPreview ? t("eventManageSheet.k5") : t("eventForm.k17")}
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
              <Trash2 className="size-3.5" aria-hidden />
              {t("ui.k13")}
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
            <Label htmlFor="event-name">{t("communityForm.k11")}</Label>
            <Input
              id="event-name"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="event-place">{t("eventForm.k32")}</Label>
            <Input
              id="event-place"
              value={place}
              maxLength={120}
              onChange={(e) => setPlace(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="event-start">{t("eventForm.k26")}</Label>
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
              <Label htmlFor="event-end">{t("eventForm.k27")}</Label>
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
          {event.community ? (
            <div className="space-y-1.5">
              <Label>{t("eventReach.label")}</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={showInCity ? "glass" : "live"}
                  onClick={() => setShowInCity(false)}
                >
                  {t("eventReach.communityOnly")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={showInCity ? "live" : "glass"}
                  onClick={() => setShowInCity(true)}
                >
                  {t("eventReach.alsoInCity")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {showInCity ? t("eventReach.alsoInCityHint") : t("eventReach.communityOnlyHint")}
              </p>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="event-description">{t("communityForm.k13")}</Label>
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
            {save.isPending ? t("eventActions.k13") : t("eventForm.k56")}
          </Button>

          <div className="grid gap-2 sm:grid-cols-2">
            {event.status !== "cancelled" ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="glass" className="w-full">
                    {t("ui.k84")}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="glass">
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("eventManageSheet.k16")}</AlertDialogTitle>
                    <AlertDialogDescription>{t("ui.k85")}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("eventManageSheet.k17")}</AlertDialogCancel>
                    <AlertDialogAction onClick={() => cancel.mutate()}>
                      {t("ui.k84")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" className="text-destructive w-full">
                  {t("eventManageSheet.k20")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="glass">
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("eventManageSheet.k18")}</AlertDialogTitle>
                  <AlertDialogDescription>{t("ui.k86")}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("eventManageSheet.k19")}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => remove.mutate()}>
                    {t("eventManageSheet.k20")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
