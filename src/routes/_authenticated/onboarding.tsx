import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import { safePath } from "@/lib/safe-path";
import { BrandMark } from "@/components/brand/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { interests as interestCatalog } from "@/config/interests";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, translate, getLocale } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { resolveAvatar, uploadAvatar } from "@/lib/avatar";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/onboarding")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  head: () => ({
    meta: [
      { title: translate(getLocale(), "onboarding.k1") },
      {
        name: "description",
        content: translate(getLocale(), "onboarding.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "onboarding.k1") },
      {
        property: "og:description",
        content: translate(getLocale(), "onboarding.k3"),
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const { t } = useI18n();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { redirect } = Route.useSearch();
  // The link the user originally opened wins over the default home screen.
  const target = safePath(redirect);
  const fileRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [allInterests, setAllInterests] = useState(false);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!profile || hydrated.current) return;
    hydrated.current = true;
    setDisplayName(profile.display_name ?? "");
    setBio(profile.bio ?? "");
    setPicked(profile.interests ?? []);
    void resolveAvatar(profile.avatar_url).then(setPreview);
  }, [profile]);

  const save = useMutation({
    mutationFn: async () => {
      let avatarPath = profile?.avatar_url ?? null;
      if (file) avatarPath = await uploadAvatar(user!.id, file);

      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: displayName.trim(),
          bio: bio.trim() || null,
          interests: picked,
          avatar_url: avatarPath,
          onboarding_completed: true,
        })
        .eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success(t("onboarding.saved"));
      navigate({ to: target });
    },
    onError: (error: Error) => toast.error(userMessage(error)),
  });

  const valid = displayName.trim().length >= 2 && picked.length > 0;

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-3 pb-6">
        <BrandMark className="size-11" alt="" />
        <div>
          <h1 className="text-xl font-semibold">{t("onboarding.title")}</h1>
          <p className="text-xs text-muted-foreground">{t("onboarding.subtitle")}</p>
        </div>
      </header>

      <div className="flex-1 space-y-4">
        <div className="glass flex items-center gap-4 rounded-3xl p-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="bg-gradient-live glow-live relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-3xl"
            aria-label={t("onboarding.changePhoto")}
          >
            {preview ? (
              <img src={preview} alt="" className="size-full object-cover" />
            ) : (
              <Camera className="size-6 text-live-foreground" aria-hidden />
            )}
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="text-sm font-semibold underline-offset-4 hover:underline"
            >
              {t("onboarding.changePhoto")}
            </button>
            <p className="text-xs text-muted-foreground">{t("onboarding.photoHint")}</p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const next = event.target.files?.[0];
              if (!next) return;
              if (next.size > 5_000_000) return toast.error(t("onboarding.tooLarge"));
              setFile(next);
              setPreview(URL.createObjectURL(next));
            }}
          />
        </div>

        <div className="glass space-y-3 rounded-3xl p-4">
          <label className="block space-y-2">
            <span className="text-sm font-semibold">{t("onboarding.name")}</span>
            <Input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={40}
              placeholder={t("onboarding.namePlaceholder")}
            />
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold">{t("onboarding.bio")}</span>
            <Textarea
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={160}
              rows={3}
              placeholder={t("onboarding.bioPlaceholder")}
            />
          </label>
        </div>

        <div className="glass space-y-3 rounded-3xl p-4">
          <div>
            <p className="text-sm font-semibold">{t("onboarding.interests")}</p>
            <p className="text-xs text-muted-foreground">{t("onboarding.interestsHint")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(allInterests ? interestCatalog : interestCatalog.slice(0, 8)).map((item) => {
              const active = picked.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setPicked((prev) =>
                      prev.includes(item.id)
                        ? prev.filter((id) => id !== item.id)
                        : [...prev, item.id],
                    )
                  }
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300",
                    active
                      ? "bg-gradient-live text-live-foreground"
                      : "glass text-muted-foreground",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
            {allInterests ? null : (
              <button
                type="button"
                onClick={() => setAllInterests(true)}
                className="glass rounded-full px-3.5 py-1.5 text-xs font-medium text-muted-foreground"
              >
                {t("onboarding.more")}
              </button>
            )}
          </div>
        </div>
      </div>

      <Button
        variant="live"
        size="lg"
        className="mt-5 w-full"
        disabled={!valid || save.isPending}
        onClick={() => save.mutate()}
      >
        {save.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Check className="size-4" />
        )}
        {t("onboarding.done")}
      </Button>
    </div>
  );
}
