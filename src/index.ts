#!/usr/bin/env node
import { execSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { parseArgs } from "node:util"
import * as p from "@clack/prompts"
import { MANIFEST, type FeatureName } from "./manifest.ts"
import { strip } from "./strip.ts"

const TEMPLATE = path.join(import.meta.dirname, "../templates/full")
const ALL = Object.keys(MANIFEST) as FeatureName[]
/** A feature with nothing in its manifest entry is not built yet: never offered, always stripped. */
const OFFERED = ALL.filter((f) => MANIFEST[f].paths.length > 0)
const NEVER_COPIED = new Set(["node_modules", ".next", ".turbo", ".expo", "dist", ".env", ".gitignore", "next-env.d.ts"])
/** Made on this computer, not part of the template: migrations, and the native projects `expo run:ios/android` builds. */
const NEVER_COPIED_PATHS = new Set(
  ["packages/db/drizzle", "apps/mobile/ios", "apps/mobile/android"].map((rel) => path.join(...rel.split("/"))),
)
const NAME = /^[a-z0-9][a-z0-9-]*$/

/** iyzico's sandbox keys, for the new project's `.env` and nowhere else. */
type Keys = { apiKey: string; secretKey: string } | null
const SANDBOX = "sandbox-"
const notSandbox = (name: string) => `${name} does not start with "${SANDBOX}": only iyzico SANDBOX keys go into a new project (a live key never does)`

/** The keys from the environment, for the no-questions mode. Never a command-line flag (those stay in the shell history). Messages name the variable, never its value. */
function keysFromEnvironment(env: Record<string, string | undefined> = process.env): Keys {
  const apiKey = env.IYZICO_API_KEY?.trim()
  const secretKey = env.IYZICO_SECRET_KEY?.trim()
  if (!apiKey && !secretKey) return null
  if (!apiKey || !secretKey) throw new Error("IYZICO_API_KEY and IYZICO_SECRET_KEY must both be set, or neither")
  if (!apiKey.startsWith(SANDBOX)) throw new Error(notSandbox("IYZICO_API_KEY"))
  if (!secretKey.startsWith(SANDBOX)) throw new Error(notSandbox("IYZICO_SECRET_KEY"))
  return { apiKey, secretKey }
}

function generate(dir: string, name: string, scope: string, on: ReadonlySet<FeatureName>, keys: Keys = null) {
  fs.cpSync(TEMPLATE, dir, {
    recursive: true,
    filter: (src) =>
      !NEVER_COPIED.has(path.basename(src)) &&
      !src.endsWith(".tsbuildinfo") &&
      !NEVER_COPIED_PATHS.has(path.relative(TEMPLATE, src)),
  })
  const at = (rel: string) => path.join(dir, rel)
  const off = ALL.filter((f) => !on.has(f)).map((f) => MANIFEST[f])

  // 1. JSON keys (first: a later step may delete the whole file). A key leaves when EVERY feature that lists it is off:
  //    two features may need the same one (demo and payment both need @workspace/contracts in the db package).
  const parts = (key: string | string[]) => (typeof key === "string" ? key.split(".") : [...key])
  const id = (listed: string, key: string | string[]) => `${listed}\0${JSON.stringify(parts(key))}`
  const kept = new Set(ALL.filter((f) => on.has(f)).flatMap((f) => Object.entries(MANIFEST[f].json ?? {}).flatMap(([listed, keys]) => keys.map((key) => id(listed, key)))))
  const leaving = new Map<string, Map<string, string | string[]>>()
  for (const entry of off)
    for (const [listed, keys] of Object.entries(entry.json ?? {}))
      for (const key of keys) if (!kept.has(id(listed, key))) (leaving.get(listed) ?? leaving.set(listed, new Map()).get(listed)!).set(id(listed, key), key)
  for (const [listed, keys] of leaving) {
    // a feature's words leave EVERY language: the entry for en.json is applied to each file in its folder
    const files = listed.endsWith("messages/en.json")
      ? fs.readdirSync(path.dirname(at(listed))).filter((f) => f.endsWith(".json")).map((f) => path.posix.join(path.posix.dirname(listed), f))
      : [listed]
    for (const file of files) {
      const data = JSON.parse(fs.readFileSync(at(file), "utf8"))
      for (const key of keys.values()) {
        const route = parts(key)
        const last = route.pop()!
        const parent = route.reduce((o, k) => o?.[k], data)
        if (!parent || !(last in parent)) throw new Error(`manifest: ${file} has no key ${route.concat(last).join(" > ")}`)
        delete parent[last]
      }
      fs.writeFileSync(at(file), JSON.stringify(data, null, 2) + "\n")
    }
  }
  // 2. whole files and folders (checked before anything is deleted, so a stale manifest entry is caught)
  //    A file two features need (the Empty component) goes only when EVERY feature that lists it is off.
  const paths = off.flatMap((entry) => entry.paths)
  for (const rel of paths) if (!fs.existsSync(at(rel))) throw new Error(`manifest: ${rel} is not in the template`)
  const needed = new Set(ALL.filter((f) => on.has(f)).flatMap((f) => MANIFEST[f].paths))
  for (const rel of paths) if (!needed.has(rel)) fs.rmSync(at(rel), { recursive: true, force: true })
  // 3. folder contents moved up
  for (const [from, to] of off.flatMap((entry) => entry.moves ?? [])) {
    for (const child of fs.readdirSync(at(from))) fs.renameSync(path.join(at(from), child), path.join(at(to), child))
    fs.rmdirSync(at(from))
  }
  for (const f of on) for (const [from, to] of MANIFEST[f].installs ?? []) fs.renameSync(at(from), at(to))
  // 4. markers and placeholders, in every file
  const camel = name.replace(/-+(.)?/g, (_, c: string | undefined) => c?.toUpperCase() ?? "")
  const title = name.split("-").filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ")
  // app id (ios.bundleIdentifier + android.package): Expo's own rule (getSanitizedPackage) drops "-"; a segment must start with a letter
  const appId = `com.example.${/^[0-9]/.test(name) ? "app" : ""}${name.replaceAll("-", "")}`
  const known = new Set<string>(ALL)
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const file = path.join(entry.parentPath, entry.name)
    // ponytail: every file is read as text; a binary file never contains a marker or a placeholder, so it is never rewritten
    const text = fs.readFileSync(file, "utf8")
    const next = (text.includes("@feature") ? strip(text, on, known, path.relative(dir, file)) : text)
      .replaceAll("@workspace/", `@${scope}/`)
      .replaceAll("__megastack", `__${camel}`)
      .replaceAll("com.example.megastack", appId)
      .replaceAll("Megastack", title)
      .replaceAll("megastack", name)
    if (next !== text) fs.writeFileSync(file, next)
  }
  fs.renameSync(at("_gitignore"), at(".gitignore"))
  // the example's sign-in secret is a placeholder anyone can read on GitHub: every project gets its own (the same rule as `pnpm first-run`)
  let env = fs.readFileSync(at(".env.example"), "utf8").replace(/^BETTER_AUTH_SECRET=change-me.*$/m, () => `BETTER_AUTH_SECRET=${randomBytes(32).toString("hex")}`)
  if (keys) {
    // the keys go into `.env` (git-ignored) and never into `.env.example`, which is committed
    if (!/^IYZICO_API_KEY=/m.test(env) || !/^IYZICO_SECRET_KEY=/m.test(env)) throw new Error("manifest: .env.example has no IYZICO_API_KEY / IYZICO_SECRET_KEY lines")
    env = env.replace(/^IYZICO_API_KEY=.*$/m, () => `IYZICO_API_KEY=${keys.apiKey}`).replace(/^IYZICO_SECRET_KEY=.*$/m, () => `IYZICO_SECRET_KEY=${keys.secretKey}`)
  }
  fs.writeFileSync(at(".env"), env)
}

