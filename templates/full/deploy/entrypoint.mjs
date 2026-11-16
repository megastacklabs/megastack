/**
 * Every container starts here (see the CMD lines of the Dockerfile).
 *
 *   node deploy/entrypoint.mjs [--migrate] [--require=A,B] -- <command> [args...]
 *
 * In this order:
 * 1. --require=A,B   Refuses to start while one of these environment variables is missing, and NAMES it (never its
 *                    value). A container that starts half-configured fails later, at the first request that needs
 *                    the missing value; this fails at once, in the deploy log, where you are looking.
 * 2. --migrate       Applies the new database migrations (packages/db/drizzle) before the app starts, under a
 *                    Postgres advisory lock: when several containers start together, ONE applies them and the others
 *                    wait, then find nothing left to do. Only the api image passes this flag (it is the only image
 *                    that carries the migration files and the database driver).
 * 3. Runs the command, passes SIGTERM / SIGINT on to it (so `docker stop` is a clean shutdown) and exits with its code.
 *
 * Secrets are NOT loaded here. Your host (Docker, Dokploy, Coolify, Kubernetes, ...) puts them in the environment
 * before this runs.
 *
 * Plain JavaScript on purpose: it runs before anything is compiled, with Node alone.
 */
import { spawn } from "node:child_process"
import { constants } from "node:os"
import { fileURLToPath } from "node:url"

const MIGRATIONS = fileURLToPath(new URL("../packages/db/drizzle", import.meta.url))
// Any fixed number works; it only has to be the same in every container of this project.
const MIGRATION_LOCK = 7020928

const argv = process.argv.slice(2)
const separator = argv.indexOf("--")
if (separator === -1 || separator === argv.length - 1) {
  fail("usage: entrypoint.mjs [--migrate] [--require=A,B] -- <command> [args...]")
}
const flags = argv.slice(0, separator)
const [command, ...args] = argv.slice(separator + 1)

// --require may be given several times (the Dockerfile adds one per optional feature).
const required = flags
  .filter((flag) => flag.startsWith("--require="))
  .flatMap((flag) => flag.slice("--require=".length).split(","))
  .filter(Boolean)
const missing = required.filter((name) => !process.env[name])
if (missing.length) fail(`missing environment variables: ${missing.join(", ")}`)

if (flags.includes("--migrate")) await migrate()

run()

function fail(message) {
  console.error(`[entrypoint] ${message}`)
  process.exit(1)
}

async function migrate() {
  if (!process.env.DATABASE_URL) fail("missing environment variables: DATABASE_URL")
  // Imported here, not at the top: an image that never migrates (web, worker) does not need these packages.
  const { default: postgres } = await import("postgres")
  const { drizzle } = await import("drizzle-orm/postgres-js")
  const { migrate: apply } = await import("drizzle-orm/postgres-js/migrator")
  // ONE connection: the lock, the migration and the unlock must share a session.
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {}, connect_timeout: 10 })
  try {
    await sql`select pg_advisory_lock(${MIGRATION_LOCK})`
    await apply(drizzle(sql), { migrationsFolder: MIGRATIONS })
    const [{ count }] = await sql`select count(*)::int as count from drizzle.__drizzle_migrations`
    await sql`select pg_advisory_unlock(${MIGRATION_LOCK})`
    console.log(`[entrypoint] the database has ${count} migrations applied`)
  } catch (error) {
    // Closing the connection also releases the lock.
    await sql.end({ timeout: 1 }).catch(() => {})
    fail(`migration failed: ${error.message}`)
  }
  await sql.end()
}

function run() {
  const child = spawn(command, args, { stdio: "inherit" })
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => child.kill(signal))
  child.on("error", (error) => fail(`could not start ${command}: ${error.message}`))
  child.on("exit", (code, signal) => process.exit(code ?? 128 + (constants.signals[signal] ?? 0)))
}
