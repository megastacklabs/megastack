// Drives a RUNNING api (http://localhost:3001) and Mailpit (http://localhost:8025) end to end:
// sign up → the verification email arrives → sign-in is refused until verified → verify → sign in →
// create / list / patch / delete a todo → another person cannot see it → the per-IP limit cannot be spoofed.
// Usage: node scripts/smoke-api.mjs        (env: API, MAILPIT, WEB_URL to override the addresses)
import assert from "node:assert/strict"
import { API, PASSWORD, headers, post, signIn, verifyExisting } from "./lib.mjs"

const run = Date.now()

/** Like signUpVerified, plus the check that an unverified account cannot sign in. */
async function account(label) {
  const email = `${label}-${run}@example.com`
  const up = await post("/api/auth/sign-up/email", { name: label, email, password: PASSWORD })
  assert.equal(up.status, 200, `sign-up ${up.status}`)
  const early = await post("/api/auth/sign-in/email", { email, password: PASSWORD })
  assert.equal(early.status, 403, "sign-in must be refused before the address is verified")
  await verifyExisting(email)
  return (await signIn(email)).cookie
}

const call = (cookie, method, path, body) =>
  fetch(`${API}/api/v1/todos${path}`, { method, headers: headers(cookie), ...(body ? { body: JSON.stringify(body) } : {}) })

// signed out
assert.equal((await fetch(`${API}/api/v1/todos`)).status, 401, "todos need a session")

const ann = await account("ann")
const bob = await account("bob")

const bad = await call(ann, "POST", "", { title: "  " })
assert.equal(bad.status, 400)
assert.equal((await bad.json()).code, "VALIDATION_FAILED")

const made = await call(ann, "POST", "", { title: "Buy milk" })
assert.equal(made.status, 201)
const todo = await made.json()

const list = await (await call(ann, "GET", "?pageSize=5&sort=title&dir=asc")).json()
assert.equal(list.total, 1)
assert.equal(list.rows[0].title, "Buy milk")

assert.equal((await call(bob, "GET", "")).status, 200)
assert.equal((await (await call(bob, "GET", "")).json()).total, 0, "bob sees none of ann's todos")
assert.equal((await call(bob, "PATCH", `/${todo.id}`, { done: true })).status, 404, "bob cannot change ann's todo")
assert.equal((await call(bob, "DELETE", `/${todo.id}`)).status, 404, "bob cannot delete ann's todo")

const done = await (await call(ann, "PATCH", `/${todo.id}`, { done: true })).json()
assert.equal(done.done, true)
assert.equal((await call(ann, "DELETE", `/${todo.id}`)).status, 204)
assert.equal((await (await call(ann, "GET", "")).json()).total, 0)

// The per-IP limit counts the REAL address: faking X-Forwarded-For or the trusted header must not buy more tries.
// (Needs TRUST_PROXY=false, the default.) Last on purpose: it uses up this address's sign-in tries for a minute.
let limited = 0
for (let i = 0; i < 14; i++) {
  const res = await fetch(`${API}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { ...headers(), "x-forwarded-for": `203.0.113.${i + 1}`, "x-megastack-client-ip": `198.51.100.${i + 1}` },
    body: JSON.stringify({ email: `nobody-${run}@example.com`, password: PASSWORD }),
  })
  if (res.status === 429) limited++
}
assert.ok(limited > 0, "a spoofed address must not dodge the sign-in rate limit")

console.log("smoke-api: all checks passed")
