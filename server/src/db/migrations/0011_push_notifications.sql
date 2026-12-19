CREATE TYPE "public"."device_platform" AS ENUM('ios', 'android');--> statement-breakpoint
CREATE TABLE "devices" (
	"token" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"platform" "device_platform" NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_target";--> statement-breakpoint
DROP INDEX "notifications_job_idx";--> statement-breakpoint
DROP INDEX "likes_post_idx";--> statement-breakpoint
DROP INDEX "reposts_post_idx";--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "actor_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "messages" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "muted_chats" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "devices_user_last_seen_at_idx" ON "devices" USING btree ("user_id","last_seen_at");--> statement-breakpoint
-- Likes of one post used to be a row each. Keep the newest; the API counts the rest.
DELETE FROM "notifications" a USING "notifications" b
WHERE a."type" IN ('like', 'repost') AND b."type" = a."type" AND b."post_id" = a."post_id"
	AND (a."created_at", a."id") < (b."created_at", b."id");--> statement-breakpoint
DELETE FROM "notifications" a USING "notifications" b
WHERE a."type" = 'job' AND b."job_id" = a."job_id" AND b."user_id" = a."user_id"
	AND (a."created_at", a."id") < (b."created_at", b."id");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_job_user_idx" ON "notifications" USING btree ("job_id","user_id") WHERE "notifications"."job_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_post_group_idx" ON "notifications" USING btree ("post_id","type") WHERE "notifications"."type" in ('like', 'repost');--> statement-breakpoint
CREATE INDEX "likes_post_created_at_idx" ON "likes" USING btree ("post_id","created_at","user_id");--> statement-breakpoint
CREATE INDEX "reposts_post_created_at_idx" ON "reposts" USING btree ("post_id","created_at","user_id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor" CHECK ("notifications"."type" = 'job' or "notifications"."actor_id" is not null);--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_target" CHECK (case "notifications"."type"
        when 'follow' then num_nonnulls("notifications"."post_id", "notifications"."comment_id", "notifications"."job_id") = 0
        when 'job' then "notifications"."job_id" is not null and num_nonnulls("notifications"."post_id", "notifications"."comment_id") = 0
        when 'comment' then "notifications"."post_id" is not null and "notifications"."comment_id" is not null and "notifications"."job_id" is null
        when 'mention' then "notifications"."post_id" is not null and "notifications"."job_id" is null
        else "notifications"."post_id" is not null and num_nonnulls("notifications"."comment_id", "notifications"."job_id") = 0
      end);