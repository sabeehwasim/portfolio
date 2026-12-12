CREATE TABLE "site"."scraper_pages" (
	"url" text PRIMARY KEY NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"parser" integer NOT NULL,
	"data" jsonb NOT NULL
);
