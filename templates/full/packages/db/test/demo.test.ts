import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { eq, inArray, like, sql } from "drizzle-orm"
import { DEMO_ACCOUNT_MINUTES, DEMO_LOGINS, DEMO_USER_EMAIL, DEMO_VISITOR_DOMAIN } from "@workspace/contracts"
// @feature roles
import { DEMO_ADMIN_EMAIL } from "@workspace/contracts"
// @end
import { db } from "../src/client"
import { account, session, user } from "../src/schema/auth"
import { todo } from "../src/schema/todo"
// @feature search
import { product } from "../src/schema/product"
// @end
// @feature uploads
import { media } from "../src/schema/media"
// @end
import { endExpiredDemoAccounts, resetDemo, saveDemoLogin, seedDemo, type SignedOut } from "../src/demo"
import { makeUser } from "./helpers"

/** The two locks, open. The reset empties the database this process is connected to (the test one); the lock only says "yes". */
const open = { demoSite: "true", databaseUrl: "postgresql://postgres:postgres@127.0.0.1:5432/shop_demo" }
const nothing = async () => {}

/** The shared logins as `pnpm demo-logins` makes them: a confirmed account with a password. */
async function makeLogins() {
  for (const login of DEMO_LOGINS) await saveDemoLogin(login, "not-a-real-hash")
}

const emails = async () => (await db.select({ email: user.email }).from(user).orderBy(user.email)).map((row) => row.email)
const todosOf = (userId: string) => db.select().from(todo).where(eq(todo.userId, userId))

test("it does nothing without the switch", async () => {
  const visitor = await makeUser()
  let seeded = false
  const done = await resetDemo(async () => void (seeded = true), { ...open, demoSite: "false" })
  assert.equal(done, false)
  assert.equal(seeded, false)
  assert.equal((await db.select().from(user).where(eq(user.id, visitor))).length, 1, "the visitor is still there")
})

test("it does nothing on a database that is not a demo one", async () => {
  const visitor = await makeUser()
  const done = await resetDemo(nothing, { ...open, databaseUrl: "postgresql://postgres:postgres@127.0.0.1:5432/shop" })
  assert.equal(done, false)
  assert.equal((await db.select().from(user).where(eq(user.id, visitor))).length, 1)
})

test("saving a shared login makes it with the password it is given, and only once", async () => {
  const login = DEMO_LOGINS[0]!
  await saveDemoLogin(login, "hash-one")
  await saveDemoLogin(login, "hash-two")
  const [row, ...more] = await db.select().from(user).where(eq(user.email, login.email))
  assert.equal(more.length, 0, "one account, not two")
  assert.equal(row!.emailVerified, true)
  const passwords = await db.select().from(account).where(eq(account.userId, row!.id))
  assert.deepEqual(passwords.map((p) => [p.providerId, p.password]), [["credential", "hash-two"]])
})

test("it removes what visitors made and keeps the shared logins, put right", async () => {
  await makeLogins()
  const visitor = await makeUser("Visitor")
  // one signed in as a visitor, one signed in as the shared login: both end up signed out
  const [demoUser0] = await db.select({ id: user.id }).from(user).where(eq(user.email, DEMO_USER_EMAIL))
  for (const userId of [visitor, demoUser0!.id])
    await db.insert(session).values({ id: randomUUID(), token: randomUUID(), userId, expiresAt: new Date(Date.now() + 3_600_000) })
  await createTodoFor(visitor, "A visitor's todo")
  // a tester changed a shared login
  await db.update(user).set({ name: "Hacked name", emailVerified: false }).where(eq(user.email, DEMO_USER_EMAIL))
  // @feature roles
  await db.update(user).set({ role: "user", banned: true, banReason: "test" }).where(eq(user.email, DEMO_ADMIN_EMAIL))
  // @end

  assert.equal(await resetDemo(nothing, open), true)

  assert.deepEqual(
    await emails(),
    [
      // @feature roles
      DEMO_ADMIN_EMAIL,
      // @end
      DEMO_USER_EMAIL,
    ].sort()
  )
  const [demoUser] = await db.select().from(user).where(eq(user.email, DEMO_USER_EMAIL))
  assert.equal(demoUser!.name, "Demo user")
  assert.equal(demoUser!.emailVerified, true)
  // @feature roles
  const [demoAdmin] = await db.select().from(user).where(eq(user.email, DEMO_ADMIN_EMAIL))
  assert.deepEqual([demoAdmin!.role, demoAdmin!.banned, demoAdmin!.banReason], ["admin", false, null], "the admin is an admin again")
  // @end
  const passwords = await db.select().from(account).where(inArray(account.userId, (await db.select({ id: user.id }).from(user)).map((row) => row.id)))
  assert.ok(passwords.length >= 1 && passwords.every((row) => row.password), "the logins still have their passwords")
  assert.equal((await db.select().from(session)).length, 0, "nobody stays signed in")
  assert.equal((await db.select().from(todo)).length, 0, "the visitor's todo is gone")
})

