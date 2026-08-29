import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock3, Globe, ImagePlus, Phone, Save } from "lucide-react";
import { toast } from "sonner";

import { Field, FormCard } from "@/components/create/primitives";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { categoryLabel } from "@/config/liveActivities";
import { tSys } from "@/i18n";
import { userMessage } from "@/lib/errors";

export type OwnedPlace = {
  id: string;
  name: string;
  category: string | null;
  address: string | null;
  city: string | null;
  status: string;
  description: string | null;
  photos: string[] | null;
  opening_hours: string | null;
  phone: string | null;
  website: string | null;
  review_note: string | null;
};

/** Human moderation state for a venue the current user owns (Section 3). */
export function placeReviewState(place: Pick<OwnedPlace, "status">): {
  label: string;
  tone: StatusTone;
} {
  if (place.status === "approved") return { label: tSys("sys.places.published"), tone: "success" };
  if (place.status === "rejected")
    return { label: tSys("sys.places.needsChanges"), tone: "danger" };
  return { label: tSys("sys.places.inReview"), tone: "warning" };
}

/**
 * Owner-side venue management: moderation state, the reviewer's reason and the
 * extra business details (photos, hours, contacts). Saving a venue that needs
 * changes automatically resubmits it for review — enforced in the database.
 */
export function VenueManagerSheet({
  place,
  onOpenChange,
}: {
  place: OwnedPlace | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [description, setDescription] = useState("");
  const [hours, setHours] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [photos, setPhotos] = useState("");

  useEffect(() => {
    if (!place) return;
    setDescription(place.description ?? "");
    setHours(place.opening_hours ?? "");
    setPhone(place.phone ?? "");
    setWebsite(place.website ?? "");
    setPhotos((place.photos ?? []).join("\n"));
  }, [place]);

  const state = place ? placeReviewState(place) : null;
  const needsChanges = place?.status === "rejected";

  const save = useMutation({
    mutationFn: async () => {
      const list = photos
        .split(/[\n,]/)
        .map((v) => v.trim())
        .filter((v) => /^https?:\/\//i.test(v))
        .slice(0, 6);
      const { error } = await supabase
        .from("places")
        .update({
          description: description.trim() || null,
          opening_hours: hours.trim() || null,
          phone: phone.trim() || null,
          website: website.trim() || null,
          photos: list,
        })
        .eq("id", place!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(
        needsChanges ? "Изменения отправлены на повторную проверку" : "Данные места обновлены",
      );
      await queryClient.invalidateQueries({ queryKey: ["places"] });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(userMessage(error)),
  });

  return (
    <Drawer open={Boolean(place)} onOpenChange={onOpenChange}>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {place && state ? (
          <div className="max-h-[80dvh] space-y-4 overflow-y-auto pt-2 pb-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <DrawerTitle className="truncate text-base">{place.name}</DrawerTitle>
                <p className="truncate text-xs text-muted-foreground">
                  {categoryLabel(place.category) || "—"} · {place.address ?? place.city ?? "—"}
                </p>
              </div>
              <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
            </div>

            {place.status === "pending" ? (
              <p className="rounded-2xl border border-amber-400/30 bg-amber-400/5 px-3.5 py-2.5 text-xs text-amber-200">
                Место на проверке. Пока его видите только вы — на карте оно отмечено пунктиром.
              </p>
            ) : null}

            {needsChanges ? (
              <div className="border-destructive/30 bg-destructive/5 space-y-1 rounded-2xl border px-3.5 py-2.5">
                <p className="text-destructive text-xs font-semibold">Что нужно поправить</p>
                <p className="text-xs text-muted-foreground">
                  {place.review_note?.trim() ||
                    "Модератор попросил уточнить данные места. Обновите информацию и отправьте снова."}
                </p>
              </div>
            ) : null}

            <FormCard>
              <Field label="Описание">
                <Textarea
                  value={description}
                  rows={3}
                  maxLength={280}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Чем место полезно людям рядом"
                />
              </Field>
              <Field label="Часы работы" hint="Например: Пн–Пт 08:00–20:00, Сб–Вс 09:00–18:00">
                <Input
                  value={hours}
                  maxLength={140}
                  onChange={(e) => setHours(e.target.value)}
                  placeholder="Пн–Вс 08:00–22:00"
                />
              </Field>
              <Field label="Телефон">
                <Input
                  value={phone}
                  maxLength={40}
                  inputMode="tel"
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+357 99 123 456"
                />
              </Field>
              <Field label="Сайт или соцсеть">
                <Input
                  value={website}
                  maxLength={200}
                  inputMode="url"
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://"
                />
              </Field>
              <Field label="Фотографии" hint="До 6 ссылок, по одной в строке">
                <Textarea
                  value={photos}
                  rows={3}
                  onChange={(e) => setPhotos(e.target.value)}
                  placeholder={"https://…/photo-1.jpg\nhttps://…/photo-2.jpg"}
                />
              </Field>
            </FormCard>

            <div className="flex flex-wrap gap-2 text-[0.65rem] text-muted-foreground">
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                <Clock3 className="size-3.5" aria-hidden /> {hours.trim() || "Часы не указаны"}
              </span>
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                <Phone className="size-3.5" aria-hidden /> {phone.trim() || "Телефон не указан"}
              </span>
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                <Globe className="size-3.5" aria-hidden /> {website.trim() || "Сайт не указан"}
              </span>
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                <ImagePlus className="size-3.5" aria-hidden />
                {photos.split(/[\n,]/).filter((v) => v.trim()).length} фото
              </span>
            </div>

            <Button
              variant="live"
              size="lg"
              className="w-full"
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              <Save className="size-4" aria-hidden />
              {save.isPending
                ? "Сохраняем…"
                : needsChanges
                  ? "Отправить на повторную проверку"
                  : "Сохранить изменения"}
            </Button>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
