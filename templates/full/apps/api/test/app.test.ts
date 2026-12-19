import test, { after } from "node:test"
import assert from "node:assert/strict"
import { db } from "@workspace/db"
import { app } from "../src/app"
import { env } from "../src/lib/env"
import { redis } from "../src/lib/redis"

if (!new URL(env.DATABASE_URL).pathname.endsWith("_test")) throw new Error("Run these with `pnpm test`: this is not a test database")

// left open, the test run would never end
after(async () => {
  redis.disconnect()
  await db.$client.end()
})

test("the API answers, and asks search engines to leave it alone", async () => {
  const response = await app.request("/health")
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
  assert.equal(response.headers.get("x-robots-tag"), "noindex")
})

test("a route that needs a person answers 401 to someone who is not signed in", async () => {
  const body = JSON.stringify({ title: "x" })
  const json = { "content-type": "application/json" }
  assert.equal((await app.request("/api/v1/todos")).status, 401)
  assert.equal((await app.request("/api/v1/todos", { method: "POST", headers: json, body })).status, 401)
  assert.equal((await app.request("/api/v1/todos/0b0c8c1e-6f43-4a39-9a3a-1f6f3f2f6f10", { method: "DELETE" })).status, 401)
  // @feature search
  assert.equal((await app.request("/api/v1/products?q=charger")).status, 401)
  // @end
  // @feature roles
  assert.equal((await app.request("/api/v1/admin/users/count")).status, 401)
  // @end
})
