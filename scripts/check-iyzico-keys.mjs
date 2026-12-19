// node scripts/check-iyzico-keys.mjs
// The iyzico sandbox keys go into the new project's .env only (never .env.example), never into the output, and a key that
// is not a sandbox key is refused. The hidden prompt of the interactive mode needs a terminal and is tried by hand.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const root = path.join(import.meta.dirname, "..")
const dir = path.join(root, "out", "check-iyzico-keys")
const API = "sandbox-api-key-for-the-check"
const SECRET = "sandbox-secret-key-for-the-check"

function generate(features, keys) {
  fs.rmSync(dir, { recursive: true, force: true })
  const env = { ...process.env, IYZICO_API_KEY: undefined, IYZICO_SECRET_KEY: undefined, ...keys }
  for (const name of Object.keys(env)) if (env[name] === undefined) delete env[name]
  const run = spawnSync(process.execPath, ["src/index.ts", dir, "--with", features, "--no-install", "--no-git"], { cwd: root, env, encoding: "utf8" })
  return { ...run, output: `${run.stdout}${run.stderr}` }
}
const read = (file) => fs.readFileSync(path.join(dir, file), "utf8")
const line = (text, name) => new RegExp(`^${name}=(.*)$`, "m").exec(text)?.[1]
const done = () => fs.rmSync(dir, { recursive: true, force: true })

// sandbox keys: in .env, not in .env.example, not in what the generator says, and PCI DSS is said
let run = generate("worker,roles,payment", { IYZICO_API_KEY: API, IYZICO_SECRET_KEY: SECRET })
assert.equal(run.status, 0, run.output)
assert.deepEqual([line(read(".env"), "IYZICO_API_KEY"), line(read(".env"), "IYZICO_SECRET_KEY")], [API, SECRET])
assert.deepEqual([line(read(".env.example"), "IYZICO_API_KEY"), line(read(".env.example"), "IYZICO_SECRET_KEY")], ["", ""])
assert.equal(run.output.includes(API) || run.output.includes(SECRET), false, "the keys are never printed")
assert.match(run.output, /PCI DSS/)
assert.match(read(".gitignore"), /^\.env$/m, ".env stays out of git")
assert.equal(line(read(".env"), "BETTER_AUTH_SECRET")?.length, 64, "the project still gets its own secret")

// no keys: the lines stay empty and the output says what to do
run = generate("worker,roles,payment", {})
assert.equal(run.status, 0, run.output)
assert.deepEqual([line(read(".env"), "IYZICO_API_KEY"), line(read(".env"), "IYZICO_SECRET_KEY")], ["", ""])
assert.match(run.output, /no keys yet/)
assert.match(run.output, /PCI DSS/)

// a key that is not a sandbox key is refused, no project is left, and the key is not repeated back
run = generate("worker,roles,payment", { IYZICO_API_KEY: "live-key-abc", IYZICO_SECRET_KEY: SECRET })
assert.notEqual(run.status, 0)
assert.match(run.output, /IYZICO_API_KEY does not start with "sandbox-"/)
assert.equal(run.output.includes("live-key-abc"), false, "a refused key is not echoed")
assert.equal(fs.existsSync(dir), false, "nothing is left behind")
run = generate("worker,roles,payment", { IYZICO_API_KEY: API, IYZICO_SECRET_KEY: "secret-abc" })
assert.notEqual(run.status, 0)
assert.match(run.output, /IYZICO_SECRET_KEY does not start with "sandbox-"/)

// one without the other is refused
run = generate("worker,roles,payment", { IYZICO_API_KEY: API })
assert.notEqual(run.status, 0)
assert.match(run.output, /both be set, or neither/)

// payment off: the variables in the shell are ignored, and nothing about iyzico is in the project
run = generate("worker,roles", { IYZICO_API_KEY: API, IYZICO_SECRET_KEY: SECRET })
assert.equal(run.status, 0, run.output)
assert.equal(/IYZICO/.test(read(".env")) || /IYZICO/.test(read(".env.example")), false)
assert.equal(/PCI DSS/.test(run.output), false)

done()
console.log("check-iyzico-keys: ok")
