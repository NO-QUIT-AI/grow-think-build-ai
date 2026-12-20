-- Batch 1 item 2 (first slice): stop post/comment delete-repost farming.
--
-- award_post_reputation() gave +10 reputation_points on every community
-- post insert and sync_post_comment_count() gave +5 on every comment
-- insert, but deleting the post/comment never took the points back.
-- Post -> delete -> repost (or comment -> delete -> recomment) therefore
-- farmed unlimited points. Fix: points live with the content. Deleting
-- a post claws back its +10 and deleting a comment claws back its +5,
-- floored at 0 so a balance can never go negative. A delete-repost loop
-- now nets exactly 0. No new tables or policies.
--
-- Still open for a later slice: a daily award cap (spam-posting without
-- deleting). That needs an award ledger and is deliberately not bundled
-- into this small change.
--
-- NOTE: this migration is NOT applied to the live database by pushing it.
-- It must be run in the Lovable SQL editor with the owner's approval,
-- then verified with a post/delete/repost points test.

CREATE OR REPLACE FUNCTION public.award_post_reputation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.profiles SET reputation_points = reputation_points + 10 WHERE id = NEW.user_id;
  ELSE
    UPDATE public.profiles
       SET reputation_points = GREATEST(0, reputation_points - 10)
     WHERE id = OLD.user_id;
  END IF;
  RETURN NULL;
END; $$;
DROP TRIGGER IF EXISTS trg_post_reputation ON public.community_posts;
CREATE TRIGGER trg_post_reputation AFTER INSERT OR DELETE ON public.community_posts
FOR EACH ROW EXECUTE FUNCTION public.award_post_reputation();

CREATE OR REPLACE FUNCTION public.sync_post_comment_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.community_posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
    UPDATE public.profiles SET reputation_points = reputation_points + 5 WHERE id = NEW.user_id;
  ELSE
    UPDATE public.community_posts SET comments_count = GREATEST(0, comments_count - 1) WHERE id = OLD.post_id;
    UPDATE public.profiles
       SET reputation_points = GREATEST(0, reputation_points - 5)
     WHERE id = OLD.user_id;
  END IF;
  RETURN NULL;
END; $$;
DROP TRIGGER IF EXISTS trg_post_comment_count ON public.post_comments;
CREATE TRIGGER trg_post_comment_count AFTER INSERT OR DELETE ON public.post_comments
FOR EACH ROW EXECUTE FUNCTION public.sync_post_comment_count();
