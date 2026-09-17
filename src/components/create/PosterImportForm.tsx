import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Sparkles, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useCity } from "@/lib/city";
import { supabase } from "@/integrations/supabase/client";
import { getLocale } from "@/i18n";
import type { ImportedEventDraft, PosterExtraction } from "@/lib/event-import";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1600;

function copy(locale: string) {
  const ru = locale.startsWith("ru");
  return ru
    ? {
        choose: "Загрузить афишу",
        hint: "Фото или скриншот до 10 МБ",
        replace: "Выбрать другую",
        analyze: "Распознать событие",
        analyzing: "Читаем афишу…",
        title: "Импорт из афиши",
        body: "LiveSocial заполнит название, дату, время и место. Перед публикацией вы всё проверите.",
        badFile: "Выберите изображение до 10 МБ.",
        failed: "Не удалось распознать афишу. Попробуйте другой скриншот.",
        ready: "Афиша распознана — проверьте данные события.",
      }
    : {
        choose: "Upload a poster",
        hint: "Photo or screenshot up to 10 MB",
        replace: "Choose another",
        analyze: "Extract event",
        analyzing: "Reading the poster…",
        title: "Import from poster",
        body: "LiveSocial fills in the title, date, time and place. You review everything before publishing.",
        badFile: "Choose an image up to 10 MB.",
        failed: "We could not read this poster. Try another screenshot.",
        ready: "Poster imported — review the event details.",
      };
}

async function imageDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.86);
}

function toLocal(date: string | null, time: string | null) {
  if (!date || !time) return "";
  return `${date}T${time.slice(0, 5)}`;
}

function descriptionFor(result: PosterExtraction, locale: string) {
  const ru = locale.startsWith("ru");
  return [
    result.description,
    result.price ? `${ru ? "Цена" : "Price"}: ${result.price}` : null,
    result.organizer ? `${ru ? "Организатор" : "Organizer"}: ${result.organizer}` : null,
    result.source_url ? `Source: ${result.source_url}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function PosterImportForm({
  onDraft,
}: {
  onDraft: (draft: ImportedEventDraft) => void;
}) {
  const locale = getLocale();
  const text = useMemo(() => copy(locale), [locale]);
  const { city } = useCity();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const choose = (next: File | null) => {
    if (!next) return;
    if (!next.type.startsWith("image/") || next.size > MAX_FILE_BYTES) {
      toast.error(text.badFile);
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  };

  const analyze = async () => {
    if (!file || !preview) return;
    setBusy(true);
    try {
      const [{ data: auth }, image] = await Promise.all([
        supabase.auth.getSession(),
        imageDataUrl(file),
      ]);
      const accessToken = auth.session?.access_token;
      if (!accessToken) throw new Error("Sign in required");

      const response = await fetch("/api/events/import-poster", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ image, locale, city: city?.name ?? null }),
      });
      const payload = (await response.json()) as PosterExtraction & { error?: string };
      if (!response.ok) throw new Error(payload.error || text.failed);

      const place = [payload.venue, payload.address]
        .filter(Boolean)
        .filter((value, index, all) => all.indexOf(value) === index)
        .join(", ");

      onDraft({
        name: payload.title ?? "",
        description: descriptionFor(payload, locale),
        place,
        startsAt: toLocal(payload.date, payload.start_time),
        endsAt: toLocal(payload.date, payload.end_time),
        sourceUrl: payload.source_url ?? undefined,
        cover: file,
        coverPreview: image,
      });
      toast.success(text.ready);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-border/70 bg-surface/70 p-4">
        <div className="mb-4 flex items-start gap-3">
          <span className="bg-live/15 text-live grid size-11 shrink-0 place-items-center rounded-2xl">
            <Sparkles className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-semibold">{text.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{text.body}</p>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          className="sr-only"
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
        />

        {preview ? (
          <div className="relative overflow-hidden rounded-2xl border border-border/70 bg-muted">
            <img src={preview} alt="" className="max-h-80 w-full object-contain" />
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(preview);
                setPreview(null);
                setFile(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
              className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-background/90 shadow-sm"
              aria-label="Remove image"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="border-live/35 bg-live/5 flex min-h-44 w-full flex-col items-center justify-center rounded-2xl border border-dashed px-5 text-center active:scale-[0.99]"
          >
            <ImagePlus className="text-live mb-3 size-7" aria-hidden />
            <span className="text-sm font-semibold">{text.choose}</span>
            <span className="mt-1 text-xs text-muted-foreground">{text.hint}</span>
          </button>
        )}
      </div>

      {preview ? (
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            aria-label={text.replace}
          >
            <Upload className="size-4" aria-hidden />
          </Button>
          <Button type="button" onClick={analyze} disabled={busy}>
            {busy ? (
              <LoaderCircle className="mr-2 size-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="mr-2 size-4" aria-hidden />
            )}
            {busy ? text.analyzing : text.analyze}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
