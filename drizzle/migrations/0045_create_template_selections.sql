CREATE TABLE public.template_selections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL CHECK (kind IN ('website','cv')),
  template_id text NOT NULL CHECK (char_length(template_id) BETWEEN 1 AND 40),
  display_name text NOT NULL DEFAULT '' CHECK (char_length(display_name) <= 80),
  work_type text NOT NULL DEFAULT '' CHECK (char_length(work_type) <= 80),
  color text NOT NULL DEFAULT '#0f766e' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.template_selections TO authenticated;
GRANT ALL ON public.template_selections TO service_role;
ALTER TABLE public.template_selections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own template selections" ON public.template_selections FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Users add own template selections" ON public.template_selections FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users change own template selections" ON public.template_selections FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users remove own template selections" ON public.template_selections FOR DELETE TO authenticated USING (user_id = (select auth.uid()));