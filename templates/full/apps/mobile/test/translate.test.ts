import test, { before } from "node:test"
import assert from "node:assert/strict"
import { loadMessages, locales } from "@workspace/i18n"

/**
 * What `t()` does on the phone, without a phone. Hermes (React Native's engine) has no Intl.PluralRules and no
 * Intl.Locale, so both are removed here before `translate.ts` loads: a language that has no plural-rules line in that
 * file fails these tests, as it would on a phone.
 */
let translator: typeof import("../src/lib/translate").translator
before(async () => {
  Reflect.deleteProperty(Intl, "PluralRules")
  Reflect.deleteProperty(Intl, "Locale")
  ;({ translator } = await import("../src/lib/translate"))
})

const t = (locale: string) => translator(locale, loadMessages(locale as (typeof locales)[number]))
/** Reads the digits whether the engine wrote 3 or ٣ (Arabic-Indic). */
const digits = (text: string) => text.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d).toString())
const summary = (locale: string, total: number) => digits(t(locale)("todos.summary", { total, page: 1, last: 2 })).split(" · ")[0]

// [count, English, Arabic, Turkish]: one count for each of Arabic's six forms. Turkish keeps the noun singular.
const counts: [number, string, string, string][] = [
  [0, "0 todos", "لا توجد مهام", "0 görev"],
  [1, "1 todo", "مهمة واحدة", "1 görev"],
  [2, "2 todos", "مهمتان", "2 görev"],
  [3, "3 todos", "3 مهام", "3 görev"],
  [11, "11 todos", "11 مهمة", "11 görev"],
  [100, "100 todos", "100 مهمة", "100 görev"],
]

test("English plurals read right", () => {
  for (const [total, english] of counts) assert.equal(summary("en", total), english)
})

test("Arabic plurals read right: six forms", () => {
  for (const [total, , arabic] of counts) assert.equal(summary("ar", total), arabic, `Arabic plural for ${total}`)
})

test("Turkish plurals read right", () => {
  for (const [total, , , turkish] of counts) assert.equal(summary("tr", total), turkish, `Turkish plural for ${total}`)
})

test("every sentence of every language can be written", () => {
  const flat = (node: unknown, path: string[] = []): [string, string][] =>
    typeof node === "string" ? [[path.join("."), node]] : Object.entries(node as object).flatMap(([k, v]) => flat(v, [...path, k]))
  for (const locale of locales) {
    for (const [key, text] of flat(loadMessages(locale))) {
      const values = Object.fromEntries([...text.matchAll(/\{(\w+)/g)].map((m) => [m[1]!, 2]))
      const written = t(locale)(key, values)
      assert.ok(written !== key && !written.includes("{"), `${locale} ${key}: ${written}`)
    }
  }
})

test("a wrong key shows the key", () => {
  const report = console.error
  console.error = () => {} // the library also logs the wrong key
  assert.equal(t("en")("no.such.key"), "no.such.key")
  console.error = report
})
