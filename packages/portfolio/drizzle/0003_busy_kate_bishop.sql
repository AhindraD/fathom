CREATE TABLE "push_subscription_v1" (
	"endpoint" text PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"detail" boolean DEFAULT false NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "push_subscription_owner_idx" ON "push_subscription_v1" USING btree ("owner");