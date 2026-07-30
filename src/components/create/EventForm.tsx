import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { toast } from "sonner";

import { Chip, Field, FormCard } from "@/components/create/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

/** Create a real-world event that lands on the live map. */
export function EventForm({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [place, setPlace] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [capacity, setCapacity] = useState("");
  const [visibility, setVisibility] = useState<"public" | "invite">("public");

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("events").insert({
        host_id: user!.id,
        name: name.trim(),
        place: place.trim(),
        starts_at: new Date(startsAt).toISOString(),
        capacity: capacity ? Number(capacity) : null,
        visibility,
        city: "Лимассол",
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Событие создано", { description: name.trim() });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      onDone();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const valid = name.trim().length > 1 && place.trim().length > 1 && Boolean(startsAt);

  return (
    <div className="space-y-4">
      <FormCard>
        <Field label="Название">
          <Input
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            placeholder="Sunset Run на Molos"
          />
        </Field>
        <Field label="Место">
          <Input
            value={place}
            maxLength={120}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="Набережная Molos, вход у скульптуры"
          />
        </Field>
        <Field label="Дата и время">
          <Input
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
        </Field>
        <Field label="Сколько человек" hint="Оставьте пустым, если без ограничений">
          <Input
            type="number"
            min={2}
            max={500}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            placeholder="12"
          />
        </Field>
        <Field label="Доступ">
          <div className="flex flex-wrap gap-2">
            <Chip
              active={visibility === "public"}
              accent="social"
              onClick={() => setVisibility("public")}
            >
              Открытое
            </Chip>
            <Chip active={visibility === "invite"} onClick={() => setVisibility("invite")}>
              По приглашению
            </Chip>
          </div>
        </Field>
      </FormCard>

      <Button
        variant="live"
        size="lg"
        className="w-full"
        disabled={!valid || create.isPending}
        onClick={() => create.mutate()}
      >
        <CalendarPlus className="size-4" aria-hidden /> Создать событие
      </Button>
    </div>
  );
}
