CREATE TABLE public.recipe_question_usage (
  user_id uuid NOT NULL,
  recipe_key text NOT NULL,
  count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, recipe_key)
);
GRANT SELECT ON public.recipe_question_usage TO authenticated;
GRANT ALL ON public.recipe_question_usage TO service_role;
ALTER TABLE public.recipe_question_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own recipe question usage" ON public.recipe_question_usage
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);