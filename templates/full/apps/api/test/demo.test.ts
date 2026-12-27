import test, { after } from "node:test"
import assert from "node:assert/strict"
import { randomInt, randomUUID } from "node:crypto"
import { DEMO_ACCOUNT_MINUTES, DEMO_USER_EMAIL } from "@workspace/contracts"
import { db, schema } from "@workspace/db"
import { endExpiredDemoAccounts, resetDemo } from "@workspace/db/demo"
import { forgetSignIns } from "@workspace/queue/demo"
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
  // other people use this login too: their sessions are not this visitor's to see or end
  assert.equal((await change("/revoke-sessions", {})).status, 403)
  const list = await withSwitch("true", () => app.request("/api/auth/list-sessions", { headers: { cookie } }, connection()))
  assert.equal(list.status, 403)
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

// @feature roles
test("a demo admin changes roles and bans on their own visit only, and nothing else", async () => {
  await withSwitch("true", () => {
    const admin = "admin-aaaa@visitor.example.com"
    assert.equal(demoBlocks("/admin/list-users", undefined, admin), false)
    assert.equal(demoBlocks("/admin/set-role", "user-aaaa@visitor.example.com", admin), false)
    assert.equal(demoBlocks("/admin/ban-user", "user-bbbb@visitor.example.com", admin), true, "another visitor")
    assert.equal(demoBlocks("/admin/ban-user", "owner@example.com", admin), true, "somebody who is not a visitor")
    assert.equal(demoBlocks("/admin/ban-user", DEMO_USER_EMAIL, admin), true, "a shared login")
    assert.equal(demoBlocks("/admin/create-user", undefined, admin), true)
    assert.equal(demoBlocks("/admin/set-user-password", "user-aaaa@visitor.example.com", admin), true)
  })
})
// @end

/** The text of the newest email to `to`, from Mailpit (compose.yaml). */
async function mailTo(to: string) {
  const found = (await (await fetch(`http://127.0.0.1:8025/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()) as { messages: { ID: string }[] }
  assert.ok(found.messages[0], `an email for ${to}`)
  return ((await (await fetch(`http://127.0.0.1:8025/api/v1/message/${found.messages[0].ID}`)).json()) as { Text: string }).Text
}

test("a visitor asks for a sign-in, gets it by email, and it works until its time is up", async () => {
  await redis.del("demo-account:all")
  const asker = `${randomUUID()}@example.com`
  const ask = (value: "true" | undefined) =>
    withSwitch(value, () =>
      app.request("/api/v1/demo/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: asker, locale: "en" }) }, connection())
    )
  assert.equal((await ask(undefined)).status, 404, "not on a normal site")
  assert.equal((await ask("true")).status, 200)

  const text = await mailTo(asker)
  const email = /user-[0-9a-f]+@visitor\.example\.com/.exec(text)![0]
  const password = /Password: (\S+)/.exec(text)![1]!
  const signIn = () => withSwitch("true", () => post("/sign-in/email", { email, password }))
  const signedIn = await signIn()
  assert.equal(signedIn.status, 200)
  const cookie = signedIn.headers.getSetCookie().map((part) => part.split(";")[0]).join("; ")
  const who = () => auth.api.getSession({ headers: new Headers({ cookie }) })
  assert.ok(await who())
  const everyone = await db.select({ email: schema.user.email }).from(schema.user)
  assert.ok(!everyone.some((row) => row.email === asker), "the visitor's own address is not stored")

  // its time runs out
  await db.update(schema.user).set({ createdAt: new Date(Date.now() - (DEMO_ACCOUNT_MINUTES + 1) * 60_000) })
  await forgetSignIns(redis, await endExpiredDemoAccounts({ demoSite: "true", databaseUrl: "postgresql://x:x@localhost/x_demo" }))
  assert.equal(await who(), null, "signed out")
  assert.equal((await signIn()).status, 401, "the password no longer works")

  // three a day for one address, and this was the first
  assert.equal((await ask("true")).status, 200)
  assert.equal((await ask("true")).status, 200)
  assert.equal((await ask("true")).status, 429)
})

test("after the reset, a removed account is not signed in any more", async () => {
  const cookie = await signedInAs(`${randomUUID()}@example.com`)
  const who = () => auth.api.getSession({ headers: new Headers({ cookie }) })
  assert.ok(await who())
  await resetDemo((gone) => forgetSignIns(redis, gone.signedOut), { demoSite: "true", databaseUrl: "postgresql://x:x@localhost/x_demo" })
  assert.equal(await who(), null)
})

test("no email goes to a shared login on a demo site, and everyone else is mailed", async () => {
  await withSwitch("true", () => {
    assert.equal(demoMuted(DEMO_USER_EMAIL), true)
    assert.equal(demoMuted("anyone@example.com"), false)
  })
  await withSwitch(undefined, () => assert.equal(demoMuted(DEMO_USER_EMAIL), false))
})
