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
    _birth_date,
    _pais,
    'essencial',
    CASE WHEN _age >= 18 THEN now() + interval '7 days' ELSE NULL END,
    NULL, NULL, NULL, NULL, NULL, NULL,
    ARRAY[]::text[], NULL, ARRAY[]::text[], NULL,
    _unidade_peso,
    _unidade_altura,
    _idioma,
    false
  );
  RETURN NEW;
END;
$function$;
