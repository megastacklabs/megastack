// Drives a RUNNING web (http://localhost:3000), api (:3001) and Mailpit (:8025) over HTTP, no browser:
// the dashboard is server-rendered from the SHARED database for the person whose session cookie the web forwards to the api.
// Checks: the guard, the todos list for the right person only, server-side search, sort and paging, the front door.
// What this cannot see (needs a browser): the react-hook-form dialog, the table's clicks, the sidebar.
import assert from "node:assert/strict"
import { API, WEB, dateCell, headers, signIn, signUpVerified, spaces } from "./lib.mjs"

const run = Date.now()
const account = async (label) => (await signIn((await signUpVerified(label, run)).email)).cookie

const add = (cookie, title) => fetch(`${API}/api/v1/todos`, { method: "POST", headers: headers(cookie), body: JSON.stringify({ title }) })
const page = (cookie, path) => fetch(`${WEB}${path}`, { headers: cookie ? { cookie } : {}, redirect: "manual" })

// the guard (proxy.ts) and the front door
let res = await page(null, "/dashboard/todos")
assert.equal(res.status, 307)
assert.match(res.headers.get("location"), /\/login\?next=%2Fdashboard%2Ftodos/)
res = await page(null, "/")
assert.match(res.headers.get("location"), /\/login$/)
res = await page(null, "/login")
assert.equal(res.status, 200)
assert.match(await res.text(), /method="post"/, "the sign-in form is a POST form (a GET fallback would put the password in the address)")

const ann = await account("ann")
const bob = await account("bob")
for (const title of ["Zz-Apple", "Zz-Banana", "Zz-Cherry", "Zz-Date", "Zz-Elderberry", "Zz-Fig", "Zz-Grape", "Zz-Honeydew", "Zz-Kiwi", "Zz-Lemon", "Zz-Mango", "Zz-Nectarine"]) {
  assert.equal((await add(ann, title)).status, 201)
}
await add(bob, "Bob's secret")

// the front door sends a signed-in person to the dashboard
res = await page(ann, "/")
assert.match(res.headers.get("location"), /\/dashboard$/)

// page 1: 10 rows, newest first; Bob's row is nowhere
res = await page(ann, "/dashboard/todos")
assert.equal(res.status, 200)
let html = await res.text()
assert.match(html, /Zz-Nectarine/)
assert.doesNotMatch(html, /Zz-Apple/, "the 12 todos are paged by 10: the oldest is on page 2")
assert.doesNotMatch(html, /Bob&#x27;s secret|Bob's secret/, "another person's todo never appears")
assert.match(html, /page 1 of 2/)

// page 2 has the 2 oldest
html = await (await page(ann, "/dashboard/todos?page=2")).text()
assert.match(html, /Zz-Apple/)
assert.match(html, /Zz-Banana/)
assert.doesNotMatch(html, /Zz-Nectarine/)

// shadcn's table pagination: a rows-per-page choice, applied by the server
assert.match(html, /data-slot="select-trigger"/, "the table has a rows-per-page select")
html = await (await page(ann, "/dashboard/todos?pageSize=20")).text()
assert.match(html, /Zz-Apple/)
assert.match(html, /page 1 of 1/)

// sorted by title ascending
html = await (await page(ann, "/dashboard/todos?sort=title&dir=asc")).text()
assert.ok(html.indexOf("Zz-Apple") < html.indexOf("Zz-Cherry"), "title ascending")

// search is PostgreSQL full text: whole words, in any order and any form ("charger" finds "chargers")
const created = await (await add(ann, "Zz-Order two phone chargers")).json()
html = await (await page(ann, "/dashboard/todos?q=charger%20phone")).text()
assert.match(html, /two phone chargers/)
assert.doesNotMatch(html, /Zz-Banana/)
assert.match(html, /1 todo/)
assert.match(await (await page(ann, "/dashboard/todos?q=elderberry")).text(), /Zz-Elderberry/)
assert.doesNotMatch(await (await page(ann, "/dashboard/todos?q=ber")).text(), /Zz-Elderberry/, "a piece of a word is not a word")

// the date column shows the date AND the time
html = await (await page(ann, "/dashboard/todos?q=charger")).text()
assert.ok(spaces(html).includes(dateCell(created.createdAt)), "date and time in the table")

// nonsense in the address bar falls back to the defaults instead of a 500
res = await page(ann, "/dashboard/todos?page=abc&sort=drop-table&pageSize=-5")
assert.equal(res.status, 200)

// Bob's own dashboard is his own
html = await (await page(bob, "/dashboard/todos")).text()
assert.match(html, /secret/)
assert.doesNotMatch(html, /Zz-Nectarine/)

console.log("smoke-web: all checks passed")
