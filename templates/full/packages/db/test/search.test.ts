import test, { before } from "node:test"
import assert from "node:assert/strict"
import { db } from "../src/client"
import { product, productText } from "../src/schema/product"
import { searchProducts } from "../src/queries/products"
import "./helpers"

type Words = [name: string, description: string | null]
/** A handful of products, in each language of the app (the full sample set is `pnpm --filter @workspace/db seed-products`). */
const sample: Record<string, Record<string, Words>> = {
  "CHG-20W": {
    en: ["USB-C wall charger 20W", "Fast charging for phones and tablets."],
    // @feature i18n
    ar: ["شاحن جداري USB-C بقوة 20 واط", "شحن سريع للهواتف والأجهزة اللوحية."],
    tr: ["USB-C duvar şarj cihazı 20W", "Telefon ve tabletler için hızlı şarj."],
    // @end
  },
  "CHG-QI": { en: ["Wireless charging pad", "Set your phone down and it charges."] },
  "AUD-HP1": {
    en: ["Wireless headphones", "Over-ear Bluetooth headphones with noise cancelling."],
    // @feature i18n
    ar: ["سماعات لاسلكية", "سماعات رأس بلوتوث مع عزل الضوضاء."],
    tr: ["Kablosuz kulaklık", "Gürültü engelleme özellikli kulak üstü Bluetooth kulaklık."],
    // @end
  },
  "KEY-MEC": {
    en: ["Mechanical keyboard", "Switches you can change without tools."],
    // @feature i18n
    ar: ["لوحة مفاتيح ميكانيكية", "مفاتيح تبدّلها بدون أدوات."],
    tr: ["Mekanik klavye", "Tuşlarını araç olmadan değiştirebilirsiniz."],
    // @end
  },
  "MOU-WL1": { en: ["Wireless mouse", "Quiet clicks and a battery that lasts months."] },
  "CAS-PHN": {
    en: ["Phone case", "Slim and clear."],
    // @feature i18n
    tr: ["Telefon kılıfı", "İnce ve şeffaf."],
    // @end
  },
  "ADP-TRV": { en: ["Travel adapter", "One plug for many countries, in a hard case."] },
}

before(async () => {
  const rows = await db.insert(product).values(Object.keys(sample).map((code) => ({ code }))).returning()
  await db.insert(productText).values(
    rows.flatMap(({ id, code }) =>
      Object.entries(sample[code]!).map(([locale, [name, description]]) => ({ productId: id, locale, name, description }))
    )
  )
})

const ask = (q: string, locale = "en") => searchProducts({ q, locale, page: 1, pageSize: 10 })
const codes = async (q: string, locale = "en") => (await ask(q, locale)).items.map((p) => p.code)
/** A real match, not rescued by the typo fallback. */
async function finds(q: string, code: string, locale = "en") {
  const result = await ask(q, locale)
  assert.equal(result.close, false, `"${q}" should match exactly, not as a typo`)
  assert.ok(result.items.some((p) => p.code === code), `"${q}" should find ${code}, found ${result.items.map((p) => p.code)}`)
}

test("half a word, another form of a word, and part of a code all find it", async () => {
  await finds("keyb", "KEY-MEC")
  await finds("chargers", "CHG-20W")
  await finds("hg-20", "CHG-20W")
})

test("every word must match, in any order", async () => {
  assert.deepEqual(await codes("pad wireless"), ["CHG-QI"])
  assert.deepEqual((await codes("wireless")).sort(), ["AUD-HP1", "CHG-QI", "MOU-WL1"])
})

test("a name match comes before a description match", async () => {
  const found = await codes("case")
  assert.equal(found[0], "CAS-PHN")
  assert.ok(found.includes("ADP-TRV"), "the description is searched too")
})

test("a typo finds the close name, and the answer says so", async () => {
  const typo = await ask("keybord")
  assert.equal(typo.close, true)
  assert.ok(typo.items.some((p) => p.code === "KEY-MEC"))
  assert.deepEqual(await ask("qqzzxv"), { items: [], total: 0, close: false })
})

test("what is typed is never read as search syntax", async () => {
  for (const q of ["'); drop table product; --", ":*&|!()<->", "ـــ", "%_\\", "the", "a".repeat(100)]) await ask(q)
  await finds("keyb", "KEY-MEC")
})

// @feature i18n
test("Arabic words, spellings and a typo", async () => {
  await finds("سماعات", "AUD-HP1", "ar")
  await finds("لوحه", "KEY-MEC", "ar") // stored with ة
  assert.ok((await codes("سماعت", "ar")).includes("AUD-HP1"), "an Arabic typo")
})

test("Turkish words, and the letters people type without their marks", async () => {
  await finds("kulaklık", "AUD-HP1", "tr")
  await finds("kulaklik", "AUD-HP1", "tr") // without the dotless ı
  await finds("sarj", "CHG-20W", "tr") // stored with ş
  await finds("ince", "CAS-PHN", "tr") // stored as "İnce", with a capital dotted İ
  await finds("klavyeler", "KEY-MEC", "tr") // another form: klavye + ler
  assert.ok((await codes("kulaklk", "tr")).includes("AUD-HP1"), "a Turkish typo")
})

test("an English word on another language's page answers with that language's name", async () => {
  assert.match((await ask("headphones", "ar")).items.find((p) => p.code === "AUD-HP1")?.name ?? "", /سماعات/)
  assert.match((await ask("headphones", "tr")).items.find((p) => p.code === "AUD-HP1")?.name ?? "", /kulaklık/)
})
// @end
