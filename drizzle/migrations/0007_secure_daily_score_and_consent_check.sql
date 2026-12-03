CREATE OR REPLACE FUNCTION public.has_valid_health_consent(_user_id uuid)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_birth date; v_age integer;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> _user_id AND NOT public.has_role(auth.uid(), 'admin') THEN
    RETURN false;
  END IF;
  SELECT data_nascimento INTO v_birth FROM public.profiles WHERE user_id = _user_id;
  IF v_birth IS NULL OR v_birth > CURRENT_DATE THEN RETURN false; END IF;
  v_age := EXTRACT(YEAR FROM age(CURRENT_DATE, v_birth))::integer;
  RETURN EXISTS (SELECT 1 FROM public.health_data_consents c WHERE c.user_id = _user_id AND c.revoked_at IS NULL AND (
    (v_age >= 18 AND c.authorization_type = 'self')
    OR (v_age >= 12 AND v_age < 18 AND c.authorization_type = 'guardian' AND (
      c.declaration_context = 'in_app_guardian_declaration'
      OR (c.guardian_user_id IS NOT NULL AND c.guardian_user_id <> c.user_id AND COALESCE(trim(c.guardian_relationship), '') <> '')))));
END $function$;

DROP POLICY IF EXISTS "Users can insert own actions" ON public.daily_actions;
DROP POLICY IF EXISTS "Users can update own actions" ON public.daily_actions;
DROP POLICY IF EXISTS "Users can insert own scores" ON public.daily_scores;
DROP POLICY IF EXISTS "Users can update own scores" ON public.daily_scores;
REVOKE INSERT, UPDATE, DELETE ON public.daily_actions FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.daily_scores FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.register_daily_action(p_action text, p_metadata jsonb DEFAULT '{}'::jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_today date := CURRENT_DATE;
  v_points integer;
  v_card integer; v_prog integer; v_anal integer; v_exer integer;
  v_prev integer; v_cons integer; v_total integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
  IF NOT public.has_plan_access(v_user, 'performance') THEN RAISE EXCEPTION 'Recurso exclusivo do plano Performance'; END IF;
  v_points := CASE p_action WHEN 'cardapio' THEN 40 WHEN 'progresso' THEN 20 WHEN 'analisador' THEN 15 WHEN 'exercicio' THEN 15 ELSE 0 END;
  IF v_points = 0 THEN RAISE EXCEPTION 'Ação inválida'; END IF;
  IF p_metadata IS NULL OR jsonb_typeof(p_metadata) <> 'object' OR length(p_metadata::text) > 2000 THEN p_metadata := '{}'::jsonb; END IF;

  INSERT INTO public.daily_actions (user_id, action_type, action_date, points, metadata)
  VALUES (v_user, p_action, v_today, v_points, p_metadata)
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

REVOKE EXECUTE ON FUNCTION public.register_daily_action(text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.register_daily_action(text, jsonb) TO authenticated, service_role;