import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"

/**
 * For test runners only: drops and rebuilds `<your database><suffix>` from the migrations, and returns its address.
 * The suffix must end in `_test`, so this can never drop a database with your data in it.
 */
export async function freshDatabase(base: string, suffix: `${string}_test`): Promise<string> {
  const migrationsFolder = fileURLToPath(new URL("../drizzle", import.meta.url))
  if (!existsSync(migrationsFolder)) throw new Error("There are no migrations yet: run `pnpm db:generate` first.")

  const url = new URL(base)
  const name = `${url.pathname.slice(1)}${suffix}`

  const server = postgres(url.href, { max: 1, onnotice: () => {} })
  await server.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
  await server.unsafe(`CREATE DATABASE "${name}"`)
  await server.end()

  url.pathname = `/${name}`
  const fresh = postgres(url.href, { max: 1, onnotice: () => {} })
  await migrate(drizzle(fresh), { migrationsFolder })
  await fresh.end()
  return url.href
}
