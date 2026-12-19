// The GitHub workflow and `pnpm release` must agree. No Docker, no network.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8")
const release = read("deploy/release.mjs")
const workflow = read(".github/workflows/release.yml")

// the apps `pnpm release` can build, from its own list (a feature that is off has no line there)
const apps = [...release.match(/const ALL = \[([^\]]*)\]/)[1].matchAll(/"(\w+)"/g)].map((match) => match[1])

test("the workflow hands over a deploy hook for every app, and for no other", () => {
  assert.ok(apps.length >= 2, "web and api at least")
  const hooks = [...workflow.matchAll(/^\s*DEPLOY_HOOK_(\w+): \$\{\{ secrets\.DEPLOY_HOOK_\1 \}\}$/gm)].map((match) => match[1].toLowerCase())
  assert.deepEqual(hooks.sort(), [...apps].sort())
})

test("the workflow builds with deploy/release.mjs, the same script as pnpm release", () => {
  assert.match(workflow, /^\s*node deploy\/release\.mjs$/m)
})

test("the workflow may push to the registry, and the registry path is lower case", () => {
  assert.match(workflow, /^permissions:\n(?:  .*\n)*?  packages: write$/m)
  assert.match(workflow, /REGISTRY="ghcr\.io\/\$\{GITHUB_REPOSITORY_OWNER,,\}"/)
})
