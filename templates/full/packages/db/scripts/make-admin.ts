// @feature roles
import { eq } from "drizzle-orm"
import { db } from "../src/client"
import { user } from "../src/schema/auth"

/**
 * The first admin: sign up in the app, then
 *   pnpm --filter @workspace/db make-admin you@example.com
 */
const email = process.argv[2]?.trim().toLowerCase()
if (!email) {
  console.error("Usage: pnpm --filter @workspace/db make-admin <email>")
  process.exit(1)
}

const rows = await db.update(user).set({ role: "admin" }).where(eq(user.email, email)).returning({ id: user.id })
if (rows.length === 0) {
  console.error(`No account with the address ${email}. Sign up first.`)
  process.exit(1)
}
console.log(`${email} is now an admin.`)
process.exit(0)
// @end
