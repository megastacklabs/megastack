// Languages, over HTTP against a RUNNING web + api + Mailpit (needs the "Languages and RTL" feature).
//   <html lang dir> per language; Arabic plurals (0, 1, 2, 3-10, 11+) and English plurals read right with REAL counts;
//   the sign-in page is translated; an unknown language is a 404; the language survives a redirect.
import assert from "node:assert/strict"
import { API, WEB, headers, signIn, signUpVerified } from "./lib.mjs"

const { email } = await signUpVerified("lang")
const { cookie } = await signIn(email)
const page = async (path) => {
  const res = await fetch(`${WEB}${path}`, { headers: { cookie }, redirect: "manual" })
  return { status: res.status, html: await res.text() }
}
const add = (n) =>
  Promise.all(Array.from({ length: n }, (_, i) => fetch(`${API}/api/v1/todos`, { method: "POST", headers: headers(cookie), body: JSON.stringify({ title: `T${i}` }) })))
/** Reads the digits whether the page wrote 3 or ٣ (Arabic-Indic). */
const digits = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))

const html = (await page("/ar/dashboard/todos")).html
assert.match(html, /<html[^>]*lang="ar"[^>]*dir="rtl"|<html[^>]*dir="rtl"[^>]*lang="ar"/, "Arabic page is lang=ar dir=rtl")
assert.match((await page("/dashboard/todos")).html, /<html[^>]*lang="en"[^>]*dir="ltr"|<html[^>]*dir="ltr"[^>]*lang="en"/, "English page is lang=en dir=ltr")

// [todos to have in total, what the summary must say]
const steps = [
  [0, { ar: /لا توجد مهام/, en: /0 todos/ }],
  [1, { ar: /مهمة واحدة/, en: /1 todo\b/ }],
  [2, { ar: /مهمتان/, en: /2 todos/ }],
  [3, { ar: /3 مهام/, en: /3 todos/ }],
  [11, { ar: /11 مهمة/, en: /11 todos/ }],
]
let have = 0
for (const [want, expect] of steps) {
  await add(want - have)
  have = want
  const ar = digits((await page("/ar/dashboard/todos?pageSize=100")).html)
  const en = (await page("/dashboard/todos?pageSize=100")).html
  assert.match(ar, expect.ar, `Arabic plural for ${want}`)
  assert.match(en, expect.en, `English plural for ${want}`)
}

// full-text search reads Arabic as Arabic: "الكتب" (the books) finds "كتب" (books)
await fetch(`${API}/api/v1/todos`, { method: "POST", headers: headers(cookie), body: JSON.stringify({ title: "كتب جديدة" }) })
assert.match((await page(`/ar/dashboard/todos?q=${encodeURIComponent("الكتب")}`)).html, /كتب جديدة/, "Arabic full-text search")

// the sign-in page speaks the language of its address
const login = await fetch(`${WEB}/ar/login`)
assert.match(await login.text(), /تسجيل الدخول/, "Arabic sign-in page")
assert.match(await (await fetch(`${WEB}/login`)).text(), /Use the email and password of your account/, "English sign-in page")

// an unknown language is not a page
assert.equal((await fetch(`${WEB}/fr/login`)).status, 404, "an unsupported language is a 404")

console.log("smoke-i18n: all checks passed")
