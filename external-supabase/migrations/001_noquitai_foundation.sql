BEGIN;

CREATE SCHEMA noquitai;

REVOKE ALL ON SCHEMA noquitai FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA noquitai TO authenticated, service_role;

CREATE OR REPLACE FUNCTION noquitai.current_lovable_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT nullif(current_setting('noquitai.lovable_user_id', true), '')::uuid
$$;

REVOKE ALL ON FUNCTION noquitai.current_lovable_user_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION noquitai.current_lovable_user_id() TO authenticated, service_role;

CREATE TABLE noquitai.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'New thread',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE noquitai.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES noquitai.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL,
  content text NOT NULL,
  reasoning text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE noquitai.memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  prompt text NOT NULL,
  project_type text NOT NULL DEFAULT 'website',
  code text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  blueprint jsonb NOT NULL DEFAULT '{}'::jsonb,
  liked boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  parent_id uuid REFERENCES noquitai.memories(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  subdomain text,
  custom_domain text,
  domain_status text NOT NULL DEFAULT 'none',
  subdomain_edits integer NOT NULL DEFAULT 0
);

CREATE TABLE noquitai.artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE noquitai.knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  topic text NOT NULL,
  content text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  source text NOT NULL DEFAULT 'self-learned',
  confidence numeric NOT NULL DEFAULT 0.7,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX conversations_user_updated_idx
  ON noquitai.conversations (user_id, updated_at DESC);
CREATE INDEX messages_conversation_created_idx
  ON noquitai.messages (conversation_id, created_at);
CREATE INDEX messages_user_created_idx
  ON noquitai.messages (user_id, created_at DESC);
CREATE INDEX memories_user_created_idx
  ON noquitai.memories (user_id, created_at DESC);
CREATE INDEX memories_parent_idx
  ON noquitai.memories (parent_id);
CREATE INDEX artifacts_user_created_idx
  ON noquitai.artifacts (user_id, created_at DESC);
CREATE INDEX knowledge_user_topic_created_idx
  ON noquitai.knowledge (user_id, topic, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON
  noquitai.conversations,
  noquitai.messages,
  noquitai.memories,
  noquitai.artifacts,
  noquitai.knowledge
TO authenticated;

GRANT ALL ON
  noquitai.conversations,
  noquitai.messages,
  noquitai.memories,
  noquitai.artifacts,
  noquitai.knowledge
TO service_role;

ALTER TABLE noquitai.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE noquitai.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE noquitai.memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE noquitai.artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE noquitai.knowledge ENABLE ROW LEVEL SECURITY;

CREATE POLICY conversations_owner_select ON noquitai.conversations
  FOR SELECT TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());
CREATE POLICY conversations_owner_insert ON noquitai.conversations
  FOR INSERT TO authenticated
  WITH CHECK (user_id = noquitai.current_lovable_user_id());
CREATE POLICY conversations_owner_update ON noquitai.conversations
  FOR UPDATE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id())
  WITH CHECK (user_id = noquitai.current_lovable_user_id());
CREATE POLICY conversations_owner_delete ON noquitai.conversations
  FOR DELETE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());

CREATE POLICY messages_owner_select ON noquitai.messages
  FOR SELECT TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());
CREATE POLICY messages_owner_insert ON noquitai.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = noquitai.current_lovable_user_id()
    AND EXISTS (
      SELECT 1 FROM noquitai.conversations c
      WHERE c.id = conversation_id
        AND c.user_id = noquitai.current_lovable_user_id()
    )
  );
CREATE POLICY messages_owner_update ON noquitai.messages
  FOR UPDATE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id())
  WITH CHECK (
    user_id = noquitai.current_lovable_user_id()
    AND EXISTS (
      SELECT 1 FROM noquitai.conversations c
      WHERE c.id = conversation_id
        AND c.user_id = noquitai.current_lovable_user_id()
    )
  );
CREATE POLICY messages_owner_delete ON noquitai.messages
  FOR DELETE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());

CREATE POLICY memories_owner_select ON noquitai.memories
  FOR SELECT TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());
CREATE POLICY memories_owner_insert ON noquitai.memories
  FOR INSERT TO authenticated
  WITH CHECK (user_id = noquitai.current_lovable_user_id());
CREATE POLICY memories_owner_update ON noquitai.memories
  FOR UPDATE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id())
  WITH CHECK (user_id = noquitai.current_lovable_user_id());
CREATE POLICY memories_owner_delete ON noquitai.memories
  FOR DELETE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());

CREATE POLICY artifacts_owner_select ON noquitai.artifacts
  FOR SELECT TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());
CREATE POLICY artifacts_owner_insert ON noquitai.artifacts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = noquitai.current_lovable_user_id());
CREATE POLICY artifacts_owner_update ON noquitai.artifacts
  FOR UPDATE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id())
  WITH CHECK (user_id = noquitai.current_lovable_user_id());
CREATE POLICY artifacts_owner_delete ON noquitai.artifacts
  FOR DELETE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());

CREATE POLICY knowledge_owner_select ON noquitai.knowledge
  FOR SELECT TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());
CREATE POLICY knowledge_owner_insert ON noquitai.knowledge
  FOR INSERT TO authenticated
  WITH CHECK (user_id = noquitai.current_lovable_user_id());
CREATE POLICY knowledge_owner_update ON noquitai.knowledge
  FOR UPDATE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id())
  WITH CHECK (user_id = noquitai.current_lovable_user_id());
CREATE POLICY knowledge_owner_delete ON noquitai.knowledge
  FOR DELETE TO authenticated
  USING (user_id = noquitai.current_lovable_user_id());

COMMENT ON SCHEMA noquitai IS
  'NO QUIT AI heavy application data. Lovable Auth remains authoritative; no external Auth users are created.';
COMMENT ON FUNCTION noquitai.current_lovable_user_id() IS
  'Returns the server-established Lovable user UUID for owner-scoped RLS. Missing context denies access.';
COMMENT ON TABLE noquitai.conversations IS
  'Phase A empty destination; source rows remain in Lovable Cloud until the separately verified copy step.';
COMMENT ON TABLE noquitai.messages IS
  'Phase A empty destination; IDs and conversation relation are preserved during the later copy step.';
COMMENT ON TABLE noquitai.memories IS
  'Phase A empty destination; publishing fields are copied later without enabling external writes.';
COMMENT ON TABLE noquitai.artifacts IS
  'Phase A empty destination for user-owned generated artifacts.';
COMMENT ON TABLE noquitai.knowledge IS
  'Phase A empty destination for user-owned knowledge; no rows are copied by this migration.';

COMMIT;
