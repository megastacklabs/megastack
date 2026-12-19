// Product search, over HTTP against a RUNNING web, api and Mailpit. Loads the sample products with the shipped command.
//   word forms, half words, any order, name before description, codes, typos, hostile input, Arabic.
// The API (what the phone app asks) must answer the same as the web.
// What this cannot see (needs a browser or a phone): the box, the suggestions list and the phone screen.
import assert from "node:assert/strict"
import { execSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { API, WEB, headers, signIn, signUpVerified } from "./lib.mjs"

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

// the API: signed in only, the same answers as the web, and pages for the phone's endless list
const overApi = (who, query) => fetch(`${API}/api/v1/products?${new URLSearchParams(query)}`, { headers: who ? headers(who) : {} })
const listed = async (query) => {
  const res = await overApi(cookie, query)
  assert.equal(res.status, 200, `API ${JSON.stringify(query)}: ${res.status}`)
  return res.json()
}
const same = async (q, locale = "en") =>
  assert.deepEqual(await listed({ q, locale, pageSize: "8" }), await search(q, locale), `API and web answer "${q}" the same`)

assert.equal((await overApi(null, { q: "charger" })).status, 401, "API, signed out: 401")
for (const q of ["keyb", "chargers", "case", "hg-20", "hedphones", "qqzzxv"]) await same(q)
const one = await listed({ pageSize: "10" })
const two = await listed({ pageSize: "10", page: "2" })
assert.equal(one.items.length, 10)
assert.equal(two.items.length, one.total - 10)
assert.equal(new Set([...one.items, ...two.items].map((p) => p.id)).size, one.total, "no product twice, none skipped")
assert.equal((await overApi(cookie, { q: "a".repeat(101) })).status, 400, "API: too long is refused")
assert.equal((await overApi(cookie, { pageSize: "500" })).status, 400, "API: the page size has a limit")

// with the Languages feature: Arabic words, spellings and digits, and English on the Arabic page; Turkish words, the
// letters people type without their marks (ı ş ö İ), and English on the Turkish page
if ((await fetch(`${WEB}/ar/login`)).status === 200) {
  await finds("سماعات", "AUD-HP1", "ar")
  await finds("لوحه", "KEY-MEC", "ar") // stored with ة
  await finds("٢٠", "CHG-20W", "ar") // Arabic digits
  assert.ok((await codes("سماعت", "ar")).includes("AUD-HP1"), "an Arabic typo")
  const english = (await search("headphones", "ar")).items.find((p) => p.code === "AUD-HP1")
  assert.match(english?.name ?? "", /سماعات/, "an English word on the Arabic page answers with the Arabic name")
  await same("لوحه", "ar")

  await finds("kulaklık", "AUD-HP1", "tr")
  await finds("kulaklik", "AUD-HP1", "tr") // typed without the dotless ı
  await finds("sarj", "CHG-20W", "tr") // stored with ş
  await finds("hoparlor", "AUD-SPK", "tr") // stored with ö
  await finds("ince", "CAS-PHN", "tr") // stored as "İnce", with a capital dotted İ
  await finds("klavyeler", "KEY-MEC", "tr") // another form of the word: klavye + ler
  assert.ok((await codes("kulaklk", "tr")).includes("AUD-HP1"), "a Turkish typo")
  const turkish = (await search("headphones", "tr")).items.find((p) => p.code === "AUD-HP1")
  assert.match(turkish?.name ?? "", /kulaklık/, "an English word on the Turkish page answers with the Turkish name")
  await same("kulaklik", "tr")
}

console.log("smoke-search: all checks passed")
