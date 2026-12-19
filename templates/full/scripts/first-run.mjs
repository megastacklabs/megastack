/**
 * `pnpm first-run`: get this project running on THIS computer, in one command. Safe to run again.
 *
 *   1. makes `.env` from `.env.example` if there is none (with a new secret for sign-in); never changes an existing one
 *   2. checks that Docker is there and running
 *   3. starts the local services from compose.yaml (Postgres, Redis, a fake mail server)
 *   4. writes the first migration if there is none yet (`pnpm db:generate`), then applies migrations (`pnpm db:migrate`)
 *
 * It only works with a database on this computer: when DATABASE_URL points anywhere else it stops before doing anything.
 * Missing packages (a fresh clone) need no step here: pnpm installs them before it runs any script.
 * The checks it relies on are in first-run-lib.mjs (tested without Docker).
 */
import { spawn } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { freshEnv, hasMigrations, isLocalDatabase, nodeAtLeast, portHint, readEnv } from "./first-run-lib.mjs"

process.chdir(fileURLToPath(new URL("..", import.meta.url)))

/** Runs a command and waits. `quiet` hides its output; otherwise it is shown, and what it wrote to stderr comes back too. */
const run = (command, { quiet = false } = {}) =>
  new Promise((resolve) => {
    const child = spawn(command, { shell: true, stdio: quiet ? "ignore" : ["inherit", "inherit", "pipe"] })
    let stderr = ""
    child.stderr?.on("data", (chunk) => {
      process.stderr.write(chunk)
      stderr += chunk
    })
    child.on("error", () => resolve({ code: 1, stderr }))
    child.on("close", (code) => resolve({ code: code ?? 1, stderr }))
  })

const step = (text) => console.log(`\n→ ${text}`)

function stop(message) {
  console.error(`\n✖ ${message}`)
  process.exitCode = 1
}

async function main() {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8"))

  step("The settings file (.env)")
  if (existsSync(".env")) {
    console.log(".env is already there. Left as it is.")
  } else if (existsSync(".env.example")) {
    writeFileSync(".env", freshEnv(readFileSync(".env.example", "utf8")))
    console.log("Made .env from .env.example, with a new secret for sign-in.")
  } else {
    return stop("There is no .env and no .env.example here. Is this the project's own folder?")
  }

  // The database address is read first: this command starts services and changes tables, only ever on this computer.
  const url = process.env.DATABASE_URL ?? readEnv(readFileSync(".env", "utf8"), "DATABASE_URL")
  if (!isLocalDatabase(url)) {
    let host = "(none)"
    try {
      host = new URL(url ?? "").hostname
    } catch {}
    return stop(`DATABASE_URL points to ${host}, which is not on this computer. This command only sets up a local database, so nothing was started or changed. For another database, apply the migrations yourself: pnpm db:migrate`)
  }

  step("Your tools")
  if (!nodeAtLeast(process.versions.node, packageJson.engines?.node))
    return stop(`This project needs Node ${packageJson.engines.node}; you have ${process.versions.node}. Install a newer one from https://nodejs.org and open a new terminal.`)
  if ((await run("docker --version", { quiet: true })).code)
    return stop("Docker is not installed. Install Docker Desktop from https://docs.docker.com/get-started/get-docker/, start it, then run `pnpm first-run` again.")
  if ((await run("docker info", { quiet: true })).code)
    return stop("Docker is installed but not running. Start Docker Desktop, wait until it says it is running, then run `pnpm first-run` again.")
  console.log(`Node ${process.versions.node} and Docker are fine.`)

  step("Starting the local services (Postgres, Redis, a fake mail server)")
  // Postgres and Redis are waited for. The rest (the mail server, storage) is only started: a one-off job there exits by design.
  for (const command of ["docker compose up -d --wait postgres redis", "docker compose up -d"]) {
    const { code, stderr } = await run(command)
    if (code) return stop(portHint(stderr) ?? "Docker could not start the services. The message above says why.")
  }

  step("The database tables")
  if (!hasMigrations("packages/db/drizzle")) {
    console.log("No migration creates the tables yet: writing the first one from packages/db/src/schema. Commit packages/db/drizzle.")
    if ((await run("pnpm db:generate")).code) return stop("pnpm db:generate failed. The message above says why.")
  }
  if ((await run("pnpm db:migrate")).code) return stop("pnpm db:migrate failed. The message above says why.")

  console.log(`
✔ Ready. Start everything with:  pnpm dev

  The web app   http://localhost:3000
  The API       http://localhost:3001
  Every email   http://localhost:8025   (the fake mail server)

  Sign up at /signup; the confirmation email appears in that mail server.`)
  // @feature roles
  console.log("  Make yourself an admin after signing up:  pnpm --filter @workspace/db make-admin you@example.com")
  // @end
  // @feature search
  console.log("  Load the sample products to try the search:  pnpm --filter @workspace/db seed-products")
  // @end
}

await main()
