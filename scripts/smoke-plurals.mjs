// The phone's t(), without a phone or a server (needs `pnpm install` in templates/full).
//   English, Arabic and Turkish plurals read right on an engine without Intl.PluralRules and Intl.Locale, which is what
//   Hermes (React Native) is; every sentence in all three message files can be written; a wrong key shows the key.
import assert from "node:assert/strict"
import fs from "node:fs"

delete Intl.PluralRules
delete Intl.Locale
const { translator } = await import("../templates/full/apps/mobile/src/lib/translate.ts")
const load = (locale) =>
  JSON.parse(fs.readFileSync(new URL(`../templates/full/packages/i18n/src/messages/${locale}.json`, import.meta.url), "utf8"))
const [en, ar, tr] = ["en", "ar", "tr"].map((locale) => translator(locale, load(locale)))
/** Reads the digits whether the engine wrote 3 or ٣ (Arabic-Indic). */
const digits = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
const summary = (t, total) => digits(t("todos.summary", { total, page: 1, last: 2 }))

// [count, English, Arabic, Turkish]: one count for each of Arabic's six forms. Turkish keeps the noun singular after a number.
for (const [total, english, arabic, turkish] of [
  [0, "0 todos", "لا توجد مهام", "0 görev"],
  [1, "1 todo", "مهمة واحدة", "1 görev"],
  [2, "2 todos", "مهمتان", "2 görev"],
  [3, "3 todos", "3 مهام", "3 görev"],
  [11, "11 todos", "11 مهمة", "11 görev"],
  [100, "100 todos", "100 مهمة", "100 görev"],
]) {
  assert.equal(summary(en, total), `${english} · page 1 of 2`)
  assert.equal(summary(ar, total).split(" · ")[0], arabic, `Arabic plural for ${total}`)
  assert.equal(summary(tr, total), `${turkish} · sayfa 1 / 2`, `Turkish plural for ${total}`)
}

const keys = (node, path = []) =>
  typeof node === "string" ? [[path.join("."), node]] : Object.entries(node).flatMap(([k, v]) => keys(v, [...path, k]))
for (const [locale, t] of [["en", en], ["ar", ar], ["tr", tr]]) {
  for (const [key, text] of keys(load(locale))) {
    const values = Object.fromEntries([...text.matchAll(/\{(\w+)/g)].map((m) => [m[1], 2]))
    const written = t(key, values)
    assert.ok(written !== key && !written.includes("{"), `${locale} ${key}: ${written}`)
  }
}

const report = console.error
console.error = () => {} // the library also logs the wrong key
assert.equal(en("no.such.key"), "no.such.key")
console.error = report

console.log("smoke-plurals: all checks passed")
