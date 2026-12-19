import { sql } from "drizzle-orm"
import { check, index, integer, jsonb, numeric, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { ORDER_STATUSES, REFUND_STATUSES, type OrderStatus, type PaidItem, type RefundStatus } from "@workspace/contracts"
import { user } from "./auth"

const money = (name: string) => numeric(name, { precision: 12, scale: 2 })
const moment = (name: string) => timestamp(name, { withTimezone: true })
const oneOf = (list: readonly string[]) => sql.join(list.map((value) => sql.raw(`'${value}'`)), sql`, `)

/**
 * An order keeps its OWN copy of names, prices and the buyer's details, so later edits never rewrite history. The table
 * is `shop_order` because `order` is a reserved word.
 */
export const order = pgTable(
  "shop_order",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The number people read out: 10001, 10002... */
    number: integer("number").notNull().generatedAlwaysAsIdentity({ startWith: 10001 }),
    // An account with orders cannot be deleted: the orders are the books.
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    /** Made when the order form is first shown: a second press of the button is the same order. */
    checkoutKey: uuid("checkout_key").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    city: text("city").notNull(),
    address: text("address").notNull(),
    /** The language the order was made in: its item names are in it. */
    locale: text("locale").notNull(),
    status: text("status").$type<OrderStatus>().notNull().default("awaiting_payment"),
    total: money("total").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("shop_order_number_idx").on(t.number),
    uniqueIndex("shop_order_checkout_key_idx").on(t.checkoutKey),
    index("shop_order_user_idx").on(t.userId, t.createdAt),
    index("shop_order_status_idx").on(t.status, t.createdAt),
    check("shop_order_status", sql`${t.status} in (${oneOf(ORDER_STATUSES)})`),
    check("shop_order_total", sql`${t.total} > 0`),
  ]
)

/** One line of an order, as it was when the order was placed. Its id is what iyzico calls the basket item. */
export const orderItem = pgTable(
  "order_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    /** The shop's own id of the item (`DEMO_ITEMS`): not a reference, the list is code. */
    itemId: text("item_id").notNull(),
    name: text("name").notNull(),
    qty: integer("qty").notNull(),
    unitPrice: money("unit_price").notNull(),
    lineTotal: money("line_total").notNull(),
  },
  (t) => [index("order_item_order_idx").on(t.orderId), check("order_item_qty", sql`${t.qty} > 0`)]
)

export const PAYMENT_STATUSES = ["started", "authorizing", "paid", "failed", "check"] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

/**
 * One attempt at paying an order. `started`: the customer is at the bank; `authorizing`: the money is being taken (or
 * the answer was lost), so the order may neither expire nor be paid twice; `check`: the answer did not match the order,
 * a person has to look.
 */
export const payment = pgTable(
  "payment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "restrict" }),
    /** The payment company's own id of this attempt. */
    paymentId: text("payment_id").notNull(),
    amount: money("amount").notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("started"),
    /** What a refund of one line needs. */
    items: jsonb("items").$type<PaidItem[]>(),
    errorCode: text("error_code"),
    createdAt: moment("created_at").notNull().defaultNow(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payment_payment_id_idx").on(t.paymentId),
    index("payment_order_idx").on(t.orderId),
    check("payment_status", sql`${t.status} in (${oneOf(PAYMENT_STATUSES)})`),
  ]
)

/**
 * Money to give back, one row for each line the payment company took. Written as `due` in the same transaction as the
 * change that owes it, and sent afterwards (`queries/refunds.ts`). The same line of the same order is owed once.
 */
export const refund = pgTable(
  "refund",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "restrict" }),
    /** The payment company's id of the line the money was taken with. */
    transactionId: text("transaction_id").notNull(),
    amount: money("amount").notNull(),
    status: text("status").$type<RefundStatus>().notNull().default("due"),
    /** When it was last sent: a `check` row is asked about only once its request is surely over. */
    triedAt: moment("tried_at"),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("refund_once_idx").on(t.orderId, t.transactionId),
    index("refund_status_idx").on(t.status, t.createdAt),
    check("refund_status", sql`${t.status} in (${oneOf(REFUND_STATUSES)})`),
    check("refund_amount", sql`${t.amount} > 0`),
  ]
)
