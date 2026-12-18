-- Keeps users.followers_count and users.following_count equal to the follows rows, in the same
-- transaction as the follow or unfollow. Replaces 0004's trigger, which only counted followers.
-- A trigger (not app code) so every path counts: the follow routes, onboarding's first follows and
-- the cascades when an account is deleted.
CREATE FUNCTION follows_update_counts() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  follow follows%ROWTYPE;
  delta integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    follow := NEW;
    delta := 1;
  ELSE
    follow := OLD;
    delta := -1;
  END IF;

  -- Lock both people in id order first. Otherwise A following B while B follows A would each lock
  -- one row and wait for the other.
  PERFORM 1 FROM users
  WHERE id IN (follow.follower_id, follow.followee_id)
  ORDER BY id
  FOR NO KEY UPDATE;

  UPDATE users SET
    followers_count = followers_count + CASE WHEN id = follow.followee_id THEN delta ELSE 0 END,
    following_count = following_count + CASE WHEN id = follow.follower_id THEN delta ELSE 0 END
  WHERE id IN (follow.follower_id, follow.followee_id);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
DROP TRIGGER follows_followers_count ON follows;
--> statement-breakpoint
DROP FUNCTION follows_update_followers_count();
--> statement-breakpoint
CREATE TRIGGER follows_counts
AFTER INSERT OR DELETE ON follows
FOR EACH ROW EXECUTE FUNCTION follows_update_counts();
--> statement-breakpoint
-- Creating the trigger blocks writes to follows until this commits, so nothing is missed here.
UPDATE users SET
  followers_count = (SELECT count(*) FROM follows WHERE follows.followee_id = users.id),
  following_count = (SELECT count(*) FROM follows WHERE follows.follower_id = users.id);
