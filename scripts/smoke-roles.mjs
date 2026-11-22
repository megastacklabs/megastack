// Roles, over HTTP against a RUNNING api + Mailpit. Uses the real `make-admin` command to promote.
//   signed out → 401; plain user → 403 on an admin route, and cannot change anyone's role;
//   after `make-admin` and a NEW sign-in → 200, and the admin can change another person's role.
import assert from "node:assert/strict"
import { execSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { API, WEB, headers, post, signIn, signUpVerified } from "./lib.mjs"

const TEMPLATE = process.env.TEMPLATE_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../templates/full")
const run = Date.now()
const count = (cookie) => fetch(`${API}/api/v1/admin/users/count`, { headers: headers(cookie) })

const { email: boss } = await signUpVerified("boss", run)
const { email: other } = await signUpVerified("other", run)

assert.equal((await count()).status, 401, "signed out: 401")

const plain = await signIn(boss)
assert.equal((await count(plain.cookie)).status, 403, "a plain user is refused")
// the dashboard page: the 403 page for a plain user (and no Users link in the menu)
const usersPage = (cookie) => fetch(`${WEB}/dashboard/users`, { headers: { cookie } })
let web = await usersPage(plain.cookie)
assert.equal(web.status, 403, "the Users page answers 403 to a plain user")
const plainHtml = await web.text()
assert.match(plainHtml, /You do not have access to this page/)
assert.doesNotMatch(plainHtml, /href="\/dashboard\/users"/, "a plain user's menu has no Users link")
const otherSession = await signIn(other)
let res = await post("/api/auth/admin/set-role", { userId: otherSession.id, role: "admin" }, plain.cookie)
assert.equal(res.status, 403, "a plain user cannot change a role")

// the shipped command
// One command string (pnpm is a .cmd on Windows, so it needs a shell); `boss` is an address this script made itself.
execSync(`pnpm --filter @workspace/db make-admin ${boss}`, { cwd: TEMPLATE, stdio: "pipe" })

const admin = await signIn(boss)
assert.equal((await count(admin.cookie)).status, 200, "after make-admin and a new sign-in: allowed")
web = await usersPage(admin.cookie)
assert.equal(web.status, 200, "the Users page opens for an admin")
assert.match(await web.text(), /href="\/dashboard\/users"/, "an admin's menu has the Users link")
assert.ok((await (await count(admin.cookie)).json()).total >= 2)

res = await post("/api/auth/admin/set-role", { userId: otherSession.id, role: "admin" }, admin.cookie)
assert.equal(res.status, 200, "an admin can change a role")
res = await fetch(`${API}/api/auth/admin/list-users?searchValue=${encodeURIComponent(other)}&searchField=email`, { headers: headers(admin.cookie) })
assert.equal((await res.json()).users[0].role, "admin")

// a made-up role is refused by Better Auth, not stored
res = await post("/api/auth/admin/set-role", { userId: otherSession.id, role: "superuser" }, admin.cookie)
assert.ok(res.status >= 400, "an unknown role is refused")

console.log("smoke-roles: all checks passed")
