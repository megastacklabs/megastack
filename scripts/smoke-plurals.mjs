// The phone's t(), without a phone or a server (needs `pnpm install` in templates/full).
//   English and Arabic plurals read right on an engine without Intl.PluralRules and Intl.Locale, which is what
//   Hermes (React Native) is; every sentence in both message files can be written; a wrong key shows the key.
import assert from "node:assert/strict"
import fs from "node:fs"

delete Intl.PluralRules
delete Intl.Locale
const { translator } = await import("../templates/full/apps/mobile/src/lib/translate.ts")
const load = (locale) =>
  JSON.parse(fs.readFileSync(new URL(`../templates/full/packages/i18n/src/messages/${locale}.json`, import.meta.url), "utf8"))
const [en, ar] = ["en", "ar"].map((locale) => translator(locale, load(locale)))
/** Reads the digits whether the engine wrote 3 or ٣ (Arabic-Indic). */
const digits = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
const summary = (t, total) => digits(t("todos.summary", { total, page: 1, last: 2 }))

// [count, English, Arabic]: one count for each of Arabic's six forms
for (const [total, english, arabic] of [
  [0, "0 todos", "لا توجد مهام"],
  [1, "1 todo", "مهمة واحدة"],
  [2, "2 todos", "مهمتان"],
  [3, "3 todos", "3 مهام"],
  [11, "11 todos", "11 مهمة"],
  [100, "100 todos", "100 مهمة"],
]) {
  assert.equal(summary(en, total), `${english} · page 1 of 2`)
  assert.equal(summary(ar, total).split(" · ")[0], arabic, `Arabic plural for ${total}`)
}

const keys = (node, path = []) =>
  typeof node === "string" ? [[path.join("."), node]] : Object.entries(node).flatMap(([k, v]) => keys(v, [...path, k]))
for (const [locale, t] of [["en", en], ["ar", ar]]) {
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
