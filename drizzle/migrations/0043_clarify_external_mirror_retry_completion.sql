CREATE OR REPLACE FUNCTION public.finish_external_mirror_retry(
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
  SET status = CASE WHEN NULLIF(p_error, '') IS NULL THEN 'done' ELSE 'pending' END,
      attempts = CASE WHEN NULLIF(p_error, '') IS NULL THEN attempts ELSE attempts + 1 END,
      last_error = CASE WHEN NULLIF(p_error, '') IS NULL THEN NULL ELSE left(p_error, 300) END,
      next_retry_at = CASE
        WHEN NULLIF(p_error, '') IS NULL THEN next_retry_at
        ELSE now() + make_interval(secs => LEAST(GREATEST(COALESCE(p_delay_seconds, 3600), 60), 86400))
      END,
      lease_expires_at = NULL,
      updated_at = now()
  WHERE id = p_id AND user_id = p_user;
END;
$$;

REVOKE ALL ON FUNCTION public.finish_external_mirror_retry(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_external_mirror_retry(uuid, uuid, text, integer) TO service_role;

COMMENT ON FUNCTION public.finish_external_mirror_retry(uuid, uuid, text, integer) IS
  'Private atomic retry completion; an empty error marks success, otherwise the event remains pending with backoff and its lease is released.';