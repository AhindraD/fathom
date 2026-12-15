CREATE TABLE "progress_v1" (
	"scope" text PRIMARY KEY NOT NULL,
	"cursor_id" text
);
--> statement-breakpoint
CREATE TABLE "ledger_v1" (
	"scope" text NOT NULL,
	"signature" text NOT NULL,
	"ordinal" integer NOT NULL,
	"body" jsonb NOT NULL,
	CONSTRAINT "ledger_v1_scope_signature_ordinal_pk" PRIMARY KEY("scope","signature","ordinal")
);
--> statement-breakpoint
CREATE TABLE "paper_sol_dec26_v1" (
	"id" text PRIMARY KEY NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"steps" jsonb NOT NULL,
	"updated" timestamp with time zone DEFAULT now() NOT NULL
);
