CREATE TABLE public.external_mirror_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  table_name text NOT NULL CHECK (table_name IN ('conversations', 'messages', 'memories')),
  record_id uuid NOT NULL,
  operation text NOT NULL CHECK (operation IN ('upsert', 'delete')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX external_mirror_outbox_retry_idx
  ON public.external_mirror_outbox (status, created_at, id);
CREATE INDEX external_mirror_outbox_record_idx
  ON public.external_mirror_outbox (user_id, table_name, record_id, status);

GRANT ALL ON public.external_mirror_outbox TO service_role;

ALTER TABLE public.external_mirror_outbox ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.external_mirror_outbox IS
  'Server-only Phase A mirror retries; retries re-read the current Lovable Cloud source row.';