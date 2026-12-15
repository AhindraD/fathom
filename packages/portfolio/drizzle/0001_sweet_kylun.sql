CREATE TABLE "order_attempt_v1" (
	"id" text PRIMARY KEY NOT NULL,
	"digest" text NOT NULL,
	"status" text NOT NULL,
	"signature" text,
	CONSTRAINT "order_attempt_v1_signature_unique" UNIQUE("signature")
);
