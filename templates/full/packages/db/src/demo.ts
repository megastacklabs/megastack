import { randomUUID } from "node:crypto"
import { and, eq, notInArray, sql } from "drizzle-orm"
import { DEMO_LOGINS, demoResetAllowed } from "@workspace/contracts"
import { db } from "./client"
// @feature search
import { seedProducts } from "./sample-products"
// @end
import { account, session, user } from "./schema/auth"
import { todo } from "./schema/todo"

/** What a reset keeps: the people and their passwords (the shared logins are put right below). */
const KEEP = `'user', 'session', 'account', 'verification'`

/**
 * Makes (or puts right) one shared login, with a password that is already hashed (the API hashes it the way Better Auth
 * does: `pnpm --filter @workspace/api demo-logins`). Run it again and it replaces the password instead of adding an account.
 */
export async function saveDemoLogin(login: (typeof DEMO_LOGINS)[number], passwordHash: string) {
  const fields = {
    name: login.name,
    emailVerified: true,
    // @feature roles
    role: login.role,
    // @end
  }
  const [row] = await db
    .insert(user)
    .values({ id: randomUUID(), email: login.email, ...fields })
    .onConflictDoUpdate({ target: user.email, set: fields })
    .returning({ id: user.id })
  const userId = row!.id
  await db.delete(account).where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
  await db.insert(account).values({ id: randomUUID(), accountId: userId, providerId: "credential", userId, password: passwordHash })
}

/** What the demo shows after a reset: a few todos for the demo user, and the sample products. */
export async function seedDemo() {
  const [demoUser] = await db.select({ id: user.id }).from(user).where(eq(user.email, DEMO_LOGINS[0]!.email))
  if (demoUser) {
    await db.insert(todo).values(
      ["Buy milk and bread", "Call the dentist", "Read the README", "Try the search box"].map((title, i) => ({ userId: demoUser.id, title, done: i === 2 }))
    )
  }
  // @feature search
  await seedProducts()
  // @end
}

/**
 * The demo site's hourly reset: everything a visitor made goes, the sample data comes back. Does NOTHING (returns false)
 * unless both locks are open: `DEMO_SITE=true` and a database whose name ends with `_demo`. The lock is read from the
 * same environment the database client uses, so a caller cannot hand it a different one. Every table not named in
 * `KEEP` is emptied, so a table added later is wiped without anyone remembering it.
 *
 * ponytail: the wipe is one transaction, the seed is not: if it fails the demo stays empty until the next reset.
 */
export async function resetDemo(
  seed: () => Promise<unknown> = seedDemo,
  lock = { demoSite: process.env.DEMO_SITE, databaseUrl: process.env.DATABASE_URL ?? "" }
): Promise<boolean> {
  if (!demoResetAllowed(lock.demoSite, lock.databaseUrl)) return false

  await db.transaction(async (tx) => {
    const tables = await tx.execute<{ name: string }>(
      sql.raw(`select quote_ident(tablename) as name from pg_tables where schemaname = 'public' and tablename not in (${KEEP})`)
    )
    if (tables.length) await tx.execute(sql.raw(`truncate ${tables.map((table) => table.name).join(", ")} restart identity`))
    await tx.delete(session)
    await tx.delete(user).where(notInArray(user.email, DEMO_LOGINS.map((login) => login.email)))
    for (const login of DEMO_LOGINS)
      await tx
        .update(user)
        .set({
          name: login.name,
          emailVerified: true,
          // @feature roles
          role: login.role,
          banned: false,
          banReason: null,
          banExpires: null,
          // @end
        })
        .where(eq(user.email, login.email))
  })

  await seed()
  return true
}
