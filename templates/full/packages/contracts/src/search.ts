import * as z from "zod"

/** What the product search accepts, from the address bar or the suggestions route. */
export const productSearchQuery = z.object({
  q: z.string().trim().max(100).default(""),
  page: z.coerce.number().int().min(1).max(1000).default(1),
})

/** What the API's product list (the phone app) adds: the language, and how many per page. */
export const productListQuery = productSearchQuery.extend({
  locale: z.string().max(10).default("en"),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
})

export type ProductHit = { id: string; code: string; name: string; description: string | null }
/** `close`: nothing matched, these are near what was typed. */
export type ProductSearchResult = { items: ProductHit[]; total: number; close: boolean }
