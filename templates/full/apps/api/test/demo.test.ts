import test, { after } from "node:test"
import assert from "node:assert/strict"
import { randomInt, randomUUID } from "node:crypto"
import { DEMO_USER_EMAIL } from "@workspace/contracts"
import { db, schema } from "@workspace/db"
import { app } from "../src/app"
import { auth } from "../src/lib/auth"
import { demoBlocks, demoMuted } from "../src/lib/demo"
import { env } from "../src/lib/env"
import { redis } from "../src/lib/redis"

if (!new URL(env.DATABASE_URL).pathname.endsWith("_test")) throw new Error("Run these with `pnpm test`: this is not a test database")

// left open, the test run would never end
after(async () => {
  redis.disconnect()
  await db.$client.end()
})

/** Runs `fn` with the demo switch on or off, and puts it back. */
async function withSwitch<T>(value: "true" | undefined, fn: () => Promise<T> | T): Promise<T> {
  const before = process.env.DEMO_SITE
  if (value === undefined) delete process.env.DEMO_SITE
  else process.env.DEMO_SITE = value
  try {
    return await fn()
  } finally {
    if (before === undefined) delete process.env.DEMO_SITE
    else process.env.DEMO_SITE = before
  }
}

/** What the Node server would tell the app about the connection. A new address each time, so the sign-up limit (5 in ten minutes, kept in Redis) never fills up across runs. */
const connection = () => ({ incoming: { socket: { remoteAddress: `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}` } } })

const post = (path: string, body: unknown, cookie?: string) =>
  app.request(
    `/api/auth${path}`,
    {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.WEB_URL, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    },
    connection()
  )

/** A confirmed account with a password, made straight in the database (sign-up is closed on a demo site). Returns its sign-in cookie. */
async function signedInAs(email: string) {
  const password = `pw-${randomUUID()}`
  const id = randomUUID()
  const { password: hasher } = await auth.$context
  await db.insert(schema.user).values({ id, email, name: "Someone", emailVerified: true })
  await db.insert(schema.account).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hasher.hash(password) })
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
  assert.equal(response.status, 200, "the account can sign in")
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ")
}

test("a demo site has no sign-up, and a normal site still has one", async () => {
  const body = { name: "Someone", email: "not-an-email", password: "long-enough-password" }
  const on = await withSwitch("true", () => post("/sign-up/email", body))
  assert.equal(on.status, 403)
  assert.equal(((await on.json()) as { code: string }).code, "DEMO_SITE")
  const off = await withSwitch(undefined, () => post("/sign-up/email", body))
  assert.notEqual(off.status, 403, "the bad address is refused for its own reason")
})

test("the shared logins cannot ask for a new password", async () => {
  const asked = (email: string) => withSwitch("true", () => post("/request-password-reset", { email, redirectTo: `${env.WEB_URL}/reset-password` }))
  assert.equal((await asked(DEMO_USER_EMAIL)).status, 403)
  assert.notEqual((await asked("someone-else@example.com")).status, 403)
})

test("signed in as a shared login: sign-in works, changing the way in does not", async () => {
  const cookie = await signedInAs(DEMO_USER_EMAIL)
  const change = (path: string, body: unknown) => withSwitch("true", () => post(path, body, cookie))
  assert.equal((await change("/change-password", { currentPassword: "x", newPassword: "another-long-password" })).status, 403)
  assert.equal((await change("/delete-user", {})).status, 403)
  assert.equal((await change("/change-email", { newEmail: "new@example.com" })).status, 403)
})

test("signed in as anyone else, the same routes are not locked", async () => {
  const cookie = await signedInAs(`${randomUUID()}@example.com`)
  const response = await withSwitch("true", () => post("/change-password", { currentPassword: "wrong", newPassword: "another-long-password" }, cookie))
  assert.notEqual(response.status, 403)
})

test("which requests the demo switch blocks", async () => {
  await withSwitch("true", () => {
    assert.equal(demoBlocks("/sign-up/email", "anyone@example.com"), true)
    assert.equal(demoBlocks("/change-password", DEMO_USER_EMAIL), true)
    assert.equal(demoBlocks("/change-password", "anyone@example.com"), false)
    assert.equal(demoBlocks("/sign-in/email", DEMO_USER_EMAIL), false, "the shared logins must be able to sign in")
    assert.equal(demoBlocks("/get-session", DEMO_USER_EMAIL), false)
  })
  await withSwitch(undefined, () => {
    assert.equal(demoBlocks("/sign-up/email", "anyone@example.com"), false)
    assert.equal(demoBlocks("/change-password", DEMO_USER_EMAIL), false)
  })
})

test("no email goes to a shared login on a demo site, and everyone else is mailed", async () => {
  await withSwitch("true", () => {
    assert.equal(demoMuted(DEMO_USER_EMAIL), true)
    assert.equal(demoMuted("anyone@example.com"), false)
  })
  await withSwitch(undefined, () => assert.equal(demoMuted(DEMO_USER_EMAIL), false))
})
