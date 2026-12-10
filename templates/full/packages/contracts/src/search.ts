import * as z from "zod"

/** What the product search accepts, from the address bar or the suggestions route. */
export const productSearchQuery = z.object({
  q: z.string().trim().max(100).default(""),
  page: z.coerce.number().int().min(1).max(1000).default(1),
})
