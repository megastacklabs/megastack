/**
 * `pnpm release`: build the images on THIS machine, push them to your registry, then ask your host to deploy them.
 *
 *   pnpm release            every app
 *   pnpm release api        only the ones you name
 *
 * Why build here and not on the server: a small server can run the apps but often cannot BUILD them (`next build`
 * needs far more memory than serving does). So the server only pulls finished images.
 *
 * It reads these environment variables (put them in your shell, or run it through your secret manager, for example
 * `infisical run --env=prod -- pnpm release`):
 *
 *   REGISTRY               required  where the images go, e.g. `ghcr.io/you` or `registry.example.com/shop`.
 *                                    Log in once first: `docker login <registry host>`.
 *   NEXT_PUBLIC_API_URL    required for web: the address the BROWSER uses for the API. It is written into the
 *                                    web image when it is built (see the Dockerfile).
 *   DEPLOY_HOOK_WEB        optional  a URL that is sent a POST once every image is pushed. Dokploy, Coolify, Render
 *   DEPLOY_HOOK_API                  and most hosts give each app such a "deploy webhook". Without one, the images
 *   DEPLOY_HOOK_WORKER               are only pushed and you deploy them yourself.
 *   RELEASE_PLATFORM       optional  the server's platform; default `linux/amd64` (so a build on an Apple-silicon Mac
 *                                    still runs on an ordinary server).
 *
 * Each image gets two tags: the short git commit (`:a1b2c3d`) and `:latest`. To roll back, point the app at an
 * older commit tag.
 */
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { hasMigrations } from "../scripts/first-run-lib.mjs"

const ALL = [
  "web",
  "api",
  // @feature worker
  "worker",
  // @end
]
const { name } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"))

const targets = process.argv.slice(2).length ? process.argv.slice(2) : ALL
const unknown = targets.filter((target) => !ALL.includes(target))
if (unknown.length) stop(`unknown app: ${unknown.join(", ")} (choose from ${ALL.join(", ")})`)

const missing = ["REGISTRY", ...(targets.includes("web") ? ["NEXT_PUBLIC_API_URL"] : [])].filter((key) => !process.env[key])
if (missing.length) stop(`missing environment variables: ${missing.join(", ")}`)
const registry = process.env.REGISTRY.replace(/\/$/, "")
// ||, not ??: GitHub gives an unset variable as an empty string
const platform = process.env.RELEASE_PLATFORM || "linux/amd64"

// Without them the api image starts with an empty database and every page fails. `pnpm first-run` writes them.
if (!hasMigrations(fileURLToPath(new URL("../packages/db/drizzle", import.meta.url)))) {
  stop("no migration creates the tables yet: run pnpm first-run (or pnpm db:generate) and commit packages/db/drizzle")
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim()
// An image is a commit, never "whatever was on my disk": its tag must mean something when you roll back.
if (git("status", "--porcelain", "--untracked-files=no")) stop("there are uncommitted changes: commit first")
const commit = git("rev-parse", "--short", "HEAD")

const docker = (...args) => execFileSync("docker", args, { stdio: "inherit" })
for (const target of targets) {
  const image = `${registry}/${name}-${target}`
  console.log(`\n> ${target}: building ${image}:${commit}`)
  const buildArgs = target === "web" ? ["--build-arg", `NEXT_PUBLIC_API_URL=${process.env.NEXT_PUBLIC_API_URL}`] : []
  // On GitHub (the workflow sets GITHUB_REPOSITORY) this links the image to the repository, so the workflow may push it again.
  const source = process.env.GITHUB_REPOSITORY ? ["--label", `org.opencontainers.image.source=https://github.com/${process.env.GITHUB_REPOSITORY}`] : []
  docker("build", "--platform", platform, "--target", target, "-t", `${image}:${commit}`, "-t", `${image}:latest`, ...buildArgs, ...source, ".")
  docker("push", `${image}:${commit}`)
  docker("push", `${image}:latest`)
}

// Only once EVERY image is pushed, so the apps go out together and never half a release.
for (const target of targets) {
  const hook = process.env[`DEPLOY_HOOK_${target.toUpperCase()}`]
  if (!hook) {
    console.log(`> ${target}: pushed. No DEPLOY_HOOK_${target.toUpperCase()}, so nothing was asked to deploy it.`)
    continue
  }
  const res = await fetch(hook, { method: "POST" })
  console.log(`> ${target}: the deploy hook answered ${res.status}`)
  if (!res.ok) process.exitCode = 1
}
console.log(`\nreleased ${commit} (${targets.join(", ")})`)

function stop(message) {
  console.error(`[release] ${message}`)
  process.exit(1)
}
