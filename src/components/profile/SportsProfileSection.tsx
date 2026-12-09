import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n";

type SportsProfile = {
  role: "player" | "coach" | "club";
  sports: string[];
  skill_level: string | null;
  city: string | null;
  hourly_rate: number | null;
  bio: string | null;
  is_available: boolean;
};

const SPORT_OPTIONS = ["tennis", "padel"] as const;

export function SportsProfileSection({ userId, defaultCity }: { userId?: string; defaultCity?: string | null }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<SportsProfile["role"]>("player");
  const [sports, setSports] = useState<string[]>(["tennis"]);
  const [skillLevel, setSkillLevel] = useState("intermediate");
  const [city, setCity] = useState(defaultCity ?? "");
  const [hourlyRate, setHourlyRate] = useState("");
  const [bio, setBio] = useState("");
  const [isAvailable, setIsAvailable] = useState(false);

  const profile = useQuery({
    queryKey: ["sports-profile", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sports_profiles")
        .select("role, sports, skill_level, city, hourly_rate, bio, is_available")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return data as SportsProfile | null;
    },
  });

  useEffect(() => {
    if (!profile.data) return;
    setRole(profile.data.role);
    setSports(profile.data.sports);
    setSkillLevel(profile.data.skill_level ?? "intermediate");
    setCity(profile.data.city ?? defaultCity ?? "");
    setHourlyRate(profile.data.hourly_rate == null ? "" : String(profile.data.hourly_rate));
    setBio(profile.data.bio ?? "");
    setIsAvailable(profile.data.is_available);
  }, [profile.data, defaultCity]);

  const save = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Authentication required");
      const parsedRate = hourlyRate.trim() ? Number(hourlyRate) : null;
      if (parsedRate !== null && (!Number.isFinite(parsedRate) || parsedRate < 0)) {
        throw new Error(t("sportsProfile.invalidRate"));
      }
      if (!sports.length) throw new Error(t("sportsProfile.chooseSport"));
      const { error } = await supabase.from("sports_profiles").upsert({
        user_id: userId,
        role,
        sports,
        skill_level: role === "player" || role === "coach" ? skillLevel : null,
        city: city.trim() || null,
        hourly_rate: role === "coach" ? parsedRate : null,
        bio: bio.trim() || null,
        is_available: isAvailable,
      }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["sports-profile", userId] });
      toast.success(t("sportsProfile.saved"));
    },
    onError: (error: Error) => toast.error(error.message || t("sportsProfile.saveError")),
  });

  const toggleSport = (sport: string) => {
    setSports((current) => current.includes(sport)
      ? current.filter((item) => item !== sport)
      : [...current, sport]);
  };

  if (!userId) return null;

  return (
    <section className="glass space-y-3 rounded-3xl p-4">
      <div>
        <h3 className="text-sm font-semibold">{t("sportsProfile.title")}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{t("sportsProfile.subtitle")}</p>
      </div>

      {profile.isLoading ? <p className="text-xs text-muted-foreground">{t("sportsProfile.loading")}</p> : (
        <>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">{t("sportsProfile.role")}</span>
            <Select value={role} onValueChange={(value) => setRole(value as SportsProfile["role"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="player">{t("sportsProfile.player")}</SelectItem>
                <SelectItem value="coach">{t("sportsProfile.coach")}</SelectItem>
                <SelectItem value="club">{t("sportsProfile.club")}</SelectItem>
              </SelectContent>
            </Select>
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-medium">{t("sportsProfile.sports")}</span>
            <div className="flex gap-2">
              {SPORT_OPTIONS.map((sport) => (
                <button key={sport} type="button" onClick={() => toggleSport(sport)}
                  aria-pressed={sports.includes(sport)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ${sports.includes(sport) ? "bg-social text-white" : "bg-muted text-muted-foreground"}`}>
                  {sport === "tennis" ? t("sportsProfile.tennis") : t("sportsProfile.padel")}
                </button>
              ))}
            </div>
          </div>

          {role !== "club" && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">{t("sportsProfile.level")}</span>
              <Select value={skillLevel} onValueChange={setSkillLevel}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="beginner">{t("sportsProfile.beginner")}</SelectItem>
                  <SelectItem value="intermediate">{t("sportsProfile.intermediate")}</SelectItem>
                  <SelectItem value="advanced">{t("sportsProfile.advanced")}</SelectItem>
                  <SelectItem value="professional">{t("sportsProfile.professional")}</SelectItem>
                </SelectContent>
              </Select>
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium">{t("sportsProfile.city")}</span>
            <Input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} placeholder={t("sportsProfile.cityPlaceholder")} />
          </label>

          {role === "coach" && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">{t("sportsProfile.rate")}</span>
              <Input type="number" min="0" step="100" value={hourlyRate} onChange={(event) => setHourlyRate(event.target.value)} placeholder={t("sportsProfile.ratePlaceholder")} />
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium">{t("sportsProfile.bio")}</span>
            <Textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={500} rows={3} placeholder={t("sportsProfile.bioPlaceholder")} />
          </label>

          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={isAvailable} onChange={(event) => setIsAvailable(event.target.checked)} className="size-4 accent-current" />
            <span>{t("sportsProfile.available")}</span>
          </label>

          <Button className="w-full" onClick={() => save.mutate()} disabled={save.isPending || profile.isLoading || sports.length === 0}>
            {save.isPending ? t("sportsProfile.saving") : t("sportsProfile.save")}
          </Button>
        </>
      )}
    </section>
  );
}
