import * as z from "zod"
import { buyerInput, cardInput, DEMO_ITEMS } from "@workspace/contracts"

/**
 * Everything the shop page asks for, checked in the browser with the SAME rules the API uses. `qty` has one number per
 * item of the shop, in the shop's own order. The card is checked here and sent to the API only, never to the web server.
 */
export const shopForm = z.object({
  checkoutKey: z.uuid(),
  qty: z
    .array(z.number().int().min(0).max(10))
    .length(DEMO_ITEMS.length)
    .refine((quantities) => quantities.some((n) => n > 0), "BASKET_EMPTY"),
  buyer: buyerInput,
  card: cardInput,
})
export type ShopForm = z.infer<typeof shopForm>
