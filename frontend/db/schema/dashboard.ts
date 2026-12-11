import { date, foreignKey, index, integer, pgSchema, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

/**
 * Project #1, the Dotwell dashboard. Every visitor gets a private copy ("sandbox") of a generated
 * store. Rows are keyed by (sandbox, id), so ids repeat across copies and every query must filter
 * by the session's sandbox; deleting a sandbox cascades to its whole copy.
 */
export const dashboard = pgSchema("dashboard");

export const ORDER_STATUSES = ["to_pack", "packed", "shipped", "delivered", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const orderStatus = dashboard.enum("order_status", ORDER_STATUSES);

/** One visitor's copy. `readyAt` stays null until every row is in, so a half-made copy is never used. */
export const sandboxes = dashboard.table("sandboxes", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  readyAt: timestamp("ready_at", { withTimezone: true }),
});

const sandboxId = () =>
  uuid("sandbox_id")
    .notNull()
    .references(() => sandboxes.id, { onDelete: "cascade" });

export const products = dashboard.table(
  "products",
  {
    sandboxId: sandboxId(),
    id: integer("id").notNull(),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    variant: text("variant").notNull(),
    category: text("category").notNull(),
    colour: text("colour").notNull(),
    priceCents: integer("price_cents").notNull(),
    stock: integer("stock").notNull(),
    reorderPoint: integer("reorder_point").notNull(),
  },
  (t) => [primaryKey({ columns: [t.sandboxId, t.id] }), unique("products_sandbox_sku_unique").on(t.sandboxId, t.sku)],
);

export const orders = dashboard.table(
  "orders",
  {
    sandboxId: sandboxId(),
    id: integer("id").notNull(),
    number: integer("number").notNull(),
    customerName: text("customer_name").notNull(),
    shipCity: text("ship_city").notNull(),
    status: orderStatus("status").notNull(),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull(),
    /** A store-local (New York) date: two days after the order was placed. */
    shipBy: date("ship_by", { mode: "string" }).notNull(),
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true }).notNull(),
    totalCents: integer("total_cents").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.id] }),
    unique("orders_sandbox_number_unique").on(t.sandboxId, t.number),
    index("orders_status_idx").on(t.sandboxId, t.status),
    index("orders_placed_idx").on(t.sandboxId, t.placedAt),
  ],
);

export const orderItems = dashboard.table(
  "order_items",
  {
    sandboxId: sandboxId(),
    orderId: integer("order_id").notNull(),
    productId: integer("product_id").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.orderId, t.productId] }),
    // Composite keys keep an item inside its own copy: it can only point at that copy's order and product.
    foreignKey({ columns: [t.sandboxId, t.orderId], foreignColumns: [orders.sandboxId, orders.id] }).onDelete("cascade"),
    foreignKey({ columns: [t.sandboxId, t.productId], foreignColumns: [products.sandboxId, products.id] }).onDelete(
      "cascade",
    ),
    index("order_items_product_idx").on(t.sandboxId, t.productId),
  ],
);
