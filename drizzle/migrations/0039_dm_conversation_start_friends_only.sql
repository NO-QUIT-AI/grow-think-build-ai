DROP POLICY IF EXISTS "start dm conversation" ON public.dm_conversations;
CREATE POLICY "start dm conversation" ON public.dm_conversations FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user1_id OR auth.uid() = user2_id) AND public.are_friends(user1_id, user2_id));