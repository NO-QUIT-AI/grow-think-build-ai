BEGIN;

ALTER POLICY messages_owner_insert ON noquitai.messages
  WITH CHECK (
    user_id = noquitai.current_lovable_user_id()
    AND EXISTS (
      SELECT 1 FROM noquitai.conversations c
      WHERE c.id = conversation_id
        AND c.user_id = noquitai.current_lovable_user_id()
    )
  );

ALTER POLICY messages_owner_update ON noquitai.messages
  WITH CHECK (
    user_id = noquitai.current_lovable_user_id()
    AND EXISTS (
      SELECT 1 FROM noquitai.conversations c
      WHERE c.id = conversation_id
        AND c.user_id = noquitai.current_lovable_user_id()
    )
  );

COMMENT ON POLICY messages_owner_insert ON noquitai.messages IS
  'Owners can insert only into their own conversations using the server-established Lovable user context.';
COMMENT ON POLICY messages_owner_update ON noquitai.messages IS
  'Owners can update only their own messages and keep them in their own conversations.';

COMMIT;
