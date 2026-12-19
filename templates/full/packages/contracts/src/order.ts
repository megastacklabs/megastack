import * as z from "zod"
import { asciiDigits } from "./digits"
import { fromKurus, toKurus } from "./money"

export const ORDER_STATUSES = ["awaiting_payment", "paid", "failed", "expired", "refunded"] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** `due`: not sent (or refused: the worker tries again). `check`: sent, no answer yet. `sent`: done. */
export const REFUND_STATUSES = ["due", "sent", "check"] as const
export type RefundStatus = (typeof REFUND_STATUSES)[number]

/**
 * What the demo shop sells. REPLACE THIS with your own products: the price is always the shop's own (never the
 * browser's), in lira as an exact string. Everything about paying and refunding works on any list.
 */
export const DEMO_ITEMS = [
  {
    id: "starter",
    price: "49.90",
    name: {
      en: "Starter plan",
      // @feature i18n
      ar: "باقة البداية",
      tr: "Başlangıç paketi",
      // @end
    },
  },
  {
    id: "plus",
    price: "149.00",
    name: {
      en: "Plus plan",
      // @feature i18n
      ar: "باقة بلس",
      tr: "Plus paketi",
      // @end
    },
  },
  {
    id: "team",
    price: "399.00",
    name: {
      en: "Team plan",
      // @feature i18n
      ar: "باقة الفريق",
      tr: "Takım paketi",
      // @end
    },
  },
] as const
export type DemoItemId = (typeof DEMO_ITEMS)[number]["id"]

/** The words of an item in a language, English when the shop has none for it. */
export const itemName = (id: string, locale: string): string => {
  const names = (DEMO_ITEMS.find((item) => item.id === id)?.name ?? {}) as Record<string, string>
  return names[locale] ?? names.en ?? id
}

/** Who is buying: what iyzico asks of every payment. No identity number: the server sends iyzico's fixed test value. */
export const buyerInput = z.object({
  firstName: z.string().trim().min(1, "FIRST_NAME_REQUIRED").max(40, "FIRST_NAME_REQUIRED"),
  lastName: z.string().trim().min(1, "LAST_NAME_REQUIRED").max(40, "LAST_NAME_REQUIRED"),
  phone: z
    .string()
    .transform((v) => asciiDigits(v).replace(/[\s()-]/g, ""))
    .refine((v) => /^\+?\d{10,15}$/.test(v), "PHONE_INVALID"),
  city: z.string().trim().min(2, "CITY_REQUIRED").max(60, "CITY_REQUIRED"),
  address: z.string().trim().min(5, "ADDRESS_REQUIRED").max(200, "ADDRESS_REQUIRED"),
})
export type BuyerInput = z.infer<typeof buyerInput>

const itemId = z.literal(DEMO_ITEMS.map((item) => item.id))

/** The languages an order can be made in: its item names are in it, and the person comes back to the page in it. */
export const ORDER_LOCALES = [
  "en",
  // @feature i18n
  "ar",
  "tr",
  // @end
] as const

/**
 * Placing an order. `checkoutKey` is made when the page is shown: pressing the button twice is the same order.
 * Prices are not sent: the server reads them from the shop's list.
 */
export const orderRequest = z.object({
  checkoutKey: z.uuid(),
  items: z
    .array(z.object({ id: itemId, qty: z.number().int().min(1).max(10) }))
    .min(1)
    .max(10),
  buyer: buyerInput,
  locale: z.enum(ORDER_LOCALES).default("en"),
})
export type OrderRequest = z.infer<typeof orderRequest>

export type OrderLine = { id: DemoItemId; qty: number; unitPrice: string; lineTotal: string }

/** The lines of a request with the shop's own prices, the same item once, and the total (exact, in kurus). */
export function lineTotals(items: { id: string; qty: number }[]): { lines: OrderLine[]; total: string } {
  const qtys = new Map<DemoItemId, number>()
  for (const { id, qty } of items) qtys.set(id as DemoItemId, (qtys.get(id as DemoItemId) ?? 0) + qty)
  let total = 0n
  const lines = [...qtys].map(([id, qty]): OrderLine => {
    const unit = toKurus(DEMO_ITEMS.find((item) => item.id === id)!.price)
    total += unit * BigInt(qty)
    return { id, qty, unitPrice: fromKurus(unit), lineTotal: fromKurus(unit * BigInt(qty)) }
  })
  return { lines, total: fromKurus(total) }
}

/**
 * Every POST that moves money must say so, as JSON: another site's form cannot send that with the person's cookie.
 */
export const confirmRequest = z.object({ confirm: z.literal(true) })

/** The admin's list, from the address: every value arrives as text, so numbers are coerced. */
export const orderListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  sort: z.enum(["createdAt", "number", "total", "status"]).default("createdAt"),
  dir: z.enum(["asc", "desc"]).default("desc"),
  q: z.string().trim().max(100).optional(),
})
export type OrderListQuery = z.infer<typeof orderListQuery>
