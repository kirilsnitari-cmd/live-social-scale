import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ImagePlus, Users } from "lucide-react";
import { toast } from "sonner";

import { Chip, Field, FormCard } from "@/components/create/primitives";
import { LocationField, type Coords } from "@/components/create/LocationField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { communityCategories } from "@/config/liveActivities";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { uploadAvatar } from "@/lib/avatar";

/** Create a community that people can discover and join. */
export function CommunityForm({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [address, setAddress] = useState("");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [coordsLabel, setCoordsLabel] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: async () => {
      let coverPath: string | null = null;
      if (cover) coverPath = await uploadAvatar(user!.id, cover);
      const { data, error } = await supabase
        .from("communities")
        .insert({
          owner_id: user!.id,
          name: name.trim(),
          category,
          description: description.trim() || null,
          cover_url: coverPath,
          city: "Лимассол",
          visibility,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: async (community) => {
      toast.success("Сообщество создано", { description: name.trim() });
      await queryClient.invalidateQueries({ queryKey: ["communities"] });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      onDone();
      navigate({ to: "/", search: { live: community.id } });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="space-y-4">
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
        <Field label="Описание">
          <Textarea
            value={description}
            maxLength={280}
            rows={3}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Кто вы, что делаете и как присоединиться"
          />
        </Field>
        <Field label="Доступ">
          <div className="flex flex-wrap gap-2">
            <Chip
              accent="social"
              active={visibility === "public"}
              onClick={() => setVisibility("public")}
            >
              Открытое
            </Chip>
            <Chip active={visibility === "private"} onClick={() => setVisibility("private")}>
              По заявке
            </Chip>
          </div>
        </Field>
        <LocationField
          label="Где вы собираетесь"
          placeholder="Molos Promenade, Limassol"
          address={address}
          onAddressChange={setAddress}
          coords={coords}
          coordsLabel={coordsLabel}
          onResolved={(next, label) => {
            setCoords(next);
            setCoordsLabel(label);
          }}
        />
        <Field label="Обложка" hint="Необязательно · JPG или PNG">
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
        </Field>
      </FormCard>

      <Button
        variant="live"
        size="lg"
        className="w-full"
        disabled={name.trim().length < 2 || !category || create.isPending}
        onClick={() => create.mutate()}
      >
        <Users className="size-4" aria-hidden /> Создать сообщество
      </Button>
    </div>
  );
}
