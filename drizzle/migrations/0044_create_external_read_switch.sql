CREATE TABLE public.external_read_switch (
  user_id uuid PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.external_read_switch FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.external_read_switch TO service_role;
ALTER TABLE public.external_read_switch ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.external_read_switch IS 'Private owner-only Phase A read test switch; default off, server verifies ownership on every read, Lovable Cloud stays the source of truth.';