// Product search, over HTTP against a RUNNING web, api and Mailpit. Loads the sample products with the shipped command.
//   word forms, half words, any order, name before description, codes, typos, hostile input, Arabic.
// What this cannot see (needs a browser): the suggestions list under the box and its keyboard.
import assert from "node:assert/strict"
import { execSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { WEB, signIn, signUpVerified } from "./lib.mjs"

const TEMPLATE = process.env.TEMPLATE_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../templates/full")
execSync("pnpm --filter @workspace/db seed-products", { cwd: TEMPLATE, stdio: "pipe" })

const ask = (cookie, q, locale = "en") =>
  fetch(`${WEB}/api/products/search?${new URLSearchParams({ q, locale })}`, { headers: cookie ? { cookie } : {} })
assert.equal((await ask(null, "charger")).status, 401, "signed out: 401")

const { cookie } = await signIn((await signUpVerified("seek", Date.now())).email)
const search = async (q, locale) => {
  const res = await ask(cookie, q, locale)
  assert.equal(res.status, 200, `"${q}": ${res.status}`)
  return res.json()
}
const codes = async (q, locale) => (await search(q, locale)).items.map((p) => p.code)
// a real match, not rescued by the typo fallback
const finds = async (q, code, locale) => {
  const result = await search(q, locale)
  assert.equal(result.close, false, `"${q}" should match exactly, not as a typo`)
  assert.ok(result.items.some((p) => p.code === code), `"${q}" should find ${code}`)
}

await finds("keyb", "KEY-MEC") // half a word, while typing ("charg" would not prove it: it is also the stem of "charging")
await finds("mech keyb", "KEY-MEC")
await finds("chargers", "CHG-20W") // another form of the word
assert.deepEqual(await codes("pad wireless"), ["CHG-QI"], "every word must match, in any order")
await finds("hg-20", "CHG-20W") // part of a code

const cases = await codes("case")
assert.equal(cases[0], "CAS-PHN", "a name match comes before a description match")
assert.ok(cases.includes("ADP-TRV"), "the description is searched too")

const bare = (await search("screen prot")).items.find((p) => p.code === "PRT-SCR")
assert.equal(bare?.description, null, "a product without a description is still found")

// typos: only when nothing matches, and the answer says so
assert.equal((await search("charger")).close, false)
for (const [typo, code] of [["hedphones", "AUD-HP1"], ["keybord", "KEY-MEC"], ["blutooth speker", "AUD-SPK"]]) {
  const result = await search(typo)
  assert.equal(result.close, true, `"${typo}" is a close match`)
  assert.ok(result.items.some((p) => p.code === code), `"${typo}" should find ${code}`)
}
assert.deepEqual(await search("qqzzxv"), { items: [], total: 0, close: false }, "nonsense finds nothing")

// nothing a person can type is an error, or SQL
for (const q of ["'); drop table product; --", ":*&|!()<->", "ـــ", "%_\\", "the", "a".repeat(100)]) await search(q)
await finds("charger", "CHG-20W")
assert.equal((await ask(cookie, "a".repeat(101))).status, 400, "too long is refused")

// the page, rendered on the server. The HTML also carries every message with its {q} still in it, so look for
// sentences with the word filled in.
const page =async (query) => {
  const res = await fetch(`${WEB}/dashboard/products${query}`, { headers: { cookie } })
  assert.equal(res.status, 200, `products page ${res.status}`)
  return res.text()
}
const typoPage = await page("?q=hedphones")
assert.match(typoPage, /Wireless headphones/)
assert.match(typoPage, /No exact match for “hedphones”/)
const first = await page("")
assert.match(first, /page 1 of 2/, "without a search: every product, 10 to a page")
assert.match(first, /data-slot="pagination-content"/, "shadcn's pagination")
assert.match(first, /href="\/dashboard\/products\?page=2"/)
const past = await page("?q=case&page=9")
assert.match(await page("?q=qqzzxv"), /Nothing matches “qqzzxv”/)
assert.doesNotMatch(past, /Nothing matches “case”/, "a page past the end must not claim nothing matches")
assert.match(past, /href="[^"]*page=1"/, "and has a way back to the last page")

// with the Languages feature: Arabic words, spellings and digits, and English on the Arabic page
if ((await fetch(`${WEB}/ar/login`)).status === 200) {
  await finds("سماعات", "AUD-HP1", "ar")
  await finds("لوحه", "KEY-MEC", "ar") // stored with ة
  await finds("٢٠", "CHG-20W", "ar") // Arabic digits
  assert.ok((await codes("سماعت", "ar")).includes("AUD-HP1"), "an Arabic typo")
  const english = (await search("headphones", "ar")).items.find((p) => p.code === "AUD-HP1")
  assert.match(english?.name ?? "", /سماعات/, "an English word on the Arabic page answers with the Arabic name")
}

console.log("smoke-search: all checks passed")
