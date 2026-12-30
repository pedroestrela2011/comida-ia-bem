CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR _user_id IS NULL OR _user_id <> auth.uid() THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.has_plan_access(_user_id uuid, _required_plan text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  required_rank integer;
BEGIN
  required_rank := CASE _required_plan
    WHEN 'essencial' THEN 1
    WHEN 'equilibrio' THEN 2
    WHEN 'performance' THEN 3
    ELSE 0
  END;
  IF auth.uid() IS NULL OR _user_id IS NULL OR required_rank = 0 THEN RETURN false; END IF;
  IF auth.uid() <> _user_id AND NOT public.has_role(auth.uid(), 'admin') THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'admin'
  ) OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = _user_id
      AND subscription_active
      AND CASE plano
        WHEN 'essencial' THEN 1
        WHEN 'equilibrio' THEN 2
        WHEN 'performance' THEN 3
        ELSE 0
      END >= required_rank
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.has_plan_access(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_plan_access(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.protect_profile_subscription_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_user NOT IN ('service_role', 'postgres') AND (
    NEW.plano IS DISTINCT FROM OLD.plano
    OR NEW.trial_ends_at IS DISTINCT FROM OLD.trial_ends_at
    OR NEW.subscription_active IS DISTINCT FROM OLD.subscription_active
    OR NEW.data_nascimento IS DISTINCT FROM OLD.data_nascimento
  ) THEN
    RAISE EXCEPTION 'Os dados protegidos do perfil são atualizados somente pelo servidor';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _pais text := NEW.raw_user_meta_data->>'pais';
  _health jsonb := NEW.raw_user_meta_data->'health';
  _unidade_peso text := CASE WHEN _pais = 'Estados Unidos' THEN 'lb' ELSE 'kg' END;
  _unidade_altura text := CASE WHEN _pais = 'Estados Unidos' THEN 'ft' ELSE 'cm' END;
  _idioma text := CASE WHEN _pais = 'Brasil' THEN 'pt' ELSE 'en' END;
  _birth_date date;
  _age integer;
  _peso numeric := NULLIF(_health->>'peso_kg','')::numeric;
  _altura numeric := NULLIF(_health->>'altura_cm','')::numeric;
  _imc numeric := CASE
    WHEN _peso IS NOT NULL AND _altura IS NOT NULL AND _altura > 0
    THEN round((_peso / ((_altura/100.0) * (_altura/100.0)))::numeric, 2)
    ELSE NULL
  END;
BEGIN
  BEGIN
    _birth_date := NULLIF(NEW.raw_user_meta_data->>'data_nascimento', '')::date;
  EXCEPTION WHEN others THEN
    _birth_date := NULL;
  END;
  IF _birth_date IS NULL OR _birth_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Data de nascimento inválida';
  END IF;
  _age := EXTRACT(YEAR FROM age(CURRENT_DATE, _birth_date))::integer;
  IF _age < 12 THEN
    RAISE EXCEPTION 'Idade mínima de 12 anos';
  END IF;

  INSERT INTO public.profiles (
    user_id, nome, data_nascimento, pais, plano, trial_ends_at,
    peso_kg, altura_cm, imc, objetivo, nivel_atividade, refeicoes_dia,
    restricoes_alimentares, alergias, condicoes_saude, condicoes_outras,
    unidade_peso, unidade_altura, idioma, onboarding_completo
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nome', ''),
    _birth_date,
    _pais,
    'essencial',
    CASE WHEN _age >= 18 THEN now() + interval '7 days' ELSE NULL END,
    _peso,
    _altura,
    _imc,
    _health->>'objetivo',
    _health->>'nivel_atividade',
    NULLIF(_health->>'refeicoes_dia','')::int,
    COALESCE(
      ARRAY(SELECT jsonb_array_elements_text(_health->'restricoes_alimentares')),
      ARRAY[]::text[]
    ),
    _health->>'alergias',
    COALESCE(
      ARRAY(SELECT jsonb_array_elements_text(_health->'condicoes_saude')),
      ARRAY[]::text[]
    ),
    _health->>'condicoes_outras',
    _unidade_peso,
    _unidade_altura,
    _idioma,
    COALESCE((_health->>'onboarding_completo')::boolean, _health IS NOT NULL)
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.has_valid_health_consent(_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_birth date; v_age integer;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  IF auth.uid() <> _user_id AND NOT public.has_role(auth.uid(), 'admin') THEN
    RETURN false;
  END IF;
  SELECT data_nascimento INTO v_birth FROM public.profiles WHERE user_id = _user_id;
  IF v_birth IS NULL OR v_birth > CURRENT_DATE THEN RETURN false; END IF;
  v_age := EXTRACT(YEAR FROM age(CURRENT_DATE, v_birth))::integer;
  RETURN EXISTS (
    SELECT 1 FROM public.health_data_consents c
    WHERE c.user_id = _user_id AND c.revoked_at IS NULL AND (
      (v_age >= 18 AND c.authorization_type = 'self')
      OR (v_age >= 12 AND v_age < 18 AND c.authorization_type = 'guardian'
        AND c.guardian_user_id IS NOT NULL
        AND c.guardian_user_id <> c.user_id
        AND COALESCE(trim(c.guardian_relationship), '') <> '')
    )
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.save_health_profile_with_consent(p_profile_data jsonb, p_policy_version text, p_consent_text text, p_confirm_consent boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_user_id uuid := auth.uid(); v_birth_date date; v_age integer;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
  SELECT data_nascimento INTO v_birth_date FROM public.profiles WHERE user_id = v_user_id;
  IF v_birth_date IS NULL THEN RAISE EXCEPTION 'Data de nascimento não encontrada'; END IF;
  v_age := EXTRACT(YEAR FROM age(CURRENT_DATE, v_birth_date))::integer;
  IF v_age < 12 THEN RAISE EXCEPTION 'Idade mínima de 12 anos'; END IF;
  IF p_confirm_consent AND NOT public.has_valid_health_consent(v_user_id) THEN
    IF v_age < 18 THEN
      RAISE EXCEPTION 'A autorização de um responsável deve ser registrada em uma conta adulta verificada';
    END IF;
    IF COALESCE(trim(p_policy_version), '') = '' OR COALESCE(trim(p_consent_text), '') = '' THEN RAISE EXCEPTION 'Versão e texto do consentimento são obrigatórios'; END IF;
    INSERT INTO public.health_data_consents (user_id, policy_version, purpose, consent_text, authorization_type, declaration_context)
    VALUES (v_user_id, p_policy_version, 'Personalização de cardápios, receitas, alertas alimentares e recursos solicitados pelo usuário', p_consent_text, 'self', 'in_app_self');
    INSERT INTO public.compliance_audit_logs (user_id, event_type, details) VALUES (v_user_id, 'health_consent_granted', jsonb_build_object('policy_version', p_policy_version, 'minor', false));
  END IF;
  IF NOT public.has_valid_health_consent(v_user_id) THEN RAISE EXCEPTION 'É necessária autorização válida para salvar e utilizar dados de saúde'; END IF;
  UPDATE public.profiles AS p SET peso_kg = v.peso_kg, altura_cm = v.altura_cm, imc = v.imc, objetivo = v.objetivo, nivel_atividade = v.nivel_atividade, refeicoes_dia = v.refeicoes_dia, restricoes_alimentares = v.restricoes_alimentares, alergias = v.alergias, condicoes_saude = v.condicoes_saude, condicoes_outras = v.condicoes_outras, onboarding_completo = COALESCE(v.onboarding_completo, p.onboarding_completo)
  FROM jsonb_to_record(p_profile_data) AS v(peso_kg numeric, altura_cm numeric, imc numeric, objetivo text, nivel_atividade text, refeicoes_dia integer, restricoes_alimentares text[], alergias text, condicoes_saude text[], condicoes_outras text, onboarding_completo boolean)
  WHERE p.user_id = v_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Perfil não encontrado'; END IF;
END $function$;

CREATE TABLE IF NOT EXISTS public.activity_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  action text NOT NULL,
  source_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  xp_awarded_at timestamptz,
  daily_recorded_at timestamptz,
  CONSTRAINT activity_receipts_user_action_source_unique UNIQUE (user_id, action, source_key)
);
ALTER TABLE public.activity_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.activity_receipts FROM anon, authenticated;
GRANT ALL ON public.activity_receipts TO service_role;

CREATE TABLE IF NOT EXISTS public.recipe_question_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  recipe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.recipe_question_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recipe_question_events FROM anon, authenticated;
GRANT ALL ON public.recipe_question_events TO service_role;

CREATE OR REPLACE FUNCTION public.sync_activity_receipts(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'Usuário inválido'; END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  INSERT INTO public.activity_receipts (user_id, action, source_key)
  SELECT user_id, 'progresso', 'progress_records:' || id::text
  FROM public.progress_records WHERE user_id = p_user_id
  ON CONFLICT (user_id, action, source_key) DO NOTHING;
  INSERT INTO public.activity_receipts (user_id, action, source_key)
  SELECT user_id, 'pdf', 'pdf_downloads:' || id::text
  FROM public.pdf_downloads WHERE user_id = p_user_id
  ON CONFLICT (user_id, action, source_key) DO NOTHING;
  INSERT INTO public.activity_receipts (user_id, action, source_key)
  SELECT d.user_id, 'meal_completed', 'food_tracking_days:' || d.id::text || ':' || m.key
  FROM public.food_tracking_days d
  CROSS JOIN LATERAL jsonb_each(COALESCE(d.meals, '{}'::jsonb)) m
  WHERE d.user_id = p_user_id AND m.value->>'status' = 'cumprida'
  ON CONFLICT (user_id, action, source_key) DO NOTHING;
END;
$function$;
REVOKE ALL ON FUNCTION public.sync_activity_receipts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_activity_receipts(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.award_xp(p_action text, p_metadata jsonb DEFAULT '{}'::jsonb)
 RETURNS user_xp
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_row public.user_xp;
  v_amount integer;
  v_bonus integer := 0;
  v_today date := CURRENT_DATE;
  v_diff integer;
  v_new_streak integer;
  v_new_longest integer;
  v_shield_available boolean;
  v_streak_lost boolean := false;
  v_receipt_id uuid;
  v_event_metadata jsonb := COALESCE(p_metadata, '{}'::jsonb);
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
  IF NOT public.has_plan_access(v_user_id, 'performance') THEN
    RAISE EXCEPTION 'Recurso exclusivo do plano Performance';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_user_id AND gamificacao_ativa) THEN
    RAISE EXCEPTION 'A Jornada de Evolução está desativada';
  END IF;
  IF jsonb_typeof(v_event_metadata) <> 'object' THEN RAISE EXCEPTION 'Metadados inválidos'; END IF;
  v_amount := CASE p_action
    WHEN 'meal_completed' THEN 10
    WHEN 'cardapio' THEN 20
    WHEN 'analisador' THEN 15
    WHEN 'receita' THEN 15
    WHEN 'esporte' THEN 25
    WHEN 'progresso' THEN 20
    WHEN 'pdf' THEN 10
    ELSE 0
  END;
  IF v_amount = 0 THEN RAISE EXCEPTION 'Ação de XP inválida'; END IF;

  PERFORM public.sync_activity_receipts(v_user_id);
  SELECT id INTO v_receipt_id
  FROM public.activity_receipts
  WHERE user_id = v_user_id AND action = p_action AND xp_awarded_at IS NULL
  ORDER BY created_at DESC LIMIT 1
  FOR UPDATE;
  IF v_receipt_id IS NULL THEN
    RAISE EXCEPTION 'Nenhuma atividade confirmada disponível para esta recompensa';
  END IF;
  UPDATE public.activity_receipts SET xp_awarded_at = now() WHERE id = v_receipt_id;
  v_event_metadata := v_event_metadata || jsonb_build_object('activity_receipt_id', v_receipt_id);

  SELECT * INTO v_row FROM public.ensure_user_xp();
  SELECT * INTO v_row FROM public.user_xp WHERE user_id = v_user_id FOR UPDATE;
  v_new_streak := v_row.current_streak;
  v_new_longest := v_row.longest_streak;
  v_shield_available := v_row.streak_shield_available;

  IF v_row.last_action_date IS DISTINCT FROM v_today THEN
    IF v_row.last_action_date IS NOT NULL THEN
      v_diff := v_today - v_row.last_action_date;
      IF v_diff = 1 THEN
        v_new_streak := v_new_streak + 1;
      ELSIF v_diff > 1 THEN
        IF v_shield_available THEN
          v_shield_available := false;
          v_new_streak := v_new_streak + 1;
        ELSE
          v_streak_lost := true;
          v_new_streak := 1;
        END IF;
      END IF;
    ELSE
      v_new_streak := 1;
    END IF;
    v_new_longest := GREATEST(v_new_longest, v_new_streak);
    IF v_new_streak = 7 THEN v_bonus := 100; END IF;
    IF v_new_streak = 30 THEN v_bonus := 500; END IF;
  END IF;

  IF v_streak_lost THEN
    v_event_metadata := v_event_metadata || jsonb_build_object('streak_lost', true);
  END IF;
  INSERT INTO public.xp_events (user_id, action_type, xp_amount, metadata)
  VALUES (v_user_id, p_action, v_amount, v_event_metadata);
  IF v_bonus > 0 THEN
    INSERT INTO public.xp_events (user_id, action_type, xp_amount, metadata)
    VALUES (v_user_id, CASE WHEN v_new_streak = 30 THEN 'bonus_streak_30' ELSE 'bonus_streak_7' END, v_bonus, jsonb_build_object('streak', v_new_streak));
  END IF;

  UPDATE public.user_xp
  SET total_xp = total_xp + v_amount + v_bonus,
      current_streak = v_new_streak,
      longest_streak = v_new_longest,
      last_action_date = v_today,
      streak_shield_available = v_shield_available,
      shield_month = COALESCE(v_row.shield_month, to_char(CURRENT_DATE, 'YYYY-MM'))
  WHERE user_id = v_user_id
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.register_daily_action(p_action text, p_metadata jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_today date := CURRENT_DATE;
  v_points integer;
  v_card integer; v_prog integer; v_anal integer; v_exer integer;
  v_prev integer; v_cons integer; v_total integer;
  v_receipt_action text;
  v_receipt_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
  IF NOT public.has_plan_access(v_user, 'performance') THEN RAISE EXCEPTION 'Recurso exclusivo do plano Performance'; END IF;
  v_points := CASE p_action WHEN 'cardapio' THEN 40 WHEN 'progresso' THEN 20 WHEN 'analisador' THEN 15 WHEN 'exercicio' THEN 15 ELSE 0 END;
  IF v_points = 0 THEN RAISE EXCEPTION 'Ação inválida'; END IF;
  v_receipt_action := CASE p_action WHEN 'exercicio' THEN 'esporte' ELSE p_action END;
  IF p_metadata IS NULL OR jsonb_typeof(p_metadata) <> 'object' OR length(p_metadata::text) > 2000 THEN p_metadata := '{}'::jsonb; END IF;

  PERFORM public.sync_activity_receipts(v_user);
  SELECT id INTO v_receipt_id
  FROM public.activity_receipts
  WHERE user_id = v_user AND action = v_receipt_action AND daily_recorded_at IS NULL
  ORDER BY created_at DESC LIMIT 1
  FOR UPDATE;
  IF v_receipt_id IS NULL THEN
    RAISE EXCEPTION 'Nenhuma atividade confirmada disponível para o Score Diário';
  END IF;
  UPDATE public.activity_receipts SET daily_recorded_at = now() WHERE id = v_receipt_id;

  INSERT INTO public.daily_actions (user_id, action_type, action_date, points, metadata)
  VALUES (v_user, p_action, v_today, v_points, p_metadata || jsonb_build_object('activity_receipt_id', v_receipt_id))
  ON CONFLICT (user_id, action_type, action_date) DO UPDATE SET points = EXCLUDED.points, metadata = EXCLUDED.metadata;

  SELECT COALESCE(MAX(points) FILTER (WHERE action_type='cardapio'),0), COALESCE(MAX(points) FILTER (WHERE action_type='progresso'),0),
         COALESCE(MAX(points) FILTER (WHERE action_type='analisador'),0), COALESCE(MAX(points) FILTER (WHERE action_type='exercicio'),0)
    INTO v_card, v_prog, v_anal, v_exer
  FROM public.daily_actions WHERE user_id = v_user AND action_date = v_today;

  SELECT COALESCE(streak,0) INTO v_prev FROM public.daily_scores WHERE user_id = v_user AND score_date = v_today - 1;
  v_prev := COALESCE(v_prev, 0);
  v_cons := CASE WHEN v_prev > 0 THEN 10 ELSE 0 END;
  v_total := LEAST(v_card + v_prog + v_anal + v_exer + v_cons, 100);

  INSERT INTO public.daily_scores (user_id, score_date, total_score, cardapio_points, progresso_points, analisador_points, exercicio_points, consistencia_points, streak, updated_at)
  VALUES (v_user, v_today, v_total, v_card, v_prog, v_anal, v_exer, v_cons, CASE WHEN v_total >= 60 THEN v_prev + 1 ELSE 0 END, now())
  ON CONFLICT (user_id, score_date) DO UPDATE SET total_score = EXCLUDED.total_score, cardapio_points = EXCLUDED.cardapio_points,
    progresso_points = EXCLUDED.progresso_points, analisador_points = EXCLUDED.analisador_points, exercicio_points = EXCLUDED.exercicio_points,
    consistencia_points = EXCLUDED.consistencia_points, streak = EXCLUDED.streak, updated_at = now();
END $function$;

DROP POLICY IF EXISTS "Users insert own achievements" ON public.user_achievements;
REVOKE INSERT ON public.user_achievements FROM authenticated;
