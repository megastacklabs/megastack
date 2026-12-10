#!/usr/bin/env node
import { execSync } from "node:child_process"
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

function generate(dir: string, name: string, scope: string, on: ReadonlySet<FeatureName>) {
  fs.cpSync(TEMPLATE, dir, {
    recursive: true,
    filter: (src) =>
      !NEVER_COPIED.has(path.basename(src)) &&
      !src.endsWith(".tsbuildinfo") &&
      !NEVER_COPIED_PATHS.has(path.relative(TEMPLATE, src)),
  })
  const at = (rel: string) => path.join(dir, rel)
  const off = ALL.filter((f) => !on.has(f)).map((f) => MANIFEST[f])

  // 1. JSON keys (first: a later step may delete the whole file)
  for (const entry of off) {
    for (const [file, keys] of Object.entries(entry.json ?? {})) {
      const data = JSON.parse(fs.readFileSync(at(file), "utf8"))
      for (const key of keys) {
        const parts = typeof key === "string" ? key.split(".") : [...key]
        const last = parts.pop()!
        const parent = parts.reduce((o, k) => o?.[k], data)
        if (!parent || !(last in parent)) throw new Error(`manifest: ${file} has no key ${parts.concat(last).join(" > ")}`)
        delete parent[last]
      }
      fs.writeFileSync(at(file), JSON.stringify(data, null, 2) + "\n")
    }
  }
  // 2. whole files and folders (checked before anything is deleted, so a stale manifest entry is caught)
  const paths = off.flatMap((entry) => entry.paths)
  for (const rel of paths) if (!fs.existsSync(at(rel))) throw new Error(`manifest: ${rel} is not in the template`)
  for (const rel of paths) fs.rmSync(at(rel), { recursive: true, force: true })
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
  fs.copyFileSync(at(".env.example"), at(".env"))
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

  try {
    generate(dir, name, values.scope, on)
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true }) // half a project is worse than none
    throw error
  }
  const run = (cmd: string) => execSync(cmd, { cwd: dir, stdio: "inherit" })
  // the lockfile still lists the removed packages: let pnpm trim it
  if (!values["no-install"]) run("pnpm install --no-frozen-lockfile")
  if (!values["no-git"]) run("git init -q")
  p.outro(`Done. Next:\n  cd ${target}\n  docker compose up -d\n  pnpm db:generate && pnpm db:migrate\n  pnpm dev`)
}

main().catch((error: Error) => {
  p.log.error(error.message)
  process.exit(1)
})
