CREATE TABLE "site"."landing_signups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"first_name" text NOT NULL,
	"email_key" text NOT NULL,
	"email_masked" text NOT NULL,
	"jar" text NOT NULL,
	"bakes" text NOT NULL,
	"note" text,
	CONSTRAINT "landing_signups_email_key_unique" UNIQUE("email_key")
);
