// node scripts/matrix.mjs [name...]   Generates each combination into out/<name> and runs install, check-types, lint, web build.
// Logs go to out/<name>.log. Takes a long time: pass names to run only some.
import { execSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const root = path.join(import.meta.dirname, "..")
const COMBOS = {
  minimal: "",
  full: "roles,social,i18n,worker,uploads,docker,mobile,search",
  roles: "roles",
  social: "social",
  i18n: "i18n",
  worker: "worker", // worker without uploads
  uploads: "worker,uploads",
  docker: "docker",
  search: "search", // search without i18n
  "mobile-app": "mobile", // mobile without i18n; the "-" proves the app id is made valid
}
const STEPS = ["pnpm check-types", "pnpm lint", "pnpm --filter ./apps/web build"]

const only = process.argv.slice(2)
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
  try {
    run(`node src/index.ts "${dir}" --with "${features}" --no-git`, root)
    const appJson = path.join(dir, "apps/mobile/app.json")
    if (fs.existsSync(appJson)) {
      step = "android.package"
      // Expo CLI's ANDROID_PACKAGE_REGEX: expo run:android refuses anything else
      const { package: pkg } = JSON.parse(fs.readFileSync(appJson, "utf8")).expo.android
      if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(pkg)) throw new Error(pkg)
    }
    for (step of STEPS) run(step, dir)
    console.log(`ok    ${name}`)
  } catch {
    failed.push(name)
    console.log(`FAIL  ${name}  at: ${step}  (see out/${name}.log)`)
  }
}
process.exit(failed.length ? 1 : 0)
