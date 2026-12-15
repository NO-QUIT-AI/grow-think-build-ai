ALTER TABLE public.website_library
  ADD COLUMN origin text NOT NULL DEFAULT 'ai',
  ADD COLUMN design jsonb;
ALTER TABLE public.website_library
  ADD CONSTRAINT website_library_origin_check CHECK (origin IN ('ai', 'maker', 'user_design'));
COMMENT ON COLUMN public.website_library.origin IS 'How the structure was made: ai (chat builder), maker (Website Maker, our design) or user_design (read from a design picture the user uploaded).';
COMMENT ON COLUMN public.website_library.design IS 'Layout and colour choices only (fixed options and colour codes); never names, text, photos or contact details.';
CREATE INDEX website_library_design_idx ON public.website_library (site_type, times_used) WHERE reusable AND design IS NOT NULL;