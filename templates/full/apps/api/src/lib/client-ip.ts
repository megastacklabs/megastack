import { getConnInfo } from "@hono/node-server/conninfo"
import type { Context } from "hono"
import { env } from "./env"

/**
 * The ONE header Better Auth reads the visitor's address from. Only the API sets it (app.ts overwrites any
 * copy a client sends), so a made-up value cannot dodge the per-IP rate limits.
 */
export const CLIENT_IP_HEADER = "x-megastack-client-ip"

/**
 * The visitor's address. Behind a reverse proxy you control (Traefik, nginx, a load balancer) set TRUST_PROXY=true
 * and the first X-Forwarded-For entry is used; otherwise the socket's own address, which a client cannot fake.
 * Never set TRUST_PROXY when the API is reachable directly from the internet: anyone could then send that header.
 */
export function clientIp(c: Context): string | null {
  if (env.TRUST_PROXY) {
    const first = c.req.header("x-forwarded-for")?.split(",")[0]?.trim()
    if (first) return first
  }
  return getConnInfo(c).remote.address ?? null
}