test("the sample data comes back after the wipe, and never twice", async () => {
  await makeLogins()
  const seed = async () => {
    const [demoUser] = await db.select({ id: user.id }).from(user).where(eq(user.email, DEMO_USER_EMAIL))
    await createTodoFor(demoUser!.id, "A sample todo")
  }
  await resetDemo(seed, open)
  await resetDemo(seed, open)
  const [demoUser] = await db.select({ id: user.id }).from(user).where(eq(user.email, DEMO_USER_EMAIL))
  assert.deepEqual((await todosOf(demoUser!.id)).map((row) => row.title), ["A sample todo"])
})

test("a table added later is emptied too, without anyone adding it to a list", async () => {
  await db.execute(sql`create table demo_scratch (id serial primary key, note text)`)
  try {
    await db.execute(sql`insert into demo_scratch (note) values ('left by a visitor')`)
    await resetDemo(nothing, open)
    assert.equal((await db.execute(sql`select 1 from demo_scratch`)).length, 0)
  } finally {
    await db.execute(sql`drop table demo_scratch`)
  }
})

test("the real sample data: todos for the demo user, and the sample products with search", async () => {
  await makeLogins()
  assert.equal(await resetDemo(seedDemo, open), true)
  const [demoUser] = await db.select({ id: user.id }).from(user).where(eq(user.email, DEMO_USER_EMAIL))
  assert.ok((await todosOf(demoUser!.id)).length >= 3, "the demo user has todos to look at")
  // @feature search
  assert.ok((await db.select().from(product)).length >= 16, "the sample products are there")
  // @end
  await resetDemo(nothing, open) // so that the search test, which uses the same product codes, starts empty
})

/** A visitor's account made `minutes` ago, signed in. */
async function visitorAccount(tag: string, minutes: number) {
  const id = await saveDemoLogin({ email: `user-${tag}${DEMO_VISITOR_DOMAIN}`, name: "Demo visitor", role: "user" }, "not-a-real-hash")
  await db.update(user).set({ createdAt: new Date(Date.now() - minutes * 60_000) }).where(eq(user.id, id))
  await db.insert(session).values({ id: randomUUID(), token: `token-${tag}`, userId: id, expiresAt: new Date(Date.now() + 3_600_000) })
  return id
}
const passwordsOf = async (userId: string) => (await db.select().from(account).where(eq(account.userId, userId))).length

test("a visitor's sign-in ends after its time, not before, and only on a demo site", async () => {
  const old = await visitorAccount("old", DEMO_ACCOUNT_MINUTES + 1)
  const young = await visitorAccount("young", DEMO_ACCOUNT_MINUTES - 1)
  assert.deepEqual(await endExpiredDemoAccounts({ ...open, demoSite: "false" }), [])
  assert.equal(await passwordsOf(old), 1)

  assert.deepEqual(await endExpiredDemoAccounts(open), [{ userId: old, token: "token-old" }])
  assert.equal(await passwordsOf(old), 0, "no way back in")
  assert.equal(await passwordsOf(young), 1)

  let signedOut: SignedOut = []
  await resetDemo(async (gone) => void (signedOut = gone.signedOut), open)
  const left = await emails()
  assert.ok(left.includes(`user-young${DEMO_VISITOR_DOMAIN}`), "time left: the account stays")
  assert.ok(!left.includes(`user-old${DEMO_VISITOR_DOMAIN}`), "time up: the account goes")
  assert.ok(signedOut.some((gone) => gone.userId === young && gone.token === "token-young"), "the caller is told who was signed out")
})

// @feature uploads
test("the reset names the stored files of the demo accounts' photos, and nobody else's", async () => {
  const mine = await visitorAccount("photo", 1)
  const seller = await makeUser("Sample seller")
  const photo = async (userId: string, originalKey: string) =>
    (await db.insert(media).values({ userId, name: "p.jpg", originalKey, status: "ready", sizes: [160, 400] }).returning({ id: media.id }))[0]!.id
  const id = await photo(mine, "uploads/a/original")
  await photo(seller, "uploads/b/original")
  let files: string[] = []
  await resetDemo(async (gone) => void (files = gone.files), open)
  assert.deepEqual(files.sort(), [`images/${id}/w160.webp`, `images/${id}/w400.webp`, "uploads/a/original"])
})
// @end

test("it leaves the database empty for the next file", async () => {
  await db.delete(user).where(like(user.email, `%${DEMO_VISITOR_DOMAIN}`))
  await resetDemo(nothing, open)
  assert.equal((await db.select().from(todo)).length, 0)
})

async function createTodoFor(userId: string, title: string) {
  await db.insert(todo).values({ userId, title })
}
