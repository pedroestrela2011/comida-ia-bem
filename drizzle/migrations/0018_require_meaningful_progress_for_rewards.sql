ALTER TABLE public.progress_records
  ADD CONSTRAINT progress_records_valid_weight
  CHECK (peso IS NOT NULL AND peso > 0 AND peso < 1000);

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
  FROM public.progress_records
  WHERE user_id = p_user_id
    AND peso IS NOT NULL
    AND peso > 0
    AND peso < 1000
  ON CONFLICT (user_id, action, source_key) DO NOTHING;
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_activity_receipts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_activity_receipts(uuid) TO authenticated, service_role;