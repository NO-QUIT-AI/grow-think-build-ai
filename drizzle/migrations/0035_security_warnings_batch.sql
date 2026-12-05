DROP POLICY IF EXISTS "send friend request" ON public.friend_requests;
CREATE POLICY "send friend request" ON public.friend_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = sender_id AND status = 'pending');

CREATE OR REPLACE FUNCTION public.dm_conversation_participants_locked() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.user1_id IS DISTINCT FROM OLD.user1_id OR NEW.user2_id IS DISTINCT FROM OLD.user2_id THEN
    RAISE EXCEPTION 'Conversation participants cannot be changed';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS dm_conversation_participants_locked ON public.dm_conversations;
CREATE TRIGGER dm_conversation_participants_locked BEFORE UPDATE ON public.dm_conversations FOR EACH ROW EXECUTE FUNCTION public.dm_conversation_participants_locked();

CREATE OR REPLACE FUNCTION public.are_friends(_a uuid, _b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (auth.uid() IS NULL OR auth.uid() IN (_a, _b)) AND EXISTS (
    SELECT 1 FROM public.friend_requests fr
    WHERE fr.status = 'accepted'
      AND ((fr.sender_id = _a AND fr.receiver_id = _b) OR (fr.sender_id = _b AND fr.receiver_id = _a)))
$$;

CREATE OR REPLACE FUNCTION public.is_owner(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (auth.uid() IS NULL OR auth.uid() = _uid) AND EXISTS(SELECT 1 FROM public.owners o WHERE o.user_id = _uid)
$$;
REVOKE EXECUTE ON FUNCTION public.is_owner(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_owner(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.gen_invite_code() RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  chars text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text; b bytea; i int;
BEGIN
  LOOP
    code := ''; b := extensions.gen_random_bytes(12);
    FOR i IN 0..11 LOOP
      code := code || substr(chars, 1 + (get_byte(b, i) % length(chars)), 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.invite_code = code);
  END LOOP;
  RETURN code;
END $$;