-- Form/Order Inbox + simple analytics for published generated sites.
-- Public visitors never write directly: /api/public/site-events verifies the
-- subdomain belongs to a published build, then service_role inserts.
CREATE TABLE public.site_form_submissions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
 memory_id UUID REFERENCES public.memories ON DELETE SET NULL,
 subdomain TEXT NOT NULL, fields JSONB NOT NULL DEFAULT '{}'::jsonb,
 is_read BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE public.site_analytics_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
 memory_id UUID REFERENCES public.memories ON DELETE SET NULL,
 subdomain TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('pageview','whatsapp_click','order_click','form')),
 path TEXT NOT NULL DEFAULT '/', created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX site_form_owner_created_idx ON public.site_form_submissions(owner_id,created_at DESC);
CREATE INDEX site_analytics_owner_created_idx ON public.site_analytics_events(owner_id,created_at DESC);
ALTER TABLE public.site_form_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_analytics_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT,UPDATE,DELETE ON public.site_form_submissions TO authenticated;
GRANT SELECT,DELETE ON public.site_analytics_events TO authenticated;
GRANT ALL ON public.site_form_submissions,public.site_analytics_events TO service_role;
CREATE POLICY "Owners read own form submissions" ON public.site_form_submissions FOR ALL TO authenticated USING(auth.uid()=owner_id) WITH CHECK(auth.uid()=owner_id);
CREATE POLICY "Owners read own analytics" ON public.site_analytics_events FOR SELECT TO authenticated USING(auth.uid()=owner_id);
CREATE POLICY "Owners delete own analytics" ON public.site_analytics_events FOR DELETE TO authenticated USING(auth.uid()=owner_id);
