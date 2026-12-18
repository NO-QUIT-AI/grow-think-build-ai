-- Self-health monitor: the app reports its own errors/tool failures so the
-- owner (and Muse) can review and fix them. The app never changes its
-- own code. No personal data: no user id, no IP, sanitized message only.
-- Guests can report ONLY through the rate-limited server endpoint
-- (/api/public/health-report, service_role RPC below); the table itself is
-- owner-readable via is_owner and writable by service_role only.

CREATE TABLE IF NOT EXISTS public.app_health_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint text NOT NULL UNIQUE CHECK (char_length(fingerprint) BETWEEN 8 AND 64),
  kind text NOT NULL CHECK (kind IN ('error', 'tool_failure', 'unhandled_rejection')),
  tool text NOT NULL DEFAULT 'app' CHECK (char_length(tool) <= 60),
  message text NOT NULL CHECK (char_length(message) <= 300),
  route text NOT NULL DEFAULT '/' CHECK (char_length(route) <= 120),
  app_version text NOT NULL DEFAULT '' CHECK (char_length(app_version) <= 30),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'ignored')),
  report_count integer NOT NULL DEFAULT 1 CHECK (report_count >= 1),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS app_health_reports_status_idx
  ON public.app_health_reports (status, last_seen_at DESC);

GRANT SELECT, UPDATE ON public.app_health_reports TO authenticated;
GRANT ALL ON public.app_health_reports TO service_role;
ALTER TABLE public.app_health_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner reads health reports" ON public.app_health_reports;
CREATE POLICY "owner reads health reports" ON public.app_health_reports
  FOR SELECT TO authenticated USING (public.is_owner(auth.uid()));
DROP POLICY IF EXISTS "owner updates health reports" ON public.app_health_reports;
CREATE POLICY "owner updates health reports" ON public.app_health_reports
  FOR UPDATE TO authenticated
  USING (public.is_owner(auth.uid()))
  WITH CHECK (public.is_owner(auth.uid()));

-- Atomic upsert: repeats bump the count and reopen a resolved report.
-- service_role only, so guests cannot bypass the endpoint rate limit.
CREATE OR REPLACE FUNCTION public.report_app_health(
  _fingerprint text, _kind text, _tool text, _message text, _route text, _app_version text
) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.app_health_reports (fingerprint, kind, tool, message, route, app_version)
  VALUES (_fingerprint, _kind, _tool, _message, _route, _app_version)
  ON CONFLICT (fingerprint) DO UPDATE SET
    report_count = public.app_health_reports.report_count + 1,
    last_seen_at = now(),
    app_version = EXCLUDED.app_version,
    status = CASE WHEN public.app_health_reports.status = 'resolved'
                  THEN 'open' ELSE public.app_health_reports.status END;
$$;
REVOKE ALL ON FUNCTION public.report_app_health(text, text, text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_app_health(text, text, text, text, text, text)
  TO service_role;
