CREATE TABLE public.website_library (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_memory_id uuid UNIQUE,
  created_by uuid NOT NULL,
  site_type text NOT NULL DEFAULT 'other',
  sections text[] NOT NULL DEFAULT '{}',
  skeleton text NOT NULL,
  slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  reusable boolean NOT NULL DEFAULT false,
  skip_reason text,
  from_library_id uuid,
  times_used integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.website_library FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.website_library TO service_role;
ALTER TABLE public.website_library ENABLE ROW LEVEL SECURITY;
CREATE INDEX website_library_type_idx ON public.website_library (site_type, created_at DESC) WHERE reusable;
CREATE INDEX website_library_created_idx ON public.website_library (created_at DESC);
COMMENT ON TABLE public.website_library IS 'Owner-only library of website structures with personal details removed. Server access only.';

CREATE OR REPLACE FUNCTION public.set_build_custom_domain(_build_id uuid, _domain text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE d text := nullif(lower(trim(coalesce(_domain, ''))), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.memories WHERE id = _build_id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'not found';
  END IF;
  IF d IS NOT NULL THEN
    IF length(d) > 253 OR d !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' THEN
      RAISE EXCEPTION 'invalid domain';
    END IF;
    IF d ~ '(^|\.)(noquitai\.com|lovable\.app|lovable\.dev)$' THEN
      RAISE EXCEPTION 'domain not allowed';
    END IF;
  END IF;
  PERFORM set_config('app.subdomain_rpc','on',true);
  UPDATE public.memories SET custom_domain = d WHERE id = _build_id AND user_id = auth.uid();
  PERFORM set_config('app.subdomain_rpc','',true);
  RETURN d;
END $function$;
REVOKE EXECUTE ON FUNCTION public.set_build_custom_domain(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_build_custom_domain(uuid, text) TO authenticated, service_role;