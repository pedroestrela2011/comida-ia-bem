DROP POLICY "Users manage own adapted diets" ON public.adapted_diets;
CREATE POLICY "Qualified users read own adapted diets" ON public.adapted_diets FOR SELECT TO authenticated USING (auth.uid() = user_id AND public.has_plan_access(auth.uid(), 'equilibrio'));
CREATE POLICY "Users insert own adapted diets" ON public.adapted_diets FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own adapted diets" ON public.adapted_diets FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own adapted diets" ON public.adapted_diets FOR DELETE TO authenticated USING (auth.uid() = user_id);
REVOKE UPDATE ON public.shared_recipes FROM authenticated, anon;
GRANT UPDATE (read) ON public.shared_recipes TO authenticated;
CREATE OR REPLACE FUNCTION public.stamp_pdf_download_time() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
 NEW.created_at := clock_timestamp();
 RETURN NEW;
END $$;
CREATE TRIGGER stamp_pdf_download_time BEFORE INSERT ON public.pdf_downloads FOR EACH ROW EXECUTE FUNCTION public.stamp_pdf_download_time();
CREATE OR REPLACE FUNCTION public.revoke_health_data_consent() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_user uuid := auth.uid(); v_changed integer;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
 PERFORM 1 FROM public.profiles WHERE user_id = v_user FOR UPDATE;
 UPDATE public.health_data_consents SET revoked_at = now() WHERE user_id = v_user AND revoked_at IS NULL;
 GET DIAGNOSTICS v_changed = ROW_COUNT;
 UPDATE public.profiles SET peso_kg = NULL, altura_cm = NULL, imc = NULL, objetivo = NULL, nivel_atividade = NULL, refeicoes_dia = NULL, restricoes_alimentares = ARRAY[]::text[], alergias = NULL, condicoes_saude = ARRAY[]::text[], condicoes_outras = NULL, onboarding_completo = false WHERE user_id = v_user;
 DELETE FROM public.progress_records WHERE user_id = v_user;
 IF v_changed > 0 THEN
  INSERT INTO public.compliance_audit_logs (user_id, event_type) VALUES (v_user, 'health_consent_revoked');
 END IF;
END $$;