import { Hono } from "hono"
import { productListQuery, type ProductSearchResult } from "@workspace/contracts"
import { searchProducts } from "@workspace/db/queries/products"
import { validate } from "../lib/validate"
import { sessionMiddleware, signedIn, type SessionVars } from "../middleware/session"

/** The web's product search over HTTP, for the mobile app and other clients: the same query, so the same answers. */
export const products = new Hono<{ Variables: SessionVars }>()
  .use(sessionMiddleware, signedIn)

  .get("/", validate("query", productListQuery), async (c) => {
    const result = await searchProducts(c.req.valid("query"))
    // `satisfies`: type-checking fails if the query stops returning what the clients are told to expect
    return c.json(result satisfies ProductSearchResult)
  })
