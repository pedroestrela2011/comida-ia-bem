import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { hasPaidPlanAccess } from "../_shared/plan-access.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const token = authHeader.slice(7);
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims?.sub) return json({ error: "Unauthorized" }, 401);
    const userId = claimsData.claims.sub as string;
    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const [{ data: profile, error: profileError }, { data: adminRole }] = await Promise.all([
      service.from("profiles").select("plano,subscription_active").eq("user_id", userId).maybeSingle(),
      service.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle(),
    ]);
    if (profileError) return json({ error: "Não foi possível validar o plano." }, 503);
    const hasAccess = hasPaidPlanAccess({
      plan: profile?.plano,
      subscriptionActive: profile?.subscription_active === true,
      isAdmin: Boolean(adminRole),
    }, "performance");
    if (!hasAccess) return json({ error: "Recurso exclusivo do plano Performance" }, 403);

    const [xpRes, eventsRes, scoresRes, actionsRes, existingRes] = await Promise.all([
      service.from("user_xp").select("total_xp,longest_streak").eq("user_id", userId).maybeSingle(),
      service.from("xp_events").select("action_type,metadata,created_at").eq("user_id", userId),
      service.from("daily_scores").select("total_score,streak").eq("user_id", userId),
      service.from("daily_actions").select("action_type").eq("user_id", userId),
      service.from("user_achievements").select("achievement_key").eq("user_id", userId),
    ]);
    const readError = [xpRes, eventsRes, scoresRes, actionsRes, existingRes].find((result) => result.error);
    if (readError?.error) return json({ error: "Não foi possível verificar as conquistas." }, 500);

    const totalXP = Number(xpRes.data?.total_xp ?? 0);
    const longestXPStreak = Number(xpRes.data?.longest_streak ?? 0);
    const events = eventsRes.data ?? [];
    const scores = scoresRes.data ?? [];
    const actions = actionsRes.data ?? [];
    const existing = new Set((existingRes.data ?? []).map((row) => row.achievement_key as string));
    const countAction = (action: string) => events.filter((event) => event.action_type === action).length;
    const countDailyAction = (action: string) => actions.filter((actionRow) => actionRow.action_type === action).length;
    const totalAccumulatedScore = scores.reduce((sum, row) => sum + Number(row.total_score ?? 0), 0);
    const longestDailyStreak = scores.reduce((max, row) => Math.max(max, Number(row.streak ?? 0)), 0);
    const everLostStreak = events.some((event) => (event.metadata as Record<string, unknown> | null)?.streak_lost === true);
    const hasEarlyMenu = events.some((event) => event.action_type === "cardapio" && new Date(event.created_at).getUTCHours() < 9);
    const features = new Set(events.map((event) => event.action_type as string));
    const longestStreak = Math.max(longestXPStreak, longestDailyStreak);

    const conditions: Record<string, boolean> = {
      streak_3: longestStreak >= 3,
      streak_7: longestStreak >= 7,
      streak_14: longestDailyStreak >= 14,
      streak_15: longestXPStreak >= 15,
      streak_30: longestStreak >= 30,
      streak_60: longestDailyStreak >= 60,
      streak_90: longestDailyStreak >= 90,
      perfect_day: false,
      perfect_week: false,
      perfect_30: false,
      perfect_90: false,
      rec_1: countAction("receita") >= 1,
      rec_5: countAction("receita") >= 5,
      rec_20: countAction("receita") >= 20,
      rec_50: countAction("receita") >= 50,
      ana_1: countAction("analisador") >= 1,
      ana_10: countAction("analisador") >= 10,
      ana_50: countAction("analisador") >= 50,
      esp_1: countAction("esporte") >= 1,
      esp_10: countAction("esporte") >= 10,
      esp_30: countAction("esporte") >= 30,
      prog_1: countAction("progresso") >= 1,
      prog_5: countAction("progresso") >= 5,
      prog_20: countAction("progresso") >= 20,
      pdf_1: countAction("pdf") >= 1,
      pdf_10: countAction("pdf") >= 10,
      sec_curioso: ["cardapio", "receita", "analisador", "esporte", "progresso", "pdf"].every((action) => features.has(action)),
      sec_madrugador: hasEarlyMenu,
      sec_heroi_fds: false,
      sec_sem_erro: false,
      sec_ave: longestXPStreak >= 30 && !everLostStreak,
      sec_silencioso: totalXP >= 5000 && !everLostStreak,
      sec_alem: totalXP >= 10000,
      score_100: totalAccumulatedScore >= 100,
      score_500: totalAccumulatedScore >= 500,
      score_1000: totalAccumulatedScore >= 1000,
      score_2500: totalAccumulatedScore >= 2500,
      score_5000: totalAccumulatedScore >= 5000,
      first_cardapio: countDailyAction("cardapio") >= 1,
      cardapios_10: countDailyAction("cardapio") >= 10,
      first_analise: countDailyAction("analisador") >= 1,
      analises_10: countDailyAction("analisador") >= 10,
      first_progresso: countDailyAction("progresso") >= 1,
      exercicios_5: countDailyAction("exercicio") >= 5,
    };

    const newlyUnlocked: string[] = [];
    for (const [key, unlocked] of Object.entries(conditions)) {
      if (!unlocked || existing.has(key)) continue;
      const { error } = await service.from("user_achievements").insert({ user_id: userId, achievement_key: key });
      if (!error) newlyUnlocked.push(key);
      else if (!error.message.toLowerCase().includes("duplicate")) console.error("Achievement insert error:", error.message);
    }
    return json({ unlocked: [...existing, ...newlyUnlocked], newly_unlocked: newlyUnlocked });
  } catch (error) {
    console.error("sync-achievements error:", error);
    return json({ error: "Erro inesperado." }, 500);
  }
});
