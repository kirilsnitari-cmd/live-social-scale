/**
 * Per-community notification preferences.
 *
 * Explicit switches instead of one all-or-nothing subscription: important
 * changes and reminders are what people actually want, while "member went
 * live" is off by default because it is the one category that can turn a
 * community into noise.
 */
import { SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import {
  defaultCommunityPrefs,
  useCommunityPrefs,
  useSetCommunityPrefs,
  type CommunityPrefs,
} from "@/lib/notifications";

const rows: { key: keyof CommunityPrefs; label: string; hint: string }[] = [
  {
    key: "important",
    label: "Важное",
    hint: "Отмена события, изменение времени или места",
  },
  { key: "event_reminders", label: "Напоминания", hint: "За день, за час и перед началом" },
  { key: "new_events", label: "Новые события", hint: "Когда сообщество публикует событие" },
  { key: "announcements", label: "Анонсы организаторов", hint: "Официальные сообщения хостов" },
  {
    key: "member_live",
    label: "Участники в эфире",
    hint: "Кто-то из сообщества вышел в эфир рядом",
  },
];

export function CommunityNotificationsSheet({ communityId }: { communityId: string }) {
  const { user } = useAuth();
  const prefs = useCommunityPrefs(communityId, user?.id);
  const setPrefs = useSetCommunityPrefs(communityId, user?.id);
  const current = prefs.data ?? defaultCommunityPrefs;

  if (!user) return null;

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="glass" className="w-full">
          <SlidersHorizontal className="size-4" aria-hidden /> Настройки уведомлений
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="glass rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>Уведомления сообщества</SheetTitle>
          <SheetDescription>
            Выберите, о чём сообщать. Всё важное всегда останется в центре уведомлений.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {rows.map((row) => (
            <label key={row.key} className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-sm font-medium">{row.label}</span>
                <span className="block text-xs text-muted-foreground">{row.hint}</span>
              </span>
              <Switch
                checked={current[row.key]}
                onCheckedChange={(checked) =>
                  setPrefs.mutate({ [row.key]: checked } as Partial<CommunityPrefs>, {
                    onError: (error: Error) => toast.error(error.message),
                  })
                }
              />
            </label>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
