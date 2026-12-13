-- btree_gist lets one exclusion constraint compare the copy and the stylist (with =) alongside the time range
-- (with &&). Neon has it; the in-memory test database loads it from PGlite's contrib bundle.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
CREATE SCHEMA "booking";
--> statement-breakpoint
CREATE TYPE "booking"."appointment_status" AS ENUM('booked', 'done', 'no_show', 'cancelled');--> statement-breakpoint
CREATE TYPE "booking"."change_party" AS ENUM('customer', 'studio');--> statement-breakpoint
CREATE TYPE "booking"."email_kind" AS ENUM('confirmed', 'changed', 'cancelled');--> statement-breakpoint
CREATE TABLE "booking"."appointments" (
	"sandbox_id" uuid NOT NULL,
	"id" integer NOT NULL,
	"ref" text NOT NULL,
	"service_id" integer NOT NULL,
	"staff_id" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" "booking"."appointment_status" NOT NULL,
	"price_cents" integer NOT NULL,
	"service_name" text NOT NULL,
	"customer_name" text NOT NULL,
	"customer_email" text NOT NULL,
	"customer_phone" text,
	"note" text,
	"booked_at" timestamp with time zone NOT NULL,
	"changed_at" timestamp with time zone,
	"changed_by" "booking"."change_party",
	"cancelled_at" timestamp with time zone,
	"cancelled_by" "booking"."change_party",
	CONSTRAINT "appointments_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "appointments_sandbox_ref_unique" UNIQUE("sandbox_id","ref"),
	CONSTRAINT "appointments_ends_after_starts" CHECK ("booking"."appointments"."ends_at" > "booking"."appointments"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "booking"."sandboxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "booking"."closures" (
	"sandbox_id" uuid NOT NULL,
	"id" integer NOT NULL,
	"date" date NOT NULL,
	"staff_id" integer,
	"reason" text DEFAULT '' NOT NULL,
	CONSTRAINT "closures_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id")
);
--> statement-breakpoint
CREATE TABLE "booking"."emails" (
	"sandbox_id" uuid NOT NULL,
	"id" integer NOT NULL,
	"appointment_id" integer NOT NULL,
	"kind" "booking"."email_kind" NOT NULL,
	"to_name" text NOT NULL,
	"to_email" text NOT NULL,
	"subject" text NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	"details" jsonb NOT NULL,
	CONSTRAINT "emails_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id")
);
--> statement-breakpoint
CREATE TABLE "booking"."opening_hours" (
	"sandbox_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"opens" smallint,
	"closes" smallint,
	CONSTRAINT "opening_hours_sandbox_id_weekday_pk" PRIMARY KEY("sandbox_id","weekday")
);
--> statement-breakpoint
CREATE TABLE "booking"."services" (
	"sandbox_id" uuid NOT NULL,
	"id" integer NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"duration_minutes" smallint NOT NULL,
	"price_cents" integer NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "services_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id")
);
--> statement-breakpoint
CREATE TABLE "booking"."staff" (
	"sandbox_id" uuid NOT NULL,
	"id" integer NOT NULL,
	"name" text NOT NULL,
	"title" text NOT NULL,
	"colour" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "staff_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id")
);
--> statement-breakpoint
CREATE TABLE "booking"."staff_hours" (
	"sandbox_id" uuid NOT NULL,
	"staff_id" integer NOT NULL,
	"weekday" smallint NOT NULL,
	"starts" smallint NOT NULL,
	"ends" smallint NOT NULL,
	CONSTRAINT "staff_hours_sandbox_id_staff_id_weekday_pk" PRIMARY KEY("sandbox_id","staff_id","weekday")
);
--> statement-breakpoint
CREATE TABLE "booking"."staff_services" (
	"sandbox_id" uuid NOT NULL,
	"staff_id" integer NOT NULL,
	"service_id" integer NOT NULL,
	CONSTRAINT "staff_services_sandbox_id_staff_id_service_id_pk" PRIMARY KEY("sandbox_id","staff_id","service_id")
);
--> statement-breakpoint
ALTER TABLE "booking"."appointments" ADD CONSTRAINT "appointments_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "booking"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."appointments" ADD CONSTRAINT "appointments_sandbox_id_staff_id_staff_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","staff_id") REFERENCES "booking"."staff"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."appointments" ADD CONSTRAINT "appointments_sandbox_id_service_id_services_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","service_id") REFERENCES "booking"."services"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."closures" ADD CONSTRAINT "closures_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "booking"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."closures" ADD CONSTRAINT "closures_sandbox_id_staff_id_staff_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","staff_id") REFERENCES "booking"."staff"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."emails" ADD CONSTRAINT "emails_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "booking"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."emails" ADD CONSTRAINT "emails_sandbox_id_appointment_id_appointments_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","appointment_id") REFERENCES "booking"."appointments"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."opening_hours" ADD CONSTRAINT "opening_hours_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "booking"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."services" ADD CONSTRAINT "services_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "booking"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."staff" ADD CONSTRAINT "staff_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "booking"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."staff_hours" ADD CONSTRAINT "staff_hours_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "booking"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."staff_hours" ADD CONSTRAINT "staff_hours_sandbox_id_staff_id_staff_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","staff_id") REFERENCES "booking"."staff"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."staff_services" ADD CONSTRAINT "staff_services_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "booking"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."staff_services" ADD CONSTRAINT "staff_services_sandbox_id_staff_id_staff_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","staff_id") REFERENCES "booking"."staff"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking"."staff_services" ADD CONSTRAINT "staff_services_sandbox_id_service_id_services_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","service_id") REFERENCES "booking"."services"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- No two booked, done or no-show appointments for one stylist in one copy may overlap. Cancelled ones free their
-- time. Drizzle can't express this, so it is written here by hand.
ALTER TABLE "booking"."appointments" ADD CONSTRAINT "appointments_no_overlap" EXCLUDE USING gist ("sandbox_id" WITH =, "staff_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&) WHERE ("status" <> 'cancelled');