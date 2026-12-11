CREATE SCHEMA "dashboard";
--> statement-breakpoint
CREATE TYPE "dashboard"."order_status" AS ENUM('to_pack', 'packed', 'shipped', 'delivered', 'refunded');--> statement-breakpoint
CREATE TABLE "dashboard"."order_items" (
	"sandbox_id" uuid NOT NULL,
	"order_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_cents" integer NOT NULL,
	CONSTRAINT "order_items_sandbox_id_order_id_product_id_pk" PRIMARY KEY("sandbox_id","order_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "dashboard"."orders" (
	"sandbox_id" uuid NOT NULL,
	"id" integer NOT NULL,
	"number" integer NOT NULL,
	"customer_name" text NOT NULL,
	"ship_city" text NOT NULL,
	"status" "dashboard"."order_status" NOT NULL,
	"placed_at" timestamp with time zone NOT NULL,
	"ship_by" date NOT NULL,
	"status_changed_at" timestamp with time zone NOT NULL,
	"total_cents" integer NOT NULL,
	CONSTRAINT "orders_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "orders_sandbox_number_unique" UNIQUE("sandbox_id","number")
);
--> statement-breakpoint
CREATE TABLE "dashboard"."products" (
	"sandbox_id" uuid NOT NULL,
	"id" integer NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"variant" text NOT NULL,
	"category" text NOT NULL,
	"colour" text NOT NULL,
	"price_cents" integer NOT NULL,
	"stock" integer NOT NULL,
	"reorder_point" integer NOT NULL,
	CONSTRAINT "products_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "products_sandbox_sku_unique" UNIQUE("sandbox_id","sku")
);
--> statement-breakpoint
CREATE TABLE "dashboard"."sandboxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "dashboard"."order_items" ADD CONSTRAINT "order_items_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "dashboard"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard"."order_items" ADD CONSTRAINT "order_items_sandbox_id_order_id_orders_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","order_id") REFERENCES "dashboard"."orders"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard"."order_items" ADD CONSTRAINT "order_items_sandbox_id_product_id_products_sandbox_id_id_fk" FOREIGN KEY ("sandbox_id","product_id") REFERENCES "dashboard"."products"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard"."orders" ADD CONSTRAINT "orders_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "dashboard"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard"."products" ADD CONSTRAINT "products_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "dashboard"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_items_product_idx" ON "dashboard"."order_items" USING btree ("sandbox_id","product_id");--> statement-breakpoint
CREATE INDEX "orders_status_idx" ON "dashboard"."orders" USING btree ("sandbox_id","status");--> statement-breakpoint
CREATE INDEX "orders_placed_idx" ON "dashboard"."orders" USING btree ("sandbox_id","placed_at");