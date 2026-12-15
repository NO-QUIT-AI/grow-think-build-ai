ALTER TABLE public.external_mirror_outbox
  ADD COLUMN next_retry_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN lease_expires_at timestamptz;

CREATE INDEX external_mirror_outbox_due_idx
  ON public.external_mirror_outbox (next_retry_at, event_sequence)
  WHERE status = 'pending';

CREATE FUNCTION public.claim_external_mirror_retries(p_limit integer, p_lease_seconds integer)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  table_name text,
  record_id uuid,
  operation text,
  event_sequence bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  UPDATE public.external_mirror_outbox AS older
  SET status = 'done', lease_expires_at = NULL, updated_at = now()
  WHERE older.status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.external_mirror_outbox AS newer
      WHERE newer.user_id = older.user_id
        AND newer.table_name = older.table_name
        AND newer.record_id = older.record_id
        AND newer.event_sequence > older.event_sequence
        AND newer.status = 'done'
    );

  RETURN QUERY
  WITH due AS (
    SELECT candidate.id
    FROM public.external_mirror_outbox AS candidate
    WHERE candidate.status = 'pending'
      AND candidate.next_retry_at <= now()
      AND (candidate.lease_expires_at IS NULL OR candidate.lease_expires_at <= now())
      AND NOT EXISTS (
        SELECT 1 FROM public.external_mirror_outbox AS newer
        WHERE newer.user_id = candidate.user_id
          AND newer.table_name = candidate.table_name
          AND newer.record_id = candidate.record_id
          AND newer.event_sequence > candidate.event_sequence
          AND newer.status = 'pending'
      )
    ORDER BY candidate.next_retry_at, candidate.event_sequence
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 25), 1), 100)
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.external_mirror_outbox AS item
    SET lease_expires_at = now() + make_interval(secs => LEAST(GREATEST(COALESCE(p_lease_seconds, 900), 60), 900)),
        updated_at = now()
    FROM due
    WHERE item.id = due.id
    RETURNING item.id, item.user_id, item.table_name, item.record_id, item.operation, item.event_sequence
  )
  SELECT claimed.id, claimed.user_id, claimed.table_name, claimed.record_id, claimed.operation, claimed.event_sequence
  FROM claimed
  ORDER BY claimed.event_sequence;
END;
$$;

CREATE FUNCTION public.finish_external_mirror_retry(
  p_id uuid,
  p_user uuid,
  p_error text,
  p_delay_seconds integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  UPDATE public.external_mirror_outbox
  SET status = CASE WHEN p_error IS NULL THEN 'done' ELSE 'pending' END,
      attempts = CASE WHEN p_error IS NULL THEN attempts ELSE attempts + 1 END,
      last_error = CASE WHEN p_error IS NULL THEN NULL ELSE left(p_error, 300) END,
      next_retry_at = CASE
        WHEN p_error IS NULL THEN next_retry_at
        ELSE now() + make_interval(secs => LEAST(GREATEST(COALESCE(p_delay_seconds, 3600), 60), 86400))
      END,
      lease_expires_at = NULL,
      updated_at = now()
  WHERE id = p_id AND user_id = p_user;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_external_mirror_retries(integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_external_mirror_retry(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_external_mirror_retries(integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_external_mirror_retry(uuid, uuid, text, integer) TO service_role;

COMMENT ON FUNCTION public.claim_external_mirror_retries(integer, integer) IS
  'Private bounded batch claim for due Phase A retries; leases prevent overlapping maintenance from claiming the same event.';
COMMENT ON FUNCTION public.finish_external_mirror_retry(uuid, uuid, text, integer) IS
  'Private atomic retry completion; failures remain pending with backoff and successful retries release their lease.';