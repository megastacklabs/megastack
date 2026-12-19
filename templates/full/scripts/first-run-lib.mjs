// The small checks `pnpm first-run` relies on. They are here, apart from the script, so a test can run them
// without Docker (scripts/first-run.test.mjs).
import { randomBytes } from "node:crypto"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

/** Is this database on THIS computer? first-run starts Docker and applies migrations: never to somebody else's database. */
export function isLocalDatabase(url) {
  try {
    // the host is what URL says it is: "localhost" in a password, a path or the start of another name does not count
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)
  } catch {
    return false
  }
}

/** A new `.env` from `.env.example`: the sign-in secret is replaced by a random one, unless somebody already chose one. */
export function freshEnv(example) {
  return example.replace(/^BETTER_AUTH_SECRET=change-me.*$/m, () => `BETTER_AUTH_SECRET=${randomBytes(32).toString("hex")}`)
}

/** One setting out of a `.env` text (the last one wins, as in Node's own `--env-file`). Comments are not settings. */
export function readEnv(text, key) {
  let found
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
    if (match?.[1] !== key) continue
    found = match[2].replace(/^(["'])(.*)\1$/, "$2")
  }
  return found
}

/**
 * Has a migration that CREATES the tables been written yet (`pnpm db:generate`)? A journal is not proof: with search a new
 * project already has one, for a first migration that only turns `pg_trgm` on.
 */
export const hasMigrations = (folder) =>
  existsSync(folder) &&
  readdirSync(folder).some((file) => file.endsWith(".sql") && /create\s+table/i.test(readFileSync(path.join(folder, file), "utf8")))

// For each port the local services use (see compose.yaml): the Docker setting that moves it, and the address in .env that must follow
const PORTS = {
  5432: ["POSTGRES_PORT", "DATABASE_URL"],
  6379: ["REDIS_PORT", "REDIS_URL"],
  1025: ["MAILPIT_SMTP_PORT", "SMTP_PORT"],
  8025: ["MAILPIT_UI_PORT", null], // the mail screen is opened in a browser: no address in .env
  9000: ["S3_PORT", "S3_ENDPOINT and MEDIA_BASE_URL"],
  9001: ["S3_CONSOLE_PORT", null],
}

/** What Docker says when a port is taken, as a plain answer. null when the error is about something else. */
export function portHint(output) {
  if (!/port is already allocated|ports are not available|address already in use|Only one usage of each socket address/i.test(output)) return null
  const found = /(?:Bind for|listen tcp\d?)\s+[\w.:\[\]]*?:(\d+)|exposing port \w+ [\d.]+:(\d+)/i.exec(output)
  const port = found?.[1] ?? found?.[2]
  const [setting, address] = (port && PORTS[port]) || []
  return setting
    ? `Port ${port} is taken by another program (often another project's Docker). Stop it, or move this one: put ${setting}=1${port} in .env (docker compose reads it)${address ? ` and use the same port in ${address}` : ""}.`
    : `A port${port ? ` (${port})` : ""} is taken by another program (often another project's Docker). Stop it, then run this again.`
}

/** `nodeAtLeast("26.5.0", ">=24")`. Only the `>=N` rule package.json uses; no rule means no check. */
export function nodeAtLeast(version, rule) {
  const wanted = /^>=\s*(\d+)/.exec(rule ?? "")?.[1]
  return wanted === undefined || Number(version.split(".")[0]) >= Number(wanted)
}
