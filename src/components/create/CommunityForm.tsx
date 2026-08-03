import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ImagePlus, Users } from "lucide-react";
import { toast } from "sonner";

import { Chip, Field, FormCard } from "@/components/create/primitives";
import { SuccessPanel } from "@/components/create/SuccessPanel";
import { Wizard, type WizardStep } from "@/components/create/Wizard";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { communityCategories } from "@/config/liveActivities";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";
import { uploadAvatar } from "@/lib/avatar";

/** Guided creation of a community people can discover and join. */
export function CommunityForm({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const { city: activeCity } = useCity();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [published, setPublished] = useState(false);

  const create = useMutation({
    mutationFn: async () => {
      let coverPath: string | null = null;
      if (cover) coverPath = await uploadAvatar(user!.id, cover);
      const { error } = await supabase.from("communities").insert({
        owner_id: user!.id,
        name: name.trim(),
        category,
        description: description.trim() || null,
        cover_url: coverPath,
        city: activeCity?.name || null,
        visibility,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["communities"] });
      setPublished(true);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (published) {
    return (
      <SuccessPanel
        title="Сообщество создано"
        description={`«${name.trim()}» открыто для людей рядом — приглашайте первых участников`}
        shareTitle={name.trim()}
        shareText={`Присоединяйтесь к сообществу «${name.trim()}» в Live Social`}
        onViewMap={() => {
          onDone();
          navigate({ to: "/communities" });
        }}
        onDone={onDone}
      />
    );
  }

  const coverBlock = (
    <>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="glass flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-all active:scale-[0.99]"
      >
        {coverPreview ? (
          <img
            src={coverPreview}
            alt="Обложка сообщества"
            className="size-12 shrink-0 rounded-xl object-cover"
          />
        ) : (
          <span className="bg-social/15 text-social grid size-12 shrink-0 place-items-center rounded-xl">
            <ImagePlus className="size-5" aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-sm">
          {cover ? cover.name : "Загрузить обложку"}
        </span>
      </button>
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
    </>
  );

  const steps: WizardStep[] = [
    {
      id: "cover",
      label: "Обложка",
      hint: "Необязательно, но с картинкой вступают охотнее",
      valid: true,
      content: <FormCard>{coverBlock}</FormCard>,
    },
    {
      id: "name",
      label: "Название и тема",
      hint: "По названию и категории вас найдут в поиске",
      valid: name.trim().length > 1 && Boolean(category),
      error: "Введите название и выберите категорию",
      content: (
        <FormCard>
          <Field label="Название">
            <Input
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="Limassol Morning Runners"
            />
          </Field>
          <Field label="Категория">
            <div className="flex flex-wrap gap-2">
              {communityCategories.map((item) => (
                <Chip
                  key={item}
                  accent="social"
                  active={category === item}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </Chip>
              ))}
            </div>
          </Field>
        </FormCard>
      ),
    },
    {
      id: "description",
      label: "Описание",
      hint: "Кто вы, что делаете и как присоединиться",
      valid: true,
      content: (
        <FormCard>
          <Field label="Описание" hint={`${description.length}/280`}>
            <Textarea
              value={description}
              maxLength={280}
              rows={4}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Бегаем по набережной каждое утро в 7:00. Новичкам рады."
            />
          </Field>
        </FormCard>
      ),
    },
    {
      id: "visibility",
      label: "Доступ",
      valid: true,
      content: (
        <FormCard>
          <Field
            label="Кто видит сообщество"
            hint={
              visibility === "public"
                ? "Открытое: видно в каталоге, вступают в один тап"
                : "Закрытое: видят только участники и приглашённые"
            }
          >
            <div className="flex flex-wrap gap-2">
              <Chip
                accent="social"
                active={visibility === "public"}
                onClick={() => setVisibility("public")}
              >
                Открытое
              </Chip>
              <Chip active={visibility === "private"} onClick={() => setVisibility("private")}>
                Закрытое
              </Chip>
            </div>
          </Field>
        </FormCard>
      ),
    },
    {
      id: "preview",
      label: "Проверьте и публикуйте",
      valid: name.trim().length > 1 && Boolean(category),
      error: "Вернитесь назад и заполните название и категорию",
      content: (
        <FormCard className="space-y-3">
          {coverPreview ? (
            <img src={coverPreview} alt="" className="h-32 w-full rounded-2xl object-cover" />
          ) : (
            <div className="from-social/30 to-live/25 grid h-32 place-items-center rounded-2xl bg-gradient-to-br text-4xl font-semibold">
              {(name.trim().slice(0, 1) || "?").toUpperCase()}
            </div>
          )}
          <div className="space-y-1">
            <p className="text-base font-semibold">{name.trim() || "Без названия"}</p>
            <p className="text-xs text-muted-foreground">
              {category ?? "Категория не выбрана"}
              {activeCity?.name ? ` · ${activeCity.name}` : ""}
            </p>
            {description.trim() ? (
              <p className="pt-1 text-sm text-muted-foreground">{description.trim()}</p>
            ) : null}
          </div>
          <StatusBadge tone={visibility === "public" ? "social" : "warning"}>
            {visibility === "public" ? "Открытое сообщество" : "Закрытое сообщество"}
          </StatusBadge>
        </FormCard>
      ),
    },
  ];

  return (
    <Wizard
      steps={steps}
      submitLabel="Создать сообщество"
      submitIcon={<Users className="size-4" aria-hidden />}
      submitting={create.isPending}
      onSubmit={() => create.mutate()}
    />
  );
}
