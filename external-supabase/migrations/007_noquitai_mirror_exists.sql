-- Lets the retry job confirm that a record is already gone when a delete's answer was lost to a timeout.
CREATE OR REPLACE FUNCTION public.noquitai_mirror_exists(p_table text, p_id uuid, p_user uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, noquitai
AS $$
BEGIN
  IF p_id IS NULL OR p_user IS NULL THEN RAISE EXCEPTION 'Mirror check requires id and user_id'; END IF;
  CASE p_table
    WHEN 'conversations' THEN RETURN EXISTS (SELECT 1 FROM noquitai.conversations WHERE id = p_id AND user_id = p_user);
    WHEN 'messages' THEN RETURN EXISTS (SELECT 1 FROM noquitai.messages WHERE id = p_id AND user_id = p_user);
    WHEN 'memories' THEN RETURN EXISTS (SELECT 1 FROM noquitai.memories WHERE id = p_id AND user_id = p_user);
    ELSE RAISE EXCEPTION 'Unsupported mirror table';
  END CASE;
END;
$$;
REVOKE ALL ON FUNCTION public.noquitai_mirror_exists(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.noquitai_mirror_exists(text, uuid, uuid) TO service_role;
COMMENT ON FUNCTION public.noquitai_mirror_exists(text, uuid, uuid) IS 'Phase A service-role-only existence check scoped to record ID and Lovable owner ID.';
