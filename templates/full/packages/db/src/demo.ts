import { randomUUID } from "node:crypto"
import { and, eq, inArray, like, lt, notInArray, or, sql } from "drizzle-orm"
import { DEMO_ACCOUNT_MINUTES, DEMO_LOGINS, DEMO_VISITOR_DOMAIN, demoResetAllowed } from "@workspace/contracts"
// @feature uploads
import { isDemoAccount } from "@workspace/contracts"
// @end
import { db } from "./client"
// @feature search
import { seedProducts } from "./sample-products"
// @end
import { account, session, user } from "./schema/auth"
import { todo } from "./schema/todo"
// @feature uploads
import { media } from "./schema/media"
// @end

/** What a reset keeps: the people and their passwords (the shared logins are put right below). */
const KEEP = `'user', 'session', 'account', 'verification'`

/** The lock's two halves, read from the same environment the database client uses. */
const environment = () => ({ demoSite: process.env.DEMO_SITE, databaseUrl: process.env.DATABASE_URL ?? "" })

/** Visitor accounts made longer ago than a demo sign-in works. */
const expired = () =>
  and(like(user.email, `%${DEMO_VISITOR_DOMAIN}`), lt(user.createdAt, new Date(Date.now() - DEMO_ACCOUNT_MINUTES * 60_000)))

/** Sign-ins that were removed. Better Auth keeps a copy in Redis, which the caller removes (`forgetSignIns`). */
export type SignedOut = { userId: string; token: string }[]

/**
 * Makes (or puts right) one demo account, a shared login or one made on request, with a password that is already hashed
 * (the API hashes it the way Better Auth does). Run it again and it replaces the password instead of adding an account.
 * Returns the account's id.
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
  return userId
}

/** Takes back accounts just made (their email could not be sent). By exact ids only. */
export async function removeDemoAccounts(ids: string[]) {
  if (ids.length) await db.delete(user).where(inArray(user.id, ids))
}

/**
 * Ends the sign-ins of visitor accounts whose time is up: signed out, and the password gone. The account itself goes at
 * the next reset, because its rows elsewhere (a paid order) may forbid deleting it now. Does nothing off a demo site.
 */
export async function endExpiredDemoAccounts(lock = environment()): Promise<SignedOut> {
  if (!demoResetAllowed(lock.demoSite, lock.databaseUrl)) return []
  const ids = db.select({ id: user.id }).from(user).where(expired())
  await db.delete(account).where(inArray(account.userId, ids))
  return db.delete(session).where(inArray(session.userId, ids)).returning({ userId: session.userId, token: session.token })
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
 * Accounts go too, except the shared logins and visitor accounts whose time is not up. Everybody is signed out. `after`
 * gets what went with the wipe: the sign-ins (also held in Redis) and the stored files of the demo accounts' photos,
 * each named exactly. It runs before this returns, and is where the sample data is put back.
 *
 * ponytail: a picture still being resized at the instant of the wipe can leave a copy in storage.
 * ponytail: the wipe is one transaction, the seed is not: if it fails the demo stays empty until the next reset.
 */
export async function resetDemo(
  after: (gone: { signedOut: SignedOut; files: string[] }) => Promise<unknown> = seedDemo,
  lock = environment()
): Promise<boolean> {
  if (!demoResetAllowed(lock.demoSite, lock.databaseUrl)) return false

  const gone = await db.transaction(async (tx) => {
    const files: string[] = []
    // @feature uploads
    // before the wipe empties the table; only the demo accounts' photos, so a sample seller's files stay
    const photos = await tx
      .select({ id: media.id, originalKey: media.originalKey, sizes: media.sizes, email: user.email })
      .from(media)
      .innerJoin(user, eq(media.userId, user.id))
    for (const photo of photos.filter((photo) => isDemoAccount(photo.email)))
      files.push(photo.originalKey, ...(photo.sizes ?? []).map((width) => `images/${photo.id}/w${width}.webp`))
    // @end
    const tables = await tx.execute<{ name: string }>(
      sql.raw(`select quote_ident(tablename) as name from pg_tables where schemaname = 'public' and tablename not in (${KEEP})`)
    )
    if (tables.length) await tx.execute(sql.raw(`truncate ${tables.map((table) => table.name).join(", ")} restart identity`))
    const signedOut = await tx.delete(session).returning({ userId: session.userId, token: session.token })
    await tx.delete(user).where(
      and(notInArray(user.email, DEMO_LOGINS.map((login) => login.email)), or(sql`${user.email} not like ${"%" + DEMO_VISITOR_DOMAIN}`, expired()))
    )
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
    return { signedOut, files }
  })

  await after(gone)
  return true
}
