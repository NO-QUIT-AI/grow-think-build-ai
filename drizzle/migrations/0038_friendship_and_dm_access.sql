CREATE OR REPLACE FUNCTION public.lock_friend_request_parties()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.sender_id IS DISTINCT FROM OLD.sender_id OR NEW.receiver_id IS DISTINCT FROM OLD.receiver_id THEN
    RAISE EXCEPTION 'friend request participants cannot change';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'pending' AND NEW.status IN ('accepted','rejected')) THEN
    RAISE EXCEPTION 'invalid friend request status change';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lock_friend_request_parties ON public.friend_requests;
CREATE TRIGGER lock_friend_request_parties BEFORE UPDATE ON public.friend_requests
FOR EACH ROW EXECUTE FUNCTION public.lock_friend_request_parties();

DROP POLICY IF EXISTS "receiver responds to friend request" ON public.friend_requests;
CREATE POLICY "receiver responds to friend request" ON public.friend_requests FOR UPDATE TO authenticated
USING (auth.uid() = receiver_id AND status = 'pending')
WITH CHECK (auth.uid() = receiver_id AND status IN ('accepted','rejected'));

DROP POLICY IF EXISTS "own dm conversations" ON public.dm_conversations;
CREATE POLICY "own dm conversations" ON public.dm_conversations FOR SELECT TO authenticated
USING ((auth.uid() = user1_id OR auth.uid() = user2_id) AND public.are_friends(user1_id, user2_id));

DROP POLICY IF EXISTS "update own dm conversation" ON public.dm_conversations;
CREATE POLICY "update own dm conversation" ON public.dm_conversations FOR UPDATE TO authenticated
USING ((auth.uid() = user1_id OR auth.uid() = user2_id) AND public.are_friends(user1_id, user2_id))
WITH CHECK ((auth.uid() = user1_id OR auth.uid() = user2_id) AND public.are_friends(user1_id, user2_id));

DROP POLICY IF EXISTS "read own dm messages" ON public.dm_messages;
CREATE POLICY "read own dm messages" ON public.dm_messages FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.dm_conversations c WHERE c.id = dm_messages.conversation_id
  AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid()) AND public.are_friends(c.user1_id, c.user2_id)));

DROP POLICY IF EXISTS "mark dm read" ON public.dm_messages;
CREATE POLICY "mark dm read" ON public.dm_messages FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.dm_conversations c WHERE c.id = dm_messages.conversation_id
  AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid()) AND public.are_friends(c.user1_id, c.user2_id)))
WITH CHECK (EXISTS (SELECT 1 FROM public.dm_conversations c WHERE c.id = dm_messages.conversation_id
  AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid()) AND public.are_friends(c.user1_id, c.user2_id)));