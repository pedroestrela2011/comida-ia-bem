REVOKE ALL ON TABLE public.age_verifications FROM authenticated;
GRANT SELECT ON public.age_verifications TO authenticated;

ALTER POLICY "Users can view own age verification and admins can review"
ON public.age_verifications
USING (
  user_id = (select auth.uid())
  OR (select public.has_role((select auth.uid()), 'admin'))
);