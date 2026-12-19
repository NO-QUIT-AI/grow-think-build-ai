-- Batch 1 item 1: blocking during a ringing/accepted call must not fail.
--
-- on_user_block() previously deleted friend_requests/follows BEFORE closing
-- call_invites. Call invitations carry database validation of
-- friendship/participants, so deleting the friendship first could make the
-- call update fail validation and roll back the whole block insert.
-- Fix: close calls first (friendship still present, validation passes),
-- then remove the relationship. No new tables or policies.
--
-- NOTE: this migration is NOT applied to the live database by pushing it.
-- It must be run in the Lovable SQL editor with the owner's approval,
-- then verified with a two-account ringing-call block test.

CREATE OR REPLACE FUNCTION public.on_user_block()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Close calls first, while the friendship row still exists.
  UPDATE public.call_invites SET status = 'rejected'
   WHERE status = 'ringing'
     AND ((from_user = NEW.blocker_id AND to_user = NEW.blocked_id)
       OR (from_user = NEW.blocked_id AND to_user = NEW.blocker_id));
  UPDATE public.call_invites SET status = 'ended'
   WHERE status = 'accepted'
     AND ((from_user = NEW.blocker_id AND to_user = NEW.blocked_id)
       OR (from_user = NEW.blocked_id AND to_user = NEW.blocker_id));
  -- Then end the relationship both ways.
  DELETE FROM public.friend_requests
   WHERE (sender_id = NEW.blocker_id AND receiver_id = NEW.blocked_id)
      OR (sender_id = NEW.blocked_id AND receiver_id = NEW.blocker_id);
  DELETE FROM public.follows
   WHERE (follower_id = NEW.blocker_id AND following_id = NEW.blocked_id)
      OR (follower_id = NEW.blocked_id AND following_id = NEW.blocker_id);
  RETURN NEW;
END; $$;
