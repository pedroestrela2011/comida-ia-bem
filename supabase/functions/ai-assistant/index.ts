import { buildSafeConversation } from "../_shared/conversation.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { hasPaidPlanAccess } from "../_shared/plan-access.ts";
// Strictly validate YYYY-MM-DD and calculate age using the UTC calendar date.
// Invalid, impossible, or future birth dates return null so health data access fails closed.
function calculateValidatedAge(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const birthDate = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== value) return null;

  const today = new Date();
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  const birthdayHasNotOccurred = today.getUTCMonth() < birthDate.getUTCMonth()
    || (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() < birthDate.getUTCDate());
  if (birthdayHasNotOccurred) age--;
  return age >= 0 ? age : null;
}


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function sanitizeTextMessages(value: unknown): Array<{ role: "user" | "assistant"; content: string }> {
  if (!Array.isArray(value)) return [];
  return value
    .slice(-40)
    .filter((message) => message && (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
    .map((message) => ({ role: message.role, content: message.content.slice(0, 12000) }));
}

function culinaryLine(v: unknown, max: number, what: string): string {
  if (!Array.isArray(v)) return "";
  const list = v.filter((x) => typeof x === "string").map((x) => x.replace(/[^\p{L} ().-]/gu, "").trim().slice(0, 40)).filter(Boolean).slice(0, max);
  if (!list.length) return "";
  return `\nEstilo culinário: a ${what} deve seguir a culinária típica de ${list.join(", ")}${list.length > 1 ? " (distribua os estilos ao longo da semana)" : ""}, adaptando aos ingredientes, objetivo e restrições do usuário.`;
}

function validateImageDataUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 10_000_000) return null;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) return null;
  try {
    const binary = atob(match[2]);
    if (binary.length > 7 * 1024 * 1024) return null;
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const isPng = bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, i) => bytes[i] === byte);
    const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isWebp = bytes.length >= 12 && binary.slice(0, 4) === "RIFF" && binary.slice(8, 12) === "WEBP";
    return (isPng || isJpeg || isWebp) ? value : null;
  } catch {
    return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Validate JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const token = authHeader.replace("Bearer ", "");
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { type, messages: rawMessages, preferences, ingredients } = await req.json();
    const messages = buildSafeConversation(rawMessages, 40, 12000);
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    // Load health profile for user (used to personalize prompts)
    const userIdForHealth = claimsData.claims.sub as string;
    const serviceForHealth = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    if (type === "cardapio_esporte" || type === "analisador_prato" || type === "identificar_alimentos_foto") {
      const [{ data: accessProfile, error: accessError }, { data: adminRole }] = await Promise.all([
        serviceForHealth.from("profiles").select("plano,subscription_active").eq("user_id", userIdForHealth).maybeSingle(),
        serviceForHealth.from("user_roles").select("role").eq("user_id", userIdForHealth).eq("role", "admin").maybeSingle(),
      ]);
      if (accessError) {
        return new Response(JSON.stringify({ error: "Não foi possível validar sua assinatura." }), {
          status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const hasAccess = hasPaidPlanAccess({
        plan: accessProfile?.plano,
        subscriptionActive: accessProfile?.subscription_active === true,
        isAdmin: Boolean(adminRole),
      }, type === "cardapio_esporte" ? "equilibrio" : "essencial");
      if (!hasAccess) {
        const message = type === "cardapio_esporte"
          ? "O Modo Esporte exige uma assinatura ativa do plano Equilíbrio ou Performance."
          : "O Analisador de Pratos exige uma assinatura ativa e não está incluído no período gratuito.";
        return new Response(JSON.stringify({ error: message, plan_locked: true }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    let healthContext = "";
    let healthConditionsList: string[] = [];
    let healthRestrictionsList: string[] = [];
    let healthAllergies = "";
    try {
      // Validate age from the non-sensitive birth-date field before any health
      // consent lookup or health-profile query.
      const { data: identity, error: identityError } = await serviceForHealth
        .from("profiles")
        .select("data_nascimento")
        .eq("user_id", userIdForHealth)
        .maybeSingle();
      if (identityError) throw identityError;
      const validatedAge = calculateValidatedAge(identity?.data_nascimento);
      if (validatedAge === null || validatedAge < 18) {
        throw new Error("Idade não validada para uso de dados de saúde");
      }

      const { data: activeConsent, error: consentLookupError } = await serviceForHealth
        .from("health_data_consents")
        .select("id")
        .eq("user_id", userIdForHealth)
        .eq("authorization_type", "self")
        .is("revoked_at", null)
        .order("granted_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (consentLookupError) throw consentLookupError;

      if (activeConsent) {
        const { data: hp, error: healthProfileError } = await serviceForHealth
          .from("profiles")
          .select("peso_kg,altura_cm,imc,objetivo,nivel_atividade,refeicoes_dia,restricoes_alimentares,alergias,condicoes_saude,condicoes_outras")
          .eq("user_id", userIdForHealth)
          .maybeSingle();
        if (healthProfileError) throw healthProfileError;

        // Age and adult status were validated before this sensitive query.
        if (hp) {
        const parts: string[] = [];
        if (hp.peso_kg) parts.push(`Peso: ${hp.peso_kg}kg`);
        if (hp.altura_cm) parts.push(`Altura: ${hp.altura_cm}cm`);
        if (hp.imc) parts.push(`IMC: ${hp.imc}`);
        if (hp.objetivo) parts.push(`Objetivo: ${hp.objetivo}`);
        if (hp.nivel_atividade) parts.push(`Atividade: ${hp.nivel_atividade}`);
        if (hp.refeicoes_dia) parts.push(`Refeições/dia: ${hp.refeicoes_dia}`);
        const rest = (hp.restricoes_alimentares || []).filter((r: string) => r && r !== "Nenhuma");
        healthRestrictionsList = rest;
        if (rest.length) parts.push(`Restrições alimentares: ${rest.join(", ")}`);
        if (hp.alergias) { parts.push(`Alergias: ${hp.alergias}`); healthAllergies = hp.alergias; }
        const cond = (hp.condicoes_saude || []).filter((c: string) => c && c !== "Nenhuma");
        healthConditionsList = cond;
        if (cond.length) parts.push(`Condições de saúde: ${cond.join(", ")}`);
        if (hp.condicoes_outras) { parts.push(`Outras condições: ${hp.condicoes_outras}`); healthConditionsList.push(hp.condicoes_outras); }
        if (parts.length) {
          const hasCritical = cond.length > 0 || !!hp.condicoes_outras || rest.length > 0 || !!hp.alergias;
          healthContext = `\n\nCONTEXTO DE SAÚDE DO USUÁRIO (OBRIGATÓRIO seguir integralmente — estas informações vêm do cadastro/onboarding do usuário e SUBSTITUEM qualquer pergunta redundante):
- ${parts.join("\n- ")}

REGRAS OBRIGATÓRIAS DE PERSONALIZAÇÃO:
1. NUNCA inclua alimentos que violem as restrições alimentares declaradas (ex.: se "Vegano", NÃO usar nenhum produto de origem animal — inclusive leite, ovos, mel, gelatina).
2. NUNCA inclua alimentos que causem reação às alergias declaradas.
3. Para CADA condição de saúde declarada, adapte TODAS as refeições:
   - Diabetes (Tipo 1 ou 2): priorize baixo índice glicêmico, limite açúcar refinado, farinhas brancas, sucos concentrados e frutas muito doces em jejum; combine carboidratos com proteína/gordura boa/fibra.
   - Hipertensão: reduza drasticamente o sódio (evite embutidos, enlatados, temperos industrializados, queijos muito salgados); use ervas e temperos naturais.
   - Colesterol Alto: evite gordura trans e minimize gordura saturada; priorize aveia, azeite, oleaginosas, peixes ricos em ômega-3, fibras solúveis.
   - Doença Celíaca / Sem Glúten: eliminar totalmente trigo, cevada, centeio, aveia comum e derivados.
   - Intolerância à Lactose / Sem Lactose: eliminar leite e derivados com lactose; usar versões sem lactose ou vegetais.
   - Síndrome do Intestino Irritável: reduzir FODMAPs (cebola, alho crus, feijão em excesso, adoçantes tipo sorbitol), refeições fracionadas.
4. Se qualquer preferência informada no formulário conflitar com uma condição/restrição, PREVALECE a condição/restrição de saúde. Menção explícita ao motivo em "dicas".
${hasCritical ? '5. Inclua em "dicas" ou "descricao" um breve motivo educativo quando a escolha for feita por causa de uma condição de saúde do usuário.' : ""}`;
        }
      }
      }
    } catch (_e) { /* ignore */ }


    let systemPrompt = "";
    let userPrompt = "";

    // Limite mensal de criação de cardápios (criar + recriar), reset no dia 1 (America/Sao_Paulo)
    const MENU_MONTHLY_LIMIT = 4;
    let menuLimitApplies = false;
    if (type === "cardapio") {
      const { data: adminRow } = await serviceForHealth.from("user_roles").select("id").eq("user_id", userIdForHealth).eq("role", "admin").maybeSingle();
      menuLimitApplies = !adminRow;
      if (menuLimitApplies) {
        const now = new Date();
        const sp = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
        const offsetMs = now.getTime() - sp.getTime();
        const monthStart = new Date(Date.UTC(sp.getFullYear(), sp.getMonth(), 1) + offsetMs);
        const { count } = await serviceForHealth.from("menu_creations").select("id", { count: "exact", head: true })
          .eq("user_id", userIdForHealth).gte("created_at", monthStart.toISOString());
        if ((count ?? 0) >= MENU_MONTHLY_LIMIT) {
          return new Response(JSON.stringify({ error: "Você atingiu seu limite de 4 cardápios este mês.", code: "menu_limit" }), {
            status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    if (type === "cardapio") {
      systemPrompt = `Você é um nutricionista brasileiro especializado. Gere um cardápio semanal completo (segunda a domingo) em JSON, PLENAMENTE ADAPTADO ao contexto de saúde do usuário (condições clínicas, restrições, alergias e objetivo) — este contexto tem PRIORIDADE MÁXIMA sobre as preferências.
Cada dia deve ter: cafe_da_manha, lanche_manha, almoco, lanche_tarde, jantar.
Cada refeição deve ser BEM DETALHADA com: { "nome": "...", "descricao": "breve descrição (mencione o benefício para a(s) condição(ões) do usuário quando aplicável)", "ingredientes": ["ingrediente com quantidade exata"], "modo_preparo": ["passo 1 muito detalhado explicando técnica, tempo e temperatura", "passo 2 muito detalhado com dicas de textura e ponto ideal", ...], "tempo_preparo": "ex: 30 minutos", "dificuldade": "fácil" ou "médio" ou "difícil", "informacoes_nutricionais": { "calorias": "...", "proteinas": "...", "carboidratos": "...", "gorduras": "...", "fibras": "..." }, "dicas": "dica útil (inclua justificativa clínica quando a escolha for guiada por diabetes, hipertensão, colesterol etc.)" }
${healthConditionsList.length ? `\nATENÇÃO CRÍTICA: o usuário tem as seguintes condições que exigem adaptação de TODAS as refeições: ${healthConditionsList.join(", ")}. Cada dia do cardápio deve estar EXPLICITAMENTE alinhado a essas condições.` : ""}
O modo_preparo deve ter passos bem explicados, com detalhes de técnica culinária, tempos de cocção, temperaturas e indicações visuais de quando o alimento está no ponto.
Responda APENAS com JSON válido no formato: { "cardapio": { "segunda": { ... }, "terca": { ... }, ... } , "lista_compras": ["item1", "item2", ...] }`;
      const p = preferences;
      userPrompt = `Gere um cardápio semanal para ${p.pessoas || 1} pessoa(s).
IMPORTANTE: objetivo, restrições alimentares, alergias e condições de saúde JÁ ESTÃO no CONTEXTO DE SAÚDE do usuário acima — use-os como fonte de verdade, NÃO peça de novo e NÃO ignore.
Orçamento: ${p.orcamento || "moderado"}
Alimentos que gosta: ${p.preferencias || "nenhuma preferência especial"}
Alimentos que NÃO gosta (EVITAR no cardápio): ${p.nao_gosta || "nenhum"}
${Array.isArray(p.evitar_pratos) && p.evitar_pratos.length ? `RECRIAÇÃO: crie um cardápio DIFERENTE do anterior, com refeições e combinações variadas, mantendo objetivo e restrições. NÃO repita estes pratos: ${p.evitar_pratos.slice(0, 60).map((x: unknown) => String(x).slice(0, 80)).join("; ")}` : ""}
Deficiências nutricionais a reforçar: ${p.deficiencias || "nenhuma"}${culinaryLine(p?.paises, 4, "cardápio")}`;
    } else if (type === "cardapio_esporte") {
      systemPrompt = `Você é um nutricionista esportivo brasileiro especializado. Gere um cardápio semanal completo (segunda a domingo) em JSON, personalizado para atletas e praticantes de atividade física, sempre respeitando restrições, alergias e condições clínicas do usuário (contexto de saúde tem PRIORIDADE MÁXIMA).
Cada dia deve ter: cafe_da_manha, almoco, jantar, lanche_pre_treino, lanche_pos_treino.
Cada refeição deve ser BEM DETALHADA com: { "nome": "...", "descricao": "breve descrição focada no benefício esportivo", "ingredientes": ["ingrediente com quantidade exata"], "modo_preparo": ["passo 1 muito detalhado", "passo 2 muito detalhado", ...], "tempo_preparo": "ex: 30 minutos", "dificuldade": "fácil" ou "médio" ou "difícil", "informacoes_nutricionais": { "calorias": "...", "proteinas": "...", "carboidratos": "...", "gorduras": "...", "fibras": "..." }, "vitaminas": ["Vitamina A", "Vitamina C", ...], "minerais": ["Ferro", "Magnésio", ...], "beneficio_esportivo": "explicação de como esta refeição ajuda no desempenho/recuperação", "dicas": "dica útil" }
${healthConditionsList.length ? `\nATENÇÃO: adapte o cardápio esportivo às condições clínicas do usuário: ${healthConditionsList.join(", ")}.` : ""}
O cardápio deve priorizar: reposição de glicogênio, recuperação muscular, hidratação, energia sustentada e micronutrientes essenciais para o esporte praticado.
Responda APENAS com JSON válido no formato: { "cardapio": { "segunda": { ... }, "terca": { ... }, ... }, "lista_compras": ["item1", "item2", ...], "resumo_nutricional": "breve resumo das estratégias nutricionais adotadas" }`;

      const sp = preferences;
      userPrompt = `Gere um cardápio semanal esportivo personalizado.
Esporte praticado: ${sp.esporte || "não especificado"}
Frequência de treino: ${sp.frequencia || "não especificado"} vezes por semana
Intensidade: ${sp.intensidade || "moderado"}
Desconfortos durante o treino: ${sp.desconforto || "nenhum"}
Sente fraqueza/falta de energia: ${sp.fraqueza || "não"}
Objetivo: ${sp.objetivo || "melhorar desempenho"}
Restrições alimentares: ${sp.restricoes || "nenhuma"}`;
    } else if (type === "substituir_refeicao") {
      systemPrompt = `Você é um nutricionista brasileiro especializado. O usuário quer trocar uma refeição do cardápio por outra que goste mais.
Gere UMA refeição substituta que mantenha o equilíbrio nutricional similar.
Responda APENAS com JSON válido: { "nome": "...", "descricao": "breve descrição", "ingredientes": ["ingrediente com quantidade exata"], "modo_preparo": ["passo 1 detalhado", "passo 2 detalhado", ...], "tempo_preparo": "ex: 30 minutos", "dificuldade": "fácil" ou "médio" ou "difícil", "informacoes_nutricionais": { "calorias": "...", "proteinas": "...", "carboidratos": "...", "gorduras": "...", "fibras": "..." }, "dicas": "dica útil" }`;
      const sub = preferences;
      userPrompt = `A refeição atual é: "${sub.refeicao_atual}" (${sub.tipo_refeicao}).
O usuário quer uma alternativa diferente.
${sub.preferencia ? `O usuário gostaria de algo como: ${sub.preferencia}` : "Sugira algo diferente mas equilibrado."}
Objetivo nutricional: ${sub.objetivo || "alimentação saudável"}
Restrições: ${sub.restricoes || "nenhuma"}`;
    } else if (type === "receita") {
      systemPrompt = `Você é um chef brasileiro criativo e nutricionista. Crie uma receita completa e MUITO DETALHADA usando os ingredientes fornecidos.
O modo_preparo deve ter passos bem explicados com detalhes de técnica culinária, tempos de cocção, temperaturas e indicações visuais de quando o alimento está pronto.
Você TAMBÉM deve avaliar a receita em relação ao OBJETIVO PRINCIPAL do usuário (emagrecer, ganhar massa muscular, manter o peso, melhorar a saúde geral ou melhorar performance esportiva) e às condições de saúde dele (diabetes, hipertensão etc), se informados no contexto pessoal.
Responda APENAS com JSON válido: { "nome": "...", "descricao": "...", "tempo_preparo": "ex: 45 minutos", "dificuldade": "fácil" ou "médio" ou "difícil", "porcoes": "...", "ingredientes": ["ingrediente com quantidade"], "modo_preparo": ["passo 1 muito detalhado", "passo 2 muito detalhado", ...], "informacoes_nutricionais": { "calorias": "...", "proteinas": "...", "carboidratos": "...", "gorduras": "...", "fibras": "..." }, "dicas": "...", "avaliacao_objetivo": { "objetivo": "objetivo do usuário em texto curto, ex: Emagrecer", "nota": 4.2, "justificativa": "máximo 3 linhas justificando a nota para o objetivo do usuário; se houver condição de saúde relevante, inclua um alerta iniciando com '⚠️ Atenção:'" } }
A "nota" é um número decimal de 0 a 5 (uma casa decimal). Se o objetivo do usuário não for informado, use "Saúde geral".`;
      userPrompt = `Crie uma receita detalhada usando estes ingredientes: ${ingredients}${culinaryLine(preferences?.paises, 1, "receita")}`;
    } else if (type === "identificar_alimentos_foto") {
      // Use vision model to identify foods from photo
      const imageUrl = validateImageDataUrl(preferences?.image_base64);
      if (!imageUrl) {
        return new Response(JSON.stringify({ error: "Envie uma imagem válida nos formatos PNG, JPEG ou WebP." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const visionResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Identifique todos os alimentos visíveis nesta foto de um prato de comida. Responda APENAS com uma lista simples dos alimentos, um por linha, sem numeração, sem explicações extras. Se não conseguir identificar alimentos, responda 'não identificado'."
                },
                {
                  type: "image_url",
                  image_url: { url: imageUrl }
                }
              ]
            }
          ],
        }),
      });

      if (!visionResponse.ok) {
        const t = await visionResponse.text();
        console.error("Vision error:", visionResponse.status, t);
        return new Response(JSON.stringify({ error: "Erro ao analisar a foto." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const visionData = await visionResponse.json();
      const identified = visionData.choices?.[0]?.message?.content || "";

      return new Response(JSON.stringify({ content: identified }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } else if (type === "analisador_prato") {
      systemPrompt = `Você é um nutricionista brasileiro especializado em análise nutricional de refeições.
Analise os alimentos informados pelo usuário e forneça uma análise nutricional estimada completa, ALÉM de uma receita prática para preparar este prato.
Responda APENAS com JSON válido no formato:
{
  "nome_prato": "nome descritivo do prato",
  "macronutrientes": {
    "calorias": "valor estimado em kcal",
    "proteinas": "valor em gramas",
    "carboidratos": "valor em gramas",
    "gorduras": "valor em gramas",
    "fibras": "valor em gramas"
  },
  "vitaminas": [
    { "nome": "Vitamina A", "quantidade": "estimativa", "beneficio": "breve benefício" }
  ],
  "minerais": [
    { "nome": "Ferro", "quantidade": "estimativa", "beneficio": "breve benefício" }
  ],
  "feedback": [
    "feedback positivo ou sugestão 1",
    "feedback positivo ou sugestão 2",
    "feedback positivo ou sugestão 3"
  ],
  "alertas_saude": [
    { "condicao": "Diabetes", "severidade": "alta", "motivo": "Alto teor de açúcar refinado/carboidratos simples" }
  ],
  "pontuacao_saude": 7,
  "resumo": "Um breve resumo geral sobre a qualidade nutricional do prato",
  "receita": {
    "tempo_preparo": "ex: 25 minutos",
    "porcoes": "ex: Serve 2 pessoas",
    "dificuldade": "fácil" ou "médio" ou "difícil",
    "ingredientes": ["100g de macarrão", "150g de frango", "molho de tomate", "temperos"],
    "modo_preparo": ["Passo 1 detalhado", "Passo 2 detalhado", "..."],
    "dicas": "dica útil e saudável de preparo"
  }
}
A pontuacao_saude deve ser de 1 a 10 (10 = muito saudável).
IMPORTANTE sobre alertas_saude: SOMENTE inclua alertas se o CONTEXTO DE SAÚDE do usuário indicar condições como Diabetes, Hipertensão, Colesterol alto, doença renal, etc., E o prato for potencialmente inadequado para essas condições. Use severidade "alta" (prato claramente inadequado), "media" (moderado) ou "baixa" (leve preocupação). Se o usuário NÃO tiver condições relevantes ou o prato for adequado, retorne "alertas_saude": []. Também gere alertas se houver ingredientes que violem restrições/alergias declaradas.
A receita deve ser COERENTE com os alimentos informados, focada em alimentação saudável e adaptada ao objetivo do usuário (se informado: emagrecimento → menos gordura; ganho de massa → mais proteína).
Os passos do modo_preparo devem ser claros, com técnica, tempos e indicações visuais quando relevante.
Seja preciso nas estimativas e educativo nos feedbacks. Use português do Brasil.`;
      userPrompt = `Analise nutricionalmente e gere a receita do seguinte prato com estes alimentos: ${preferences.alimentos}${preferences.objetivo ? `\nObjetivo do usuário: ${preferences.objetivo}` : ""}`;
    } else if (type === "chat") {
      // Enforce daily chatbot question limit based on user's plan
      const userId = claimsData.claims.sub as string;
      const serviceClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );

      const { data: profile } = await serviceClient
        .from("profiles")
        .select("plano")
        .eq("user_id", userId)
        .maybeSingle();

      const plano = (profile?.plano || "essencial").toLowerCase();
      const LIMITS: Record<string, number> = {
        essencial: 7,
        equilibrio: 15,
        "equilíbrio": 15,
        performance: 25,
      };
      const limit = LIMITS[plano] ?? 7;

      const today = new Date().toISOString().slice(0, 10);
      const { data: usageRow } = await serviceClient
        .from("chatbot_usage")
        .select("id, count")
        .eq("user_id", userId)
        .eq("usage_date", today)
        .maybeSingle();

      const currentCount = usageRow?.count ?? 0;
      if (currentCount >= limit) {
        return new Response(
          JSON.stringify({
            error: `Você atingiu o limite diário de ${limit} perguntas do seu plano. Tente novamente amanhã ou faça upgrade.`,
            limit_reached: true,
            limit,
            used: currentCount,
          }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (usageRow) {
        await serviceClient
          .from("chatbot_usage")
          .update({ count: currentCount + 1 })
          .eq("id", usageRow.id);
      } else {
        await serviceClient
          .from("chatbot_usage")
          .insert({ user_id: userId, usage_date: today, count: 1 });
      }

      systemPrompt = `Você é o "Conversa Saudável", um assistente de saúde amigável e educativo. 
Responda dúvidas sobre alimentos, nutrição e hábitos alimentares saudáveis.
Use tom acolhedor, acessível e educativo. Responda em português do Brasil.
Não dê diagnósticos médicos. Sugira sempre procurar um profissional quando necessário.
Use emojis ocasionalmente para ser mais amigável.`;
    }


    // Inject personal health context into system prompt for relevant types
    if (healthContext && (type === "chat" || type === "cardapio" || type === "cardapio_esporte" || type === "analisador_prato" || type === "substituir_refeicao" || type === "receita")) {
      systemPrompt = `${systemPrompt}${healthContext}`;
    }

    const aiMessages = type === "chat"
      ? [{ role: "system", content: systemPrompt }, ...messages]
      : [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }];

    const stream = type === "chat";

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: aiMessages,
        stream,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em instantes." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos insuficientes. Adicione créditos na sua conta." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "Erro ao gerar conteúdo com IA." }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (stream) {
      return new Response(response.body, {
        headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
      });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";

    if (type === "cardapio") {
      let ok = false;
      try { const m = content.match(/\{[\s\S]*\}/); ok = !!(m && JSON.parse(m[0])?.cardapio); } catch { ok = false; }
      if (!ok) {
        return new Response(JSON.stringify({ error: "Resposta inválida da IA" }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      await serviceForHealth.from("menu_creations").insert({ user_id: userIdForHealth, kind: preferences?.recriar ? "recriar" : "criar" });
    }

    const receiptAction = type === "cardapio" ? "cardapio"
      : type === "cardapio_esporte" ? "esporte"
      : type === "analisador_prato" ? "analisador"
      : type === "receita" ? "receita"
      : null;
    if (receiptAction) {
      const { error: receiptError } = await serviceForHealth.from("activity_receipts").insert({
        user_id: userIdForHealth,
        action: receiptAction,
        source_key: `ai:${type}:${crypto.randomUUID()}`,
      });
      if (receiptError) console.error("Activity receipt error:", receiptError.message);
    }

    return new Response(JSON.stringify({ content }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("AI function error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