/** Asks for the two sandbox keys with the typing hidden. Enter on either skips them (the shop still runs; paying says the keys are missing). */
async function askKeys(asked: <T>(answer: T | symbol) => T): Promise<Keys> {
  const sandboxOnly = (value: string | undefined) => (value && !value.startsWith(SANDBOX) ? `A sandbox key starts with "${SANDBOX}". A live key never goes into a new project.` : undefined)
  const apiKey = asked<string>(await p.password({ message: "iyzico sandbox API key (Enter to skip)", validate: sandboxOnly }))
  if (!apiKey) return null
  const secretKey = asked<string>(await p.password({ message: "iyzico sandbox secret key (Enter to skip both)", validate: sandboxOnly }))
  return secretKey ? { apiKey, secretKey } : null
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      yes: { type: "boolean", short: "y" },
      with: { type: "string" },
      without: { type: "string" },
      scope: { type: "string", default: "workspace" },
      "no-install": { type: "boolean" },
      "no-git": { type: "boolean" },
    },
  })
  const features = (flag: string | undefined) => {
    const names = (flag ?? "").split(",").map((s) => s.trim()).filter(Boolean)
    for (const n of names) if (!OFFERED.includes(n as FeatureName)) throw new Error(`Unknown feature "${n}". Choose from: ${OFFERED.join(", ")}`)
    return names as FeatureName[]
  }
  const asked = <T>(answer: T | symbol): T => {
    if (p.isCancel(answer)) process.exit(1)
    return answer as T
  }

  const target = positionals[0] ?? asked<string>(await p.text({ message: "Folder for the new project", placeholder: "my-app" }))
  if (!target) throw new Error("A folder name is needed, e.g. create-megastack my-app")
  const dir = path.resolve(target)
  const name = path.basename(dir)
  if (!NAME.test(name)) throw new Error(`"${name}" must be lowercase letters, digits and dashes (it becomes the package name)`)
  if (!NAME.test(values.scope)) throw new Error(`--scope "${values.scope}" must be lowercase letters, digits and dashes`)
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} is not empty`)

  const flags = values.yes || values.with !== undefined || values.without !== undefined
  const without = features(values.without)
  const on = new Set(
    flags
      ? (values.with !== undefined ? features(values.with) : OFFERED).filter((f) => !without.includes(f))
      : asked<FeatureName[]>(
          await p.multiselect({
            message: "Features (space to toggle)",
            options: OFFERED.map((f) => ({ value: f, label: MANIFEST[f].label, hint: MANIFEST[f].hint })),
            initialValues: OFFERED,
            required: false,
          }),
        ),
  )
  for (const f of on) {
    for (const needed of MANIFEST[f].requires ?? []) {
      if (on.has(needed)) continue
      if (flags) throw new Error(`"${f}" needs "${needed}": add it to --with or remove "${f}"`)
      p.log.info(`${MANIFEST[f].label} needs ${MANIFEST[needed].label}: added.`)
      on.add(needed)
    }
  }

  let keys: Keys = null
  if (on.has("payment")) {
    // said first, before anything is asked or made
    p.log.warn(
      "Payments: the card form is yours, not iyzico's page, so card numbers pass through YOUR server. The code never stores or logs them, but a real shop must meet PCI DSS.\nOnly iyzico SANDBOX keys (they start with sandbox-) go in here.",
    )
    keys = flags ? keysFromEnvironment() : await askKeys(asked)
  }

  try {
    generate(dir, name, values.scope, on, keys)
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true }) // half a project is worse than none
    throw error
  }
  const run = (cmd: string) => execSync(cmd, { cwd: dir, stdio: "inherit" })
  // the lockfile still lists the removed packages: let pnpm trim it
  if (!values["no-install"]) run("pnpm install --no-frozen-lockfile")
  if (!values["no-git"]) run("git init -q")
  const payments = !on.has("payment")
    ? ""
    : keys
      ? "\n\nPayments: your sandbox keys are in .env (never printed, never committed). Test cards and the webhook: README, Payments."
      : "\n\nPayments: no keys yet. Put IYZICO_API_KEY and IYZICO_SECRET_KEY (sandbox keys) in .env; until then paying says so."
  p.outro(`Done. Next (Docker must be running):\n  cd ${target}\n  pnpm first-run\n  pnpm dev${payments}`)
}

main().catch((error: Error) => {
  p.log.error(error.message)
  process.exit(1)
})
