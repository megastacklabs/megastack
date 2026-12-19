// node scripts/matrix.mjs [--tests] [--e2e] [name...]   Generates each combination into out/<name> and runs install, check-types, lint, web build.
// --tests also runs that project's `pnpm first-run` (Docker services, migrations) and `pnpm test`, then removes the
// containers and their data. --e2e (it implies --tests) also runs `pnpm test:e2e`, the browser tests, in the combinations that have them: it
// needs Chrome (`E2E_CHROME=1` in the environment) or a browser from `pnpm exec playwright install chromium`, and it starts that project's
// dev servers (ports 3000 and 3001, on every network interface, as `pnpm dev` does). The projects share ports 5432, 6379, 1025, 8025 (and 9000, 9001 with uploads): stop any other stack first.
// Logs go to out/<name>.log. Takes a long time: pass names to run only some.
import { execSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const root = path.join(import.meta.dirname, "..")
const COMBOS = {
  minimal: "",
  full: "roles,social,i18n,worker,uploads,docker,mobile,search,demo,payment,e2e",
  roles: "roles",
  social: "social",
  i18n: "i18n",
  worker: "worker", // worker without uploads
  uploads: "worker,uploads",
  docker: "docker",
  search: "search", // search without i18n
  demo: "worker,demo", // the demo site without roles, languages or search
  payment: "worker,roles,payment", // card payments without languages or search (the Empty component stays because payment needs it)
  "mobile-app": "mobile", // mobile without i18n; the "-" proves the app id is made valid
  browser: "e2e", // the browser tests alone: sign-up by the emailed link
  "browser-pay": "worker,roles,payment,e2e", // ... and the shop's browser tests (the sign-up by emailed code runs in `full`, which has social)
}
const STEPS = ["pnpm check-types", "pnpm lint", "pnpm --filter ./apps/web build"]

const e2e = process.argv.includes("--e2e")
const tests = process.argv.includes("--tests") || e2e
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"))
const failed = []
fs.mkdirSync(path.join(root, "out"), { recursive: true })
for (const [name, features] of Object.entries(COMBOS)) {
  if (only.length && !only.includes(name)) continue
  const dir = path.join(root, "out", name)
  const log = `${dir}.log`
  fs.rmSync(dir, { recursive: true, force: true })
  fs.rmSync(log, { force: true })
  const run = (cmd, cwd) => execSync(`${cmd} >> "${log}" 2>&1`, { cwd, stdio: "inherit" })
  let step = "generate"
  let stack = false
  try {
    run(`node src/index.ts "${dir}" --with "${features}" --no-git`, root)
    // every project signs people in with a secret of its own: the example's is a placeholder anyone can read on GitHub
    if (/^BETTER_AUTH_SECRET=change-me/m.test(fs.readFileSync(path.join(dir, ".env"), "utf8"))) throw new Error("the new .env still has the placeholder secret")
    const appJson = path.join(dir, "apps/mobile/app.json")
    if (fs.existsSync(appJson)) {
      step = "android.package"
      // Expo CLI's ANDROID_PACKAGE_REGEX: expo run:android refuses anything else
      const { package: pkg } = JSON.parse(fs.readFileSync(appJson, "utf8")).expo.android
      if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(pkg)) throw new Error(pkg)
    }
    for (step of STEPS) run(step, dir)
    if (tests) {
      stack = true
      // first-run is what a person types after cloning: services up, first migration written and applied
      for (step of ["pnpm first-run", "pnpm test"]) run(step, dir)
      if (e2e && features.split(",").includes("e2e")) run((step = "pnpm test:e2e"), dir)
    }
    console.log(`ok    ${name}`)
  } catch {
    failed.push(name)
    console.log(`FAIL  ${name}  at: ${step}  (see out/${name}.log)`)
  } finally {
    if (stack) run("docker compose down -v", dir)
  }
}
process.exit(failed.length ? 1 : 0)
