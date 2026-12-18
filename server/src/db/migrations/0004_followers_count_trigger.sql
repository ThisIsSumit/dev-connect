-- Keeps users.followers_count equal to the number of follows rows pointing at each user. A trigger
-- (not app code) so every path counts: onboarding follows, future follow routes and the cascades
-- when an account is deleted. TRUNCATE skips row triggers, but `npm run db:seed` truncates users
-- too, so counts start again from 0.
CREATE FUNCTION follows_update_followers_count() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE users SET followers_count = followers_count + 1 WHERE id = NEW.followee_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE users SET followers_count = followers_count - 1 WHERE id = OLD.followee_id;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER follows_followers_count
AFTER INSERT OR DELETE ON follows
FOR EACH ROW EXECUTE FUNCTION follows_update_followers_count();
--> statement-breakpoint
UPDATE users SET followers_count = (SELECT count(*) FROM follows WHERE follows.followee_id = users.id);
