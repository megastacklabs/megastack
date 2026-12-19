import { DEMO_LOGINS, DEMO_USER_EMAIL, MIN_PASSWORD, demoResetAllowed } from "@workspace/contracts"
// @feature roles
import { DEMO_ADMIN_EMAIL } from "@workspace/contracts"
// @end
import { db } from "@workspace/db"
import { saveDemoLogin } from "@workspace/db/demo"
import { auth } from "./lib/auth"
import { redis } from "./lib/redis"

/**
 * Makes (or puts right) the demo site's shared logins, with the passwords from the server's settings:
 *   DEMO_USER_PASSWORD=... DEMO_ADMIN_PASSWORD=... pnpm --filter @workspace/api demo-logins
 * Refuses unless this is a demo site (DEMO_SITE=true and a database ending in `_demo`): it makes accounts with a password
 * somebody else chose. A login whose password is missing or too short is left alone. The hourly reset keeps both.
 */
const passwords: Record<string, string | undefined> = {
  [DEMO_USER_EMAIL]: process.env.DEMO_USER_PASSWORD,
  // @feature roles
  [DEMO_ADMIN_EMAIL]: process.env.DEMO_ADMIN_PASSWORD,
  // @end
}

if (!demoResetAllowed(process.env.DEMO_SITE, process.env.DATABASE_URL ?? "")) {
  console.error("Not a demo site: DEMO_SITE must be true and the database's name must end with _demo. Nothing was made.")
  process.exitCode = 1
} else {
  const { password: hasher } = await auth.$context
  for (const login of DEMO_LOGINS) {
    const password = passwords[login.email]
    if (!password || password.length < MIN_PASSWORD) {
      console.log(`${login.email}: its password setting is missing or shorter than ${MIN_PASSWORD} characters, left as it is`)
      continue
    }
    await saveDemoLogin(login, await hasher.hash(password))
    console.log(`${login.email}: ready`)
  }
}
// not process.exit(): on Windows Node crashes when made to quit while a connection is still closing
redis.disconnect()
await db.$client.end()
