DROP INDEX "bookmarks_user_created_at_idx";--> statement-breakpoint
DROP INDEX "comments_post_created_at_idx";--> statement-breakpoint
CREATE INDEX "bookmarks_user_created_at_idx" ON "bookmarks" USING btree ("user_id","created_at","post_id");--> statement-breakpoint
CREATE INDEX "comments_post_created_at_idx" ON "comments" USING btree ("post_id","created_at","id");