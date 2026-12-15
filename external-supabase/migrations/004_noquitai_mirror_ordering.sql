CREATE TABLE noquitai.mirror_versions (
  table_name text NOT NULL CHECK (table_name IN ('conversations','messages','memories')),
  record_id uuid NOT NULL,
  event_sequence bigint NOT NULL,
  PRIMARY KEY(table_name,record_id)
);
REVOKE ALL ON noquitai.mirror_versions FROM PUBLIC,anon,authenticated;
GRANT ALL ON noquitai.mirror_versions TO service_role;
ALTER TABLE noquitai.mirror_versions ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.noquitai_mirror_upsert(p_table text, p_row jsonb, p_sequence bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, noquitai
AS $$
BEGIN
  IF p_table NOT IN ('conversations', 'messages', 'memories') THEN
    RAISE EXCEPTION 'Unsupported mirror table';
  END IF;
  IF p_row IS NULL OR p_row->>'id' IS NULL OR p_row->>'user_id' IS NULL THEN
    RAISE EXCEPTION 'Mirror row requires id and user_id';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_table || ':' || (p_row->>'id'),0));
  IF EXISTS (SELECT 1 FROM noquitai.mirror_versions WHERE table_name=p_table AND record_id=(p_row->>'id')::uuid AND event_sequence>p_sequence) THEN RETURN; END IF;
  INSERT INTO noquitai.mirror_versions VALUES(p_table,(p_row->>'id')::uuid,p_sequence)
    ON CONFLICT(table_name,record_id) DO UPDATE SET event_sequence=EXCLUDED.event_sequence;
  CASE p_table
    WHEN 'conversations' THEN
      INSERT INTO noquitai.conversations
      SELECT * FROM jsonb_populate_record(NULL::noquitai.conversations, p_row)
      ON CONFLICT (id) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        title = EXCLUDED.title,
        created_at = EXCLUDED.created_at,
        updated_at = EXCLUDED.updated_at;
    WHEN 'messages' THEN
      INSERT INTO noquitai.messages
      SELECT * FROM jsonb_populate_record(NULL::noquitai.messages, p_row)
      ON CONFLICT (id) DO UPDATE SET
        conversation_id = EXCLUDED.conversation_id,
        user_id = EXCLUDED.user_id,
        role = EXCLUDED.role,
        content = EXCLUDED.content,
        reasoning = EXCLUDED.reasoning,
        created_at = EXCLUDED.created_at;
    WHEN 'memories' THEN
      INSERT INTO noquitai.memories
      SELECT * FROM jsonb_populate_record(NULL::noquitai.memories, p_row)
      ON CONFLICT (id) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        prompt = EXCLUDED.prompt,
        project_type = EXCLUDED.project_type,
        code = EXCLUDED.code,
        summary = EXCLUDED.summary,
        blueprint = EXCLUDED.blueprint,
        liked = EXCLUDED.liked,
        version = EXCLUDED.version,
        parent_id = EXCLUDED.parent_id,
        created_at = EXCLUDED.created_at,
        subdomain = EXCLUDED.subdomain,
        custom_domain = EXCLUDED.custom_domain,
        domain_status = EXCLUDED.domain_status,
        subdomain_edits = EXCLUDED.subdomain_edits;
  END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION public.noquitai_mirror_delete(p_table text, p_id uuid, p_user uuid, p_sequence bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, noquitai
AS $$
BEGIN
  IF p_id IS NULL OR p_user IS NULL THEN
    RAISE EXCEPTION 'Mirror delete requires id and user_id';
  END IF;
  IF p_table NOT IN ('conversations','messages','memories') THEN RAISE EXCEPTION 'Unsupported mirror table'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_table || ':' || p_id::text,0));
  IF EXISTS (SELECT 1 FROM noquitai.mirror_versions WHERE table_name=p_table AND record_id=p_id AND event_sequence>p_sequence) THEN RETURN; END IF;
  INSERT INTO noquitai.mirror_versions VALUES(p_table,p_id,p_sequence)
    ON CONFLICT(table_name,record_id) DO UPDATE SET event_sequence=EXCLUDED.event_sequence;
  CASE p_table
    WHEN 'conversations' THEN
      DELETE FROM noquitai.conversations WHERE id = p_id AND user_id = p_user;
    WHEN 'messages' THEN
      DELETE FROM noquitai.messages WHERE id = p_id AND user_id = p_user;
    WHEN 'memories' THEN
      DELETE FROM noquitai.memories WHERE id = p_id AND user_id = p_user;
    ELSE
      RAISE EXCEPTION 'Unsupported mirror table';
  END CASE;
END;
$$;

REVOKE ALL ON FUNCTION public.noquitai_mirror_upsert(text, jsonb, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.noquitai_mirror_delete(text, uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.noquitai_mirror_upsert(text, jsonb, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.noquitai_mirror_delete(text, uuid, uuid, bigint) TO service_role;

COMMENT ON FUNCTION public.noquitai_mirror_upsert(text, jsonb, bigint) IS
  'Phase A service-role-only upsert bridge; noquitai tables remain unexposed through the Data API.';
COMMENT ON FUNCTION public.noquitai_mirror_delete(text, uuid, uuid, bigint) IS
  'Phase A service-role-only delete bridge scoped to both record ID and Lovable owner ID.';

REVOKE EXECUTE ON FUNCTION public.noquitai_mirror_upsert(text,jsonb) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.noquitai_mirror_delete(text,uuid,uuid) FROM service_role;
