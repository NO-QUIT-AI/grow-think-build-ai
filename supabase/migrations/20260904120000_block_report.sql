-- Block / Report safety for chat, calls and friends.
--
-- Enforcement lives here, not only in the UI: RESTRICTIVE policies are ANDed
-- with whatever permissive policies already exist, so a block stops inserts
-- in BOTH directions even if a client is old or tampered with:
--   dm_messages, dm_conversations, friend_requests, call_invites,
--   follows, notifications (actor -> user).
-- Accepting a friend request / call from a blocked person is also refused;
-- rejecting, ending or missing a call still works.
--
-- Privacy: user_blocks is readable only by the blocker, so the blocked
-- person gets no signal about who blocked them. user_reports is readable
-- only by the reporter (the owner team reads via service_role).

-- BLOCKS
CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx ON public.user_blocks (blocked_id);
GRANT SELECT, INSERT, DELETE ON public.user_blocks TO authenticated;
GRANT ALL ON public.user_blocks TO service_role;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own blocks read" ON public.user_blocks;
CREATE POLICY "own blocks read" ON public.user_blocks
  FOR SELECT TO authenticated USING (auth.uid() = blocker_id);
DROP POLICY IF EXISTS "own block insert" ON public.user_blocks;
CREATE POLICY "own block insert" ON public.user_blocks
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = blocker_id);
DROP POLICY IF EXISTS "own block delete" ON public.user_blocks;
CREATE POLICY "own block delete" ON public.user_blocks
  FOR DELETE TO authenticated USING (auth.uid() = blocker_id);

-- REPORTS
CREATE TABLE IF NOT EXISTS public.user_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('harassment','spam','sexual','threats','fake','other')),
  details text CHECK (details IS NULL OR char_length(details) <= 1000),
  context text NOT NULL DEFAULT 'profile' CHECK (context IN ('chat','call','profile')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','actioned','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reporter_id <> reported_id)
);
CREATE INDEX IF NOT EXISTS user_reports_reported_idx ON public.user_reports (reported_id, created_at DESC);
CREATE INDEX IF NOT EXISTS user_reports_status_idx ON public.user_reports (status, created_at DESC);
GRANT SELECT, INSERT ON public.user_reports TO authenticated;
GRANT ALL ON public.user_reports TO service_role;
ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own reports read" ON public.user_reports;
CREATE POLICY "own reports read" ON public.user_reports
  FOR SELECT TO authenticated USING (auth.uid() = reporter_id);
DROP POLICY IF EXISTS "own report insert" ON public.user_reports;
CREATE POLICY "own report insert" ON public.user_reports
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id AND status = 'open');

-- Pair check for RLS. SECURITY DEFINER so it can see both directions while
-- the table itself stays private; refuses to answer about pairs the caller
-- is not part of, so it cannot be used to probe other people's blocks.
CREATE OR REPLACE FUNCTION public.block_exists(a uuid, b uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN a IS NULL OR b IS NULL OR a = b THEN false
    WHEN auth.uid() IS NOT NULL AND auth.uid() <> a AND auth.uid() <> b THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_blocks
      WHERE (blocker_id = a AND blocked_id = b)
         OR (blocker_id = b AND blocked_id = a)
    )
  END;
$$;
REVOKE ALL ON FUNCTION public.block_exists(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.block_exists(uuid, uuid) TO authenticated, service_role;

-- Blocking ends the relationship immediately: friendship and follows are
-- removed both ways, and any ringing/accepted call between the pair closes.
CREATE OR REPLACE FUNCTION public.on_user_block()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.friend_requests
   WHERE (sender_id = NEW.blocker_id AND receiver_id = NEW.blocked_id)
      OR (sender_id = NEW.blocked_id AND receiver_id = NEW.blocker_id);
  DELETE FROM public.follows
   WHERE (follower_id = NEW.blocker_id AND following_id = NEW.blocked_id)
      OR (follower_id = NEW.blocked_id AND following_id = NEW.blocker_id);
  UPDATE public.call_invites SET status = 'rejected'
   WHERE status = 'ringing'
     AND ((from_user = NEW.blocker_id AND to_user = NEW.blocked_id)
       OR (from_user = NEW.blocked_id AND to_user = NEW.blocker_id));
  UPDATE public.call_invites SET status = 'ended'
   WHERE status = 'accepted'
     AND ((from_user = NEW.blocker_id AND to_user = NEW.blocked_id)
       OR (from_user = NEW.blocked_id AND to_user = NEW.blocker_id));
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_on_user_block ON public.user_blocks;
CREATE TRIGGER trg_on_user_block AFTER INSERT ON public.user_blocks
FOR EACH ROW EXECUTE FUNCTION public.on_user_block();

-- RESTRICTIVE guards (ANDed with existing permissive policies).
DROP POLICY IF EXISTS "block guard dm conversations" ON public.dm_conversations;
CREATE POLICY "block guard dm conversations" ON public.dm_conversations
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT public.block_exists(user1_id, user2_id));

DROP POLICY IF EXISTS "block guard dm messages" ON public.dm_messages;
CREATE POLICY "block guard dm messages" ON public.dm_messages
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT EXISTS (
    SELECT 1 FROM public.dm_conversations c
    WHERE c.id = conversation_id
      AND public.block_exists(c.user1_id, c.user2_id)
  ));

DROP POLICY IF EXISTS "block guard friend requests" ON public.friend_requests;
CREATE POLICY "block guard friend requests" ON public.friend_requests
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT public.block_exists(sender_id, receiver_id));

DROP POLICY IF EXISTS "block guard friend accept" ON public.friend_requests;
CREATE POLICY "block guard friend accept" ON public.friend_requests
  AS RESTRICTIVE FOR UPDATE TO authenticated
  WITH CHECK (status <> 'accepted' OR NOT public.block_exists(sender_id, receiver_id));

DROP POLICY IF EXISTS "block guard call invites" ON public.call_invites;
CREATE POLICY "block guard call invites" ON public.call_invites
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT public.block_exists(from_user, to_user));

DROP POLICY IF EXISTS "block guard call accept" ON public.call_invites;
CREATE POLICY "block guard call accept" ON public.call_invites
  AS RESTRICTIVE FOR UPDATE TO authenticated
  WITH CHECK (status <> 'accepted' OR NOT public.block_exists(from_user, to_user));

DROP POLICY IF EXISTS "block guard follows" ON public.follows;
CREATE POLICY "block guard follows" ON public.follows
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT public.block_exists(follower_id, following_id));

DROP POLICY IF EXISTS "block guard notifications" ON public.notifications;
CREATE POLICY "block guard notifications" ON public.notifications
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (actor_id IS NULL OR NOT public.block_exists(actor_id, user_id));
