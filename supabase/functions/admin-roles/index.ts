import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { z } from "npm:zod@3.25.76";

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

const requestSchema = z.object({
  action: z.string(),
  email: z.string().optional(),
  targetUserId: z.string().optional(),
  decision: z.string().optional(),
  verifiedBirthDate: z.string().optional(),
  independentReviewConfirmed: z.boolean().optional(),
}).passthrough();

const reviewSchema = z.object({
  targetUserId: z.string().uuid(),
  decision: z.enum(["approve", "reject"]),
  verifiedBirthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  independentReviewConfirmed: z.boolean(),
});

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);
    const caller = userData.user;

    // Verify caller is admin
    const { data: isAdminData } = await userClient.rpc("has_role", {
      _user_id: caller.id,
      _role: "admin",
    });
    if (!isAdminData) return json({ error: "Forbidden" }, 403);

    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = requestSchema.safeParse(rawBody);
    if (!parsedBody.success) return json({ error: "Dados da solicitação inválidos" }, 400);
    const body = parsedBody.data;
    const action = body.action;

    if (action === "list_age_verifications") {
      const { data: rows, error } = await supabase
        .from("age_verifications")
        .select("user_id,declared_birth_date,verified_birth_date,status,requested_at,reviewed_by,reviewed_at")
        .order("requested_at", { ascending: false })
        .limit(100);
      if (error) return json({ error: "Não foi possível carregar as verificações de idade" }, 500);

      const ids = (rows ?? []).map((row) => row.user_id);
      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("user_id,nome")
        .in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (profilesError) return json({ error: "Não foi possível carregar os perfis" }, 500);

      const verifications = await Promise.all((rows ?? []).map(async (row) => {
        const { data: authUser } = await supabase.auth.admin.getUserById(row.user_id);
        return {
          ...row,
          nome: profiles?.find((profile) => profile.user_id === row.user_id)?.nome ?? null,
          email: authUser?.user?.email ?? null,
        };
      }));
      return json({ verifications });
    }

    if (action === "review_age_verification") {
      const parsedReview = reviewSchema.safeParse(body);
      if (!parsedReview.success) return json({ error: "Informe a conta, a decisão e a confirmação da revisão" }, 400);
      const review = parsedReview.data;
      if (review.decision === "approve" && !review.verifiedBirthDate) {
        return json({ error: "Informe a data de nascimento confirmada" }, 400);
      }
      const { error } = await supabase.rpc("review_age_verification", {
        p_target_user_id: review.targetUserId,
        p_decision: review.decision,
        p_verified_birth_date: review.decision === "approve" ? review.verifiedBirthDate : null,
        p_admin_id: caller.id,
        p_independent_review_confirmed: review.independentReviewConfirmed,
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "list") {
      const { data: roles, error } = await supabase
        .from("user_roles")
        .select("user_id, role, created_at")
        .eq("role", "admin")
        .order("created_at", { ascending: false });
      if (error) return json({ error: error.message }, 500);

      // Fetch emails via admin API
      const enriched = await Promise.all(
        (roles ?? []).map(async (r) => {
          const { data } = await supabase.auth.admin.getUserById(r.user_id);
          return {
            user_id: r.user_id,
            email: data?.user?.email ?? null,
            created_at: r.created_at,
          };
        })
      );
      return json({ admins: enriched });
    }

    if (action === "grant" || action === "revoke") {
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!email || !email.includes("@")) return json({ error: "E-mail inválido" }, 200);

      // Find user by email via admin listUsers (paginate up to a few pages)
      let targetUserId: string | null = null;
      let targetUser: typeof caller | null = null;
      for (let page = 1; page <= 10 && !targetUserId; page++) {
        const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
        if (error) return json({ error: error.message }, 500);
        const match = data.users.find((u) => (u.email ?? "").toLowerCase() === email);
        if (match) {
          targetUserId = match.id;
          targetUser = match;
        }
        if (data.users.length < 200) break;
      }
      if (!targetUserId || !targetUser) return json({ error: "Nenhuma conta encontrada com esse e-mail. A pessoa precisa se cadastrar primeiro." }, 200);

      if (action === "grant") {
        const confirmedAt = targetUser.email_confirmed_at ? new Date(targetUser.email_confirmed_at).getTime() : 0;
        const createdAt = targetUser.created_at ? new Date(targetUser.created_at).getTime() : 0;
        const hasIndependentConfirmation = Boolean(targetUser.confirmation_sent_at && confirmedAt > createdAt);
        if (!hasIndependentConfirmation) {
          return json({ error: "Só é possível promover contas cujo e-mail foi confirmado por um link de confirmação." }, 200);
        }
        const { error } = await supabase
          .from("user_roles")
          .insert({ user_id: targetUserId, role: "admin" });
        if (error && !error.message.includes("duplicate")) return json({ error: error.message }, 500);
        return json({ ok: true });
      } else {
        if (targetUserId === caller.id) {
          return json({ error: "Você não pode remover seu próprio acesso de admin" }, 200);
        }
        const { error } = await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", targetUserId)
          .eq("role", "admin");
        if (error) return json({ error: error.message }, 500);
        return json({ ok: true });
      }
    }

    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
