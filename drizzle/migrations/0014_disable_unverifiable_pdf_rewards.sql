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
REVOKE ALL ON FUNCTION public.award_xp(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_xp(text, jsonb) TO authenticated, service_role;