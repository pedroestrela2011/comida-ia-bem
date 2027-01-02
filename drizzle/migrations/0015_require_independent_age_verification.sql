CREATE TABLE public.age_verifications (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  declared_birth_date date,
  verified_birth_date date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  CONSTRAINT age_verifications_approved_review CHECK (
    status <> 'approved' OR (
      verified_birth_date IS NOT NULL
      AND reviewed_by IS NOT NULL
      AND reviewed_by <> user_id
      AND reviewed_at IS NOT NULL
    )
  )
);

GRANT SELECT ON public.age_verifications TO authenticated;
GRANT ALL ON public.age_verifications TO service_role;
ALTER TABLE public.age_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own age verification and admins can review"
ON public.age_verifications FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE INDEX age_verifications_status_requested_idx
ON public.age_verifications (status, requested_at);

INSERT INTO public.age_verifications (user_id, declared_birth_date, status, requested_at)
SELECT user_id, data_nascimento, 'pending', created_at
FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _pais text := NEW.raw_user_meta_data->>'pais';
  _unidade_peso text := CASE WHEN _pais = 'Estados Unidos' THEN 'lb' ELSE 'kg' END;
  _unidade_altura text := CASE WHEN _pais = 'Estados Unidos' THEN 'ft' ELSE 'cm' END;
  _idioma text := CASE WHEN _pais = 'Brasil' THEN 'pt' ELSE 'en' END;
  _birth_date date;
  _age integer;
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
    NULL,
    _pais,
    'essencial',
    NULL,
    NULL, NULL, NULL, NULL, NULL, NULL,
    ARRAY[]::text[], NULL, ARRAY[]::text[], NULL,
    _unidade_peso,
    _unidade_altura,
    _idioma,
    false
  );

  INSERT INTO public.age_verifications (user_id, declared_birth_date, status)
  VALUES (NEW.id, _birth_date, 'pending');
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
  SELECT av.verified_birth_date INTO v_birth
  FROM public.age_verifications av
  WHERE av.user_id = _user_id
    AND av.status = 'approved'
    AND av.reviewed_by IS NOT NULL
    AND av.reviewed_by <> _user_id
    AND av.reviewed_at IS NOT NULL;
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
  SELECT av.verified_birth_date INTO v_birth_date
  FROM public.age_verifications av
  WHERE av.user_id = v_user_id
    AND av.status = 'approved'
    AND av.reviewed_by IS NOT NULL
    AND av.reviewed_by <> v_user_id
    AND av.reviewed_at IS NOT NULL;
  IF v_birth_date IS NULL THEN
    RAISE EXCEPTION 'A idade precisa ser confirmada por um administrador antes de usar dados de saúde';
  END IF;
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
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = _user_id
      AND p.subscription_active
      AND CASE p.plano
        WHEN 'essencial' THEN 1
        WHEN 'equilibrio' THEN 2
        WHEN 'performance' THEN 3
        ELSE 0
      END >= required_rank
      AND EXISTS (
        SELECT 1 FROM public.age_verifications av
        WHERE av.user_id = p.user_id
          AND av.status = 'approved'
          AND av.verified_birth_date IS NOT NULL
          AND av.reviewed_by IS NOT NULL
          AND av.reviewed_by <> p.user_id
          AND av.reviewed_at IS NOT NULL
      )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.review_age_verification(
  p_target_user_id uuid,
  p_decision text,
  p_verified_birth_date date,
  p_admin_id uuid,
  p_independent_review_confirmed boolean
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_age integer;
  v_status text;
BEGIN
  IF p_admin_id IS NULL OR p_target_user_id IS NULL THEN
    RAISE EXCEPTION 'Conta ou administrador inválido';
  END IF;
  IF p_admin_id = p_target_user_id THEN
    RAISE EXCEPTION 'Um administrador não pode verificar a própria idade';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = p_admin_id AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Acesso de administrador necessário';
  END IF;
  IF p_independent_review_confirmed IS NOT TRUE THEN
    RAISE EXCEPTION 'Confirme que a idade foi conferida de forma independente';
  END IF;
  IF p_decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'Decisão inválida';
  END IF;

  SELECT status INTO v_status FROM public.age_verifications
  WHERE user_id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação de verificação não encontrada'; END IF;

  IF p_decision = 'approve' THEN
    IF p_verified_birth_date IS NULL OR p_verified_birth_date > CURRENT_DATE THEN
      RAISE EXCEPTION 'Informe uma data de nascimento confirmada válida';
    END IF;
    v_age := EXTRACT(YEAR FROM age(CURRENT_DATE, p_verified_birth_date))::integer;
    IF v_age < 12 THEN
      RAISE EXCEPTION 'A conta não cumpre a idade mínima de 12 anos';
    END IF;
    UPDATE public.age_verifications
    SET status = 'approved', verified_birth_date = p_verified_birth_date,
        reviewed_by = p_admin_id, reviewed_at = now()
    WHERE user_id = p_target_user_id;
    UPDATE public.profiles
    SET data_nascimento = p_verified_birth_date,
        trial_ends_at = CASE
          WHEN v_age >= 18 AND NOT subscription_active AND trial_ends_at IS NULL
          THEN now() + interval '7 days'
          ELSE trial_ends_at
        END
    WHERE user_id = p_target_user_id;
    INSERT INTO public.compliance_audit_logs (user_id, event_type, details)
    VALUES (p_target_user_id, 'age_verification_approved', jsonb_build_object('reviewed_by', p_admin_id));
  ELSE
    UPDATE public.age_verifications
    SET status = 'rejected', verified_birth_date = NULL,
        reviewed_by = p_admin_id, reviewed_at = now()
    WHERE user_id = p_target_user_id;
    UPDATE public.profiles
    SET data_nascimento = NULL, trial_ends_at = NULL
    WHERE user_id = p_target_user_id;
    UPDATE public.health_data_consents
    SET revoked_at = now()
    WHERE user_id = p_target_user_id AND revoked_at IS NULL;
    INSERT INTO public.compliance_audit_logs (user_id, event_type, details)
    VALUES (p_target_user_id, 'age_verification_rejected', jsonb_build_object('reviewed_by', p_admin_id));
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.review_age_verification(uuid, text, date, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_age_verification(uuid, text, date, uuid, boolean) TO service_role;