import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n";

type PingRequest = {
  id: string; requester_id: string; sport: string; request_type: string;
  city: string; preferred_at: string; skill_level: string | null;
  budget: number | null; notes: string | null; status: string;
};
type Recipient = { id: string; request_id: string; provider_user_id: string; status: string };
type SportsProfile = { user_id: string; role: string; skill_level: string | null; hourly_rate: number | null; bio: string | null };

export function SportsPingSection({ userId, defaultCity }: { userId?: string; defaultCity?: string | null }) {
  const { locale } = useI18n();
  const qc = useQueryClient();
  const ru = locale === "ru";
  const [sport, setSport] = useState("tennis");
  const [kind, setKind] = useState("training");
  const [city, setCity] = useState(defaultCity ?? "");
  const [when, setWhen] = useState("");
  const [level, setLevel] = useState("intermediate");
  const [budget, setBudget] = useState("");
  const [notes, setNotes] = useState("");

  const mine = useQuery({
    queryKey: ["sports-pings", "mine", userId], enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("sports_requests")
        .select("id, requester_id, sport, request_type, city, preferred_at, skill_level, budget, notes, status")
        .eq("requester_id", userId).order("created_at", { ascending: false }).limit(10);
      if (error) throw error;
      return data as PingRequest[];
    },
  });

  const myResponses = useQuery({
    queryKey: ["sports-pings", "responses", userId], enabled: !!userId && !!mine.data?.length,
    queryFn: async () => {
      const requestIds = (mine.data ?? []).map((row) => row.id);
      if (!requestIds.length) return [];
      const { data, error } = await (supabase as any).from("sports_request_recipients")
        .select("id, request_id, provider_user_id, status")
        .in("request_id", requestIds).order("created_at", { ascending: true });
      if (error) throw error;
      const recipients = (data ?? []) as Recipient[];
      const providerIds = [...new Set(recipients.map((row) => row.provider_user_id))];
      if (!providerIds.length) return recipients.map((row) => ({ ...row, profile: null }));
      const { data: profiles, error: profileError } = await (supabase as any).from("sports_profiles")
        .select("user_id, role, skill_level, hourly_rate, bio").in("user_id", providerIds);
      if (profileError) throw profileError;
      const byUser = new Map(((profiles ?? []) as SportsProfile[]).map((row) => [row.user_id, row]));
      return recipients.map((row) => ({ ...row, profile: byUser.get(row.provider_user_id) ?? null }));
    },
  });

  const incoming = useQuery({
    queryKey: ["sports-pings", "incoming", userId], enabled: !!userId,
    queryFn: async () => {
      const { data: rows, error } = await (supabase as any).from("sports_request_recipients")
        .select("id, request_id, status").eq("provider_user_id", userId).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      const recipients = (rows ?? []) as Recipient[];
      if (!recipients.length) return [];
      const { data: requests, error: requestError } = await (supabase as any).from("sports_requests")
        .select("id, requester_id, sport, request_type, city, preferred_at, skill_level, budget, notes, status")
        .in("id", recipients.map((row) => row.request_id));
      if (requestError) throw requestError;
      const byId = new Map((requests as PingRequest[]).map((row) => [row.id, row]));
      return recipients.map((row) => ({ ...row, request: byId.get(row.request_id) })).filter((row) => row.request);
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Authentication required");
      if (!city.trim() || !when) throw new Error(ru ? "Укажите город и дату" : "Enter a city and date");
      const date = new Date(when);
      if (!Number.isFinite(date.getTime()) || date <= new Date()) throw new Error(ru ? "Выберите время в будущем" : "Choose a future time");
      const parsedBudget = budget.trim() ? Number(budget) : null;
      if (parsedBudget !== null && (!Number.isFinite(parsedBudget) || parsedBudget < 0)) throw new Error(ru ? "Проверьте бюджет" : "Enter a valid budget");
      const { data, error } = await (supabase as any).rpc("create_sports_ping", {
        p_sport: sport, p_request_type: kind, p_city: city.trim(),
        p_preferred_at: date.toISOString(), p_skill_level: level,
        p_budget: parsedBudget, p_notes: notes.trim() || null,
      });
      if (error) throw error;
      return data?.[0]?.matched_count ?? 0;
    },
    onSuccess: async (count: number) => {
      toast.success(ru ? `Запрос отправлен. Подходящих исполнителей: ${count}` : `Request sent. Matching providers: ${count}`);
      setNotes(""); setWhen(""); setBudget("");
      await qc.invalidateQueries({ queryKey: ["sports-pings"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const respond = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "accepted" | "declined" }) => {
      const { error } = await (supabase as any).from("sports_request_recipients")
        .update({ status, responded_at: new Date().toISOString() }).eq("id", id).eq("provider_user_id", userId);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["sports-pings"] }); },
    onError: (error: Error) => toast.error(error.message),
  });

  const choose = useMutation({
    mutationFn: async ({ requestId, recipientId }: { requestId: string; recipientId: string }) => {
      const { error } = await (supabase as any).rpc("select_sports_ping_provider", {
        p_request_id: requestId, p_recipient_id: recipientId,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(ru ? "Исполнитель выбран. Можно согласовать детали тренировки." : "Provider selected. You can now agree on the session details.");
      await qc.invalidateQueries({ queryKey: ["sports-pings"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!userId) return null;
  const dateLabel = (value: string) => new Date(value).toLocaleString(ru ? "ru-RU" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
  const sportLabel = (value: string) => value === "tennis" ? (ru ? "Теннис" : "Tennis") : "Padel";
  const kindLabel = (value: string) => value === "training" ? (ru ? "Тренировка" : "Training") : (ru ? "Спарринг" : "Sparring");

  return (
    <section className="glass space-y-4 rounded-3xl p-4">
      <div>
        <h3 className="text-sm font-semibold">{ru ? "Ping — найти тренера или спарринг" : "Ping — find a coach or sparring partner"}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{ru ? "Один запрос отправится подходящим исполнителям в вашем городе." : "One request is sent privately to matching providers in your city."}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-xs"><span>{ru ? "Спорт" : "Sport"}</span>
          <Select value={sport} onValueChange={setSport}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value="tennis">{ru ? "Теннис" : "Tennis"}</SelectItem><SelectItem value="padel">Padel</SelectItem>
          </SelectContent></Select>
        </label>
        <label className="space-y-1 text-xs"><span>{ru ? "Тип запроса" : "Request type"}</span>
          <Select value={kind} onValueChange={setKind}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value="training">{ru ? "Тренировка" : "Training"}</SelectItem><SelectItem value="sparring">Sparring</SelectItem>
          </SelectContent></Select>
        </label>
      </div>
      <label className="block space-y-1 text-xs"><span>{ru ? "Город" : "City"}</span><Input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} placeholder={ru ? "Москва" : "City"} /></label>
      <label className="block space-y-1 text-xs"><span>{ru ? "Желаемые дата и время" : "Preferred date and time"}</span><Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
      <label className="block space-y-1 text-xs"><span>{ru ? "Уровень" : "Level"}</span>
        <Select value={level} onValueChange={setLevel}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
          <SelectItem value="beginner">{ru ? "Начальный" : "Beginner"}</SelectItem><SelectItem value="intermediate">{ru ? "Средний" : "Intermediate"}</SelectItem><SelectItem value="advanced">{ru ? "Продвинутый" : "Advanced"}</SelectItem><SelectItem value="professional">{ru ? "Профессиональный" : "Professional"}</SelectItem>
        </SelectContent></Select>
      </label>
      <label className="block space-y-1 text-xs"><span>{ru ? "Бюджет (необязательно)" : "Budget (optional)"}</span><Input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder={ru ? "₽" : "Amount"} /></label>
      <label className="block space-y-1 text-xs"><span>{ru ? "Комментарий" : "Notes"}</span><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500} placeholder={ru ? "Например: нужен тренер для индивидуальной тренировки" : "Any details for the provider"} /></label>
      <Button className="w-full" onClick={() => create.mutate()} disabled={create.isPending}>{create.isPending ? (ru ? "Отправляем…" : "Sending…") : (ru ? "Отправить Ping" : "Send Ping")}</Button>

      <div className="space-y-2 border-t border-border/60 pt-3">
        <h4 className="text-xs font-semibold">{ru ? "Мои запросы и отклики" : "My requests and responses"}</h4>
        {mine.data?.length ? mine.data.map((row) => {
          const responses = (myResponses.data ?? []).filter((candidate) => candidate.request_id === row.id);
          return <div key={row.id} className="space-y-2 rounded-2xl bg-muted/50 p-3 text-xs">
            <div className="font-medium">{sportLabel(row.sport)} · {kindLabel(row.request_type)} · {row.city}</div>
            <div className="text-muted-foreground">{dateLabel(row.preferred_at)} · {ru ? "Откликов" : "Responses"}: {responses.filter((item) => item.status === "accepted" || item.status === "selected").length}</div>
            {responses.map((response) => <div key={response.id} className="rounded-xl border border-border/60 p-2">
              <div className="font-medium">{response.profile?.role === "coach" ? (ru ? "Тренер" : "Coach") : (ru ? "Игрок" : "Player")}</div>
              {response.profile?.skill_level ? <div className="text-muted-foreground">{ru ? "Уровень" : "Level"}: {response.profile.skill_level}</div> : null}
              {response.profile?.hourly_rate != null ? <div className="text-muted-foreground">{ru ? "Ставка" : "Rate"}: {response.profile.hourly_rate}</div> : null}
              {response.profile?.bio ? <p className="mt-1">{response.profile.bio}</p> : null}
              {response.status === "accepted" && row.status !== "matched" ? <Button size="sm" className="mt-2" onClick={() => choose.mutate({ requestId: row.id, recipientId: response.id })} disabled={choose.isPending}>{ru ? "Выбрать исполнителя" : "Choose provider"}</Button> : null}
              {response.status === "selected" ? <span className="text-primary font-semibold">{ru ? "Выбран" : "Selected"}</span> : null}
              {response.status === "declined" ? <span className="text-muted-foreground">{ru ? "Не сможет" : "Unavailable"}</span> : null}
            </div>)}
            {row.status === "matched" ? <p className="font-semibold text-primary">{ru ? "Исполнитель выбран" : "Provider selected"}</p> : null}
          </div>;
        }) : <p className="text-xs text-muted-foreground">{ru ? "Пока нет отправленных запросов." : "No requests yet."}</p>}
      </div>

      <div className="space-y-2 border-t border-border/60 pt-3">
        <h4 className="text-xs font-semibold">{ru ? "Входящие запросы" : "Incoming requests"}</h4>
        {incoming.data?.length ? incoming.data.map((row: any) => row.request ? <div key={row.id} className="space-y-2 rounded-2xl bg-muted/50 p-3 text-xs">
          <div className="font-medium">{sportLabel(row.request.sport)} · {kindLabel(row.request.request_type)} · {row.request.city}</div>
          <div className="text-muted-foreground">{dateLabel(row.request.preferred_at)} · {ru ? "Уровень" : "Level"}: {row.request.skill_level ?? "—"}</div>
          {row.request.budget != null ? <div>{ru ? "Бюджет" : "Budget"}: {row.request.budget}</div> : null}
          {row.request.notes ? <p>{row.request.notes}</p> : null}
          {row.status === "pending" ? <div className="flex gap-2">
            <Button size="sm" onClick={() => respond.mutate({ id: row.id, status: "accepted" })} disabled={respond.isPending}>{ru ? "Откликнуться" : "Accept"}</Button>
            <Button size="sm" variant="outline" onClick={() => respond.mutate({ id: row.id, status: "declined" })} disabled={respond.isPending}>{ru ? "Отказаться" : "Decline"}</Button>
          </div> : <span className="text-muted-foreground">{row.status === "accepted" ? (ru ? "Вы откликнулись" : "Response sent") : row.status === "selected" ? (ru ? "Вас выбрали" : "You were selected") : (ru ? "Отказ" : "Declined")}</span>}
        </div> : null) : <p className="text-xs text-muted-foreground">{ru ? "Подходящих входящих запросов пока нет." : "No incoming requests yet."}</p>}
      </div>
    </section>
  );
}
