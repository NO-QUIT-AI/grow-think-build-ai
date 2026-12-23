-- True custom domains (Cloudflare for SaaS). PREPARED ONLY: apply with owner
-- approval, together with enabling Cloudflare for SaaS + Worker deploy.
-- A domain serves a build only when status='active', which server code sets
-- solely from Cloudflare hostname-ownership + SSL both being active.
CREATE TABLE public.build_custom_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  build_id UUID NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hostname TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','failed','disabled')),
  cf_hostname_id TEXT,
  hostname_status TEXT,
  ssl_status TEXT,
  dns_records JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- One domain -> one project, ever, while a row exists (anti-hijack lock).
  CONSTRAINT build_custom_domains_hostname_unique UNIQUE (hostname),
  -- One custom domain per build in v1.
  CONSTRAINT build_custom_domains_build_unique UNIQUE (build_id)
);
CREATE INDEX build_custom_domains_owner_idx ON public.build_custom_domains(owner_id);
CREATE INDEX build_custom_domains_status_idx ON public.build_custom_domains(status);

ALTER TABLE public.build_custom_domains ENABLE ROW LEVEL SECURITY;
-- Owners may read their own row; all writes are service_role (server code),
-- so a client can never mark its own unverified domain active.
GRANT SELECT ON public.build_custom_domains TO authenticated;
GRANT ALL ON public.build_custom_domains TO service_role;
CREATE POLICY "Owners read own custom domain" ON public.build_custom_domains
  FOR SELECT TO authenticated USING (auth.uid() = owner_id);

-- Worker lookup: slug only for an ACTIVE verified domain on a published build.
-- Returns null for pending/failed/disabled/unknown hosts, so nothing serves.
CREATE OR REPLACE FUNCTION public.get_custom_domain_slug(_hostname TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.subdomain
  FROM public.build_custom_domains d
  JOIN public.memories m ON m.id = d.build_id
  WHERE d.hostname = lower(_hostname)
    AND d.status = 'active'
    AND m.subdomain IS NOT NULL
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_custom_domain_slug(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_custom_domain_slug(TEXT) TO anon, authenticated;
