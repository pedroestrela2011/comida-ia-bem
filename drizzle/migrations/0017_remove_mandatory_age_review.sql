CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
 _pais text := NEW.raw_user_meta_data->>'pais';
 _unidade_peso text := CASE WHEN _pais = 'Estados Unidos' THEN 'lb' ELSE 'kg' END;
 _unidade_altura text := CASE WHEN _pais = 'Estados Unidos' THEN 'ft' ELSE 'cm' END;
 _idioma text := CASE WHEN _pais = 'Brasil' THEN 'pt' ELSE 'en' END;
 _birth_date date; _age integer;
BEGIN
 BEGIN _birth_date := NULLIF(NEW.raw_user_meta_data->>'data_nascimento', '')::date;
 EXCEPTION WHEN others THEN _birth_date := NULL; END;
 IF _birth_date IS NULL OR _birth_date > CURRENT_DATE THEN RAISE EXCEPTION 'Data de nascimento inválida'; END IF;
 _age := EXTRACT(YEAR FROM age(CURRENT_DATE, _birth_date))::integer;
 IF _age < 12 THEN RAISE EXCEPTION 'Idade mínima de 12 anos'; END IF;
 INSERT INTO public.profiles (user_id,nome,data_nascimento,pais,plano,trial_ends_at,peso_kg,altura_cm,imc,objetivo,nivel_atividade,refeicoes_dia,restricoes_alimentares,alergias,condicoes_saude,condicoes_outras,unidade_peso,unidade_altura,idioma,onboarding_completo)
 VALUES (NEW.id,COALESCE(NEW.raw_user_meta_data->>'nome',''),_birth_date,_pais,'essencial',CASE WHEN _age >= 18 THEN now() + interval '7 days' ELSE NULL END,NULL,NULL,NULL,NULL,NULL,NULL,ARRAY[]::text[],NULL,ARRAY[]::text[],NULL,_unidade_peso,_unidade_altura,_idioma,false);
 RETURN NEW;
END; $function$;
CREATE OR REPLACE FUNCTION public.has_plan_access(_user_id uuid,_required_plan text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE required_rank integer;
BEGIN
 required_rank := CASE _required_plan WHEN 'essencial' THEN 1 WHEN 'equilibrio' THEN 2 WHEN 'performance' THEN 3 ELSE 0 END;
 IF auth.uid() IS NULL OR _user_id IS NULL OR required_rank = 0 THEN RETURN false; END IF;
 IF auth.uid() <> _user_id AND NOT public.has_role(auth.uid(),'admin') THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin') OR EXISTS(SELECT 1 FROM public.profiles WHERE user_id = _user_id AND subscription_active AND CASE plano WHEN 'essencial' THEN 1 WHEN 'equilibrio' THEN 2 WHEN 'performance' THEN 3 ELSE 0 END >= required_rank);
END; $function$;
CREATE OR REPLACE FUNCTION public.has_valid_health_consent(_user_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_birth date; v_age integer;
BEGIN
 IF auth.uid() IS NULL THEN RETURN false; END IF;
 IF auth.uid() <> _user_id AND NOT public.has_role(auth.uid(),'admin') THEN RETURN false; END IF;
 SELECT data_nascimento INTO v_birth FROM public.profiles WHERE user_id = _user_id;
 IF v_birth IS NULL OR v_birth > CURRENT_DATE THEN RETURN false; END IF;
 v_age := EXTRACT(YEAR FROM age(CURRENT_DATE,v_birth))::integer;
 RETURN EXISTS(SELECT 1 FROM public.health_data_consents c WHERE c.user_id = _user_id AND c.revoked_at IS NULL AND ((v_age >= 18 AND c.authorization_type = 'self') OR (v_age >= 12 AND v_age < 18 AND c.authorization_type = 'guardian' AND c.guardian_user_id IS NOT NULL AND c.guardian_user_id <> c.user_id AND COALESCE(trim(c.guardian_relationship),'') <> '')));
END; $function$;
CREATE OR REPLACE FUNCTION public.save_health_profile_with_consent(p_profile_data jsonb,p_policy_version text,p_consent_text text,p_confirm_consent boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_user_id uuid := auth.uid(); v_birth_date date; v_age integer;
BEGIN
 IF v_user_id IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
 SELECT data_nascimento INTO v_birth_date FROM public.profiles WHERE user_id = v_user_id;
 IF v_birth_date IS NULL OR v_birth_date > CURRENT_DATE THEN RAISE EXCEPTION 'Data de nascimento inválida'; END IF;
 v_age := EXTRACT(YEAR FROM age(CURRENT_DATE,v_birth_date))::integer;
 IF v_age < 12 THEN RAISE EXCEPTION 'Idade mínima de 12 anos'; END IF;
 IF p_confirm_consent AND NOT public.has_valid_health_consent(v_user_id) THEN
  IF v_age < 18 THEN RAISE EXCEPTION 'A autorização de um responsável deve ser registrada em uma conta adulta verificada'; END IF;
  IF COALESCE(trim(p_policy_version),'') = '' OR COALESCE(trim(p_consent_text),'') = '' THEN RAISE EXCEPTION 'Versão e texto do consentimento são obrigatórios'; END IF;
  INSERT INTO public.health_data_consents(user_id,policy_version,purpose,consent_text,authorization_type,declaration_context) VALUES(v_user_id,p_policy_version,'Personalização de cardápios, receitas, alertas alimentares e recursos solicitados pelo usuário',p_consent_text,'self','in_app_self');
  INSERT INTO public.compliance_audit_logs(user_id,event_type,details) VALUES(v_user_id,'health_consent_granted',jsonb_build_object('policy_version',p_policy_version,'minor',false));
 END IF;
 IF NOT public.has_valid_health_consent(v_user_id) THEN RAISE EXCEPTION 'É necessária autorização válida para salvar e utilizar dados de saúde'; END IF;
 UPDATE public.profiles AS p SET peso_kg = v.peso_kg,altura_cm = v.altura_cm,imc = v.imc,objetivo = v.objetivo,nivel_atividade = v.nivel_atividade,refeicoes_dia = v.refeicoes_dia,restricoes_alimentares = v.restricoes_alimentares,alergias = v.alergias,condicoes_saude = v.condicoes_saude,condicoes_outras = v.condicoes_outras,onboarding_completo = COALESCE(v.onboarding_completo,p.onboarding_completo)
 FROM jsonb_to_record(p_profile_data) AS v(peso_kg numeric,altura_cm numeric,imc numeric,objetivo text,nivel_atividade text,refeicoes_dia integer,restricoes_alimentares text[],alergias text,condicoes_saude text[],condicoes_outras text,onboarding_completo boolean) WHERE p.user_id = v_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Perfil não encontrado'; END IF;
END; $function$;
CREATE OR REPLACE FUNCTION public.review_age_verification(p_target_user_id uuid,p_decision text,p_verified_birth_date date,p_admin_id uuid,p_independent_review_confirmed boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
BEGIN RAISE EXCEPTION 'A revisão manual de idade foi desativada'; END; $function$;
REVOKE ALL ON FUNCTION public.review_age_verification(uuid,text,date,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE public.age_verifications IS 'DEPRECATED: historical manual age review records; signup birth date controls age rules without manual approval.';
COMMENT ON FUNCTION public.review_age_verification(uuid,text,date,uuid,boolean) IS 'DEPRECATED: manual age review disabled by owner; no application callers.';