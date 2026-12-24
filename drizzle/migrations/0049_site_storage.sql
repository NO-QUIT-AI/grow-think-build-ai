-- Permanent per-visitor storage for published generated sites (/s/<slug>).
-- Sandboxed pages have no real localStorage and hash-only persistence lost
-- daily data when the plain link was reopened (Rider Hisab, 2026-12-24).
-- The server identifies a visitor by an HttpOnly cookie token (only its
-- SHA-256 hash is stored) and saves that visitor's state here. The save
-- stays until the visitor deletes it from the page; nothing expires.
-- Public visitors never touch this table directly: only service_role via
-- /api/public/site-storage and the /s/ serve path.
CREATE TABLE public.site_storage(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 memory_id UUID NOT NULL REFERENCES public.memories ON DELETE CASCADE,
 subdomain TEXT NOT NULL,
 visitor_hash TEXT NOT NULL,
 state JSONB NOT NULL DEFAULT '{"kv":{},"hash":""}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(memory_id, visitor_hash));
CREATE INDEX site_storage_subdomain_idx ON public.site_storage(subdomain);
ALTER TABLE public.site_storage ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.site_storage TO service_role;
-- No anon/authenticated policies: RLS denies direct access by default.
