import { randomUUID } from "node:crypto"
import { after } from "node:test"
import { db } from "../src/client"
import { user } from "../src/schema/auth"

// `pnpm test` (test/run.ts) points the tests at `<database>_test`. A test file run any other way writes into your data.
if (!new URL(process.env.DATABASE_URL!).pathname.endsWith("_test")) throw new Error("Run the database tests with `pnpm test`: this is not the test database")

// left open, the test run would never end
after(() => db.$client.end())

/** A new account that nobody else is using: every test makes its own, so tests never see each other's rows. */
export async function makeUser(name = "Test person") {
  const id = randomUUID()
  await db.insert(user).values({ id, name, email: `${id}@example.com`, emailVerified: true })
  return id
}
