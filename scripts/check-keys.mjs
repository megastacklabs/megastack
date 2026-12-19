// node scripts/check-keys.mjs
// A JSON key, or a file, leaves a project only when EVERY feature that lists it is off. The db package needs
// @workspace/contracts for the demo reset and for the payment tables, and the Empty component is used by the product search
// and by the orders page: one of them on keeps it, both off removes it.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const root = path.join(import.meta.dirname, "..")
/** What a project made with these features has: the db package's contracts dependency, and whether the Empty component is there. */
const made = (features) => {
  const dir = path.join(root, "out", `check-keys-${features.replaceAll(",", "-") || "none"}`)
  fs.rmSync(dir, { recursive: true, force: true })
  execFileSync(process.execPath, ["src/index.ts", dir, "--with", features, "--no-install", "--no-git"], { cwd: root, stdio: "pipe" })
  const { dependencies } = JSON.parse(fs.readFileSync(path.join(dir, "packages/db/package.json"), "utf8"))
  const empty = fs.existsSync(path.join(dir, "packages/ui/src/components/empty.tsx"))
  const shop = ["apps/web/app/(shop)", "apps/web/app/[locale]/(shop)"].some((p) => fs.existsSync(path.join(dir, p, "layout.tsx"))) && // [locale] is gone without i18n
     fs.readFileSync(path.join(dir, "apps/web/lib/nav.ts"), "utf8").includes('"/shop"')
  fs.rmSync(dir, { recursive: true, force: true })
  return { contracts: dependencies["@workspace/contracts"], empty, shop }
}
const contractsOf = (features) => made(features).contracts
const emptyOf = (features) => made(features).empty
const shopOf = (features) => made(features).shop

assert.equal(contractsOf(""), undefined, "no demo and no payment: not needed")
assert.equal(contractsOf("worker,demo"), "workspace:*", "demo on")
assert.equal(contractsOf("worker,roles,payment"), "workspace:*", "payment on, demo off")
assert.equal(contractsOf("worker,roles,payment,demo"), "workspace:*", "both on")
assert.equal(emptyOf(""), false, "no search and no payment: not needed")
assert.equal(emptyOf("search"), true, "search on")
assert.equal(emptyOf("worker,roles,payment"), true, "payment on, search off")
assert.equal(emptyOf("worker,roles,payment,search"), true, "both on")
assert.equal(shopOf("worker,roles,payment"), true, "payment on: the public shop section and the dashboard link to it")
assert.equal(shopOf(""), false, "payment off: no shop section")

// A project made WITHOUT payment must not hold a single file that mentions payment code (a test or a page that stayed behind
// fails that project's type check, and only the matrix would say so, ten minutes later).
const PAYMENT_ONLY = ["@workspace/payments", "queries/orders", "queries/payments", "queries/refunds", "lib/payments", "DEMO_ITEMS", "iyzico", "IYZICO", "ShopHeader", '"/shop"']
const leftovers = (features, words = PAYMENT_ONLY) => {
  const dir = path.join(root, "out", `check-keys-left-${features.replaceAll(",", "-") || "none"}`)
  fs.rmSync(dir, { recursive: true, force: true })
  execFileSync(process.execPath, ["src/index.ts", dir, "--with", features, "--no-install", "--no-git"], { cwd: root, stdio: "pipe" })
  const found = []
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name)
      if (entry.isDirectory()) walk(file)
      // the lockfile is the template's whole one: the install (src/index.ts) trims what the project does not use
      else if (entry.name !== "pnpm-lock.yaml" && words.some((word) => fs.readFileSync(file, "utf8").includes(word))) found.push(path.relative(dir, file))
    }
  }
  walk(dir)
  fs.rmSync(dir, { recursive: true, force: true })
  return found
}
for (const features of ["", "worker,roles", "worker,roles,i18n,search,demo"]) {
  assert.deepEqual(leftovers(features), [], `payment off (--with "${features}"): no file may mention payment code`)
}

// The browser tests: a project WITHOUT them holds no Playwright, no script, no ignore line; one WITH them has all of those, and the
// shop's test only when payments are on too (it imports the shop's code, which the project would not have).
const E2E_ONLY = ["playwright", "Playwright", "test:e2e", "E2E_", "e2e/"]
for (const features of ["", "worker,roles,payment,demo", "roles,social,i18n"]) {
  assert.deepEqual(leftovers(features, E2E_ONLY), [], `browser tests off (--with "${features}"): no file may mention them`)
}
const e2eOf = (features) => {
  const dir = path.join(root, "out", `check-keys-e2e-${features.replaceAll(",", "-") || "none"}`)
  fs.rmSync(dir, { recursive: true, force: true })
  execFileSync(process.execPath, ["src/index.ts", dir, "--with", features, "--no-install", "--no-git"], { cwd: root, stdio: "pipe" })
  const has = (rel) => fs.existsSync(path.join(dir, rel))
  const json = (rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8"))
  const web = json("apps/web/package.json")
  const found = {
    config: has("apps/web/playwright.config.ts"),
    specs: has("apps/web/e2e/app.spec.ts") && has("apps/web/e2e/auth.setup.ts") && has("apps/web/e2e/support.ts"),
    shopSpec: has("apps/web/e2e/shop.spec.ts"),
    scripts: Boolean(web.scripts["test:e2e"]) && Boolean(json("package.json").scripts["test:e2e"]),
    dependency: Boolean(web.devDependencies["@playwright/test"]),
    ignored: fs.readFileSync(path.join(dir, ".gitignore"), "utf8").includes("e2e/.auth"),
  }
  fs.rmSync(dir, { recursive: true, force: true })
  return found
}
const none = { config: false, specs: false, shopSpec: false, scripts: false, dependency: false, ignored: false }
const all = { config: true, specs: true, shopSpec: false, scripts: true, dependency: true, ignored: true }
assert.deepEqual(e2eOf(""), none, "browser tests off: nothing of them is left")
assert.deepEqual(e2eOf("worker,roles,payment"), none, "payment on, browser tests off: no e2e folder either (the shop test is theirs)")
assert.deepEqual(e2eOf("e2e"), all, "browser tests on, payment off: everything but the shop test")
assert.deepEqual(e2eOf("worker,roles,payment,e2e"), { ...all, shopSpec: true }, "both on: the shop test too")
console.log("check-keys: ok")
