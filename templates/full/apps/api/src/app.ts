import { Hono } from "hono"
import { cors } from "hono/cors"
import { auth } from "./lib/auth"
import { CLIENT_IP_HEADER, clientIp } from "./lib/client-ip"
import { env } from "./lib/env"
import { todos } from "./routes/todos"
// @feature demo
import { demo } from "./routes/demo"
// @feature social
import { demoSite } from "./lib/demo"
// @end
// @end
// @feature search
import { products } from "./routes/products"
// @end
// @feature roles
import { admin } from "./routes/admin"
// @end
// @feature payment
import { adminOrders } from "./routes/admin-orders"
import { cards } from "./routes/cards"
import { orders } from "./routes/orders"
import { payments } from "./routes/payments"
// @end

const app = new Hono()

// CORS first: it must be registered before the routes it protects, or preflights reach the handler unprotected.
app.use(
  "*",
  cors({
    origin: [env.WEB_URL],
    credentials: true,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
)

// An API is never meant for search results.
app.use("*", async (c, next) => {
  await next()
  c.header("X-Robots-Tag", "noindex")
})

// Better Auth owns everything under /api/auth. The visitor's address travels in ONE header the API always sets
// itself (a client's own copy is overwritten), so the per-IP rate limits count the right person.
app.on(["GET", "POST"], "/api/auth/*", (c) => {
  const headers = new Headers(c.req.raw.headers)
  const ip = clientIp(c)
  if (ip) headers.set(CLIENT_IP_HEADER, ip)
  else headers.delete(CLIENT_IP_HEADER)
  return auth.handler(new Request(c.req.raw, { headers }))
})

app.get("/health", (c) => c.json({ ok: true }))

// @feature social
// Which "Continue with…" buttons a client may draw: the providers whose keys are set (a button for another would only fail).
app.get("/api/v1/auth-providers", (c) => {
  // @feature demo
  // Google signs nobody in on a demo, so no button is drawn.
  if (demoSite()) return c.json({ providers: [] })
  // @end
  return c.json({ providers: Object.keys(auth.options.socialProviders ?? {}) })
})
// @end

// Application routes live under /api/v1. A breaking change to a response shape means /api/v2, never an edit of v1.
const routes = app
  .route("/api/v1/todos", todos)
  // @feature demo
  .route("/api/v1/demo", demo)
  // @end
  // @feature search
  .route("/api/v1/products", products)
  // @end
  // @feature roles
  .route("/api/v1/admin", admin)
  // @end
  // @feature payment
  .route("/api/v1/admin/orders", adminOrders)
  .route("/api/v1/cards", cards)
  .route("/api/v1/orders", orders)
  .route("/api/v1/payments", payments)
// @end

/** Lets a client get typed calls with `hc<AppType>()` if you want them. */
export type AppType = typeof routes

export { app }
