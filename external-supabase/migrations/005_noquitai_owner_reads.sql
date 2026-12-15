-- Phase A owner-only read bridge. Service-role only; every read is scoped to one Lovable user ID.
CREATE OR REPLACE FUNCTION public.noquitai_owner_read(p_kind text, p_user uuid, p_conversation uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, noquitai
AS $$
BEGIN
  IF p_user IS NULL THEN RAISE EXCEPTION 'Owner read requires a user'; END IF;
  CASE p_kind
    WHEN 'threads' THEN
      RETURN COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM (
        SELECT id, title, updated_at FROM noquitai.conversations
        WHERE user_id = p_user ORDER BY updated_at DESC LIMIT 50) t), '[]'::jsonb);
    WHEN 'messages' THEN
      IF p_conversation IS NULL THEN RAISE EXCEPTION 'Message read requires a conversation'; END IF;
      RETURN COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM (
        SELECT id, role, content FROM noquitai.messages
        WHERE conversation_id = p_conversation AND user_id = p_user ORDER BY created_at ASC) t), '[]'::jsonb);
    WHEN 'memories' THEN
      RETURN COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM (
        SELECT id, prompt, project_type, code, summary, blueprint, liked, version, created_at, subdomain, subdomain_edits
        FROM noquitai.memories WHERE user_id = p_user ORDER BY created_at DESC) t), '[]'::jsonb);
    ELSE
      RAISE EXCEPTION 'Unsupported read kind';
  END CASE;
END;
$$;

REVOKE ALL ON FUNCTION public.noquitai_owner_read(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.noquitai_owner_read(text, uuid, uuid) TO service_role;
COMMENT ON FUNCTION public.noquitai_owner_read(text, uuid, uuid) IS
  'Phase A service-role-only read bridge for the owner test switch; noquitai tables stay unexposed through the Data API.';
