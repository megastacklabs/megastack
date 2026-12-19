import { and, asc, count, desc, eq, ilike, inArray, max, sql, type SQL } from "drizzle-orm"
import { alias, unionAll } from "drizzle-orm/pg-core"
import { db } from "../client"
import { FOLD_FROM, FOLD_TO, fold, product, productText } from "../schema/product"
import { partOf } from "./search"

/**
 * The product search, in two steps.
 *
 * 1. Matches: EVERY word typed, as the same word in any form or as the start of a word, in the name or the
 *    description (the name ranks higher), in the page's language or English. Or any part of a product's code.
 * 2. Only when that finds nothing: names that are CLOSE to what was typed (trigram similarity, for typos), and the
 *    answer says `close: true` so the page can say so.
 *
 * Without words it lists everything by name. It checks no permission: the page and the route do that.
 */

export type ProductHit = { id: string; code: string; name: string; description: string | null }
export type ProductSearchInput = { q: string; locale: string; page: number; pageSize: number }
export type ProductSearchResult = { items: ProductHit[]; total: number; close: boolean }

/** How alike a name must be to count as a typo of what was typed, 0 to 1. Lower finds more, and more nonsense. */
const CLOSE_ENOUGH = 0.45

const DROPPED = FOLD_FROM.slice(FOLD_TO.length)

/** The words of a search: letters and digits only, so nothing typed is ever read as search syntax. */
const wordsOf = (q: string) =>
  (q.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [])
    // a "word" of nothing but vowel marks or stretching lines would leave an empty search term
    .filter((word) => [...word].some((char) => !DROPPED.includes(char) && /[\p{L}\p{N}]/u.test(char)))
    .slice(0, 8)

/** One word: itself in any form (one line per language of the app), or the start of a longer word. */
const wordQuery = (word: string) =>
  sql.join(
    [
      sql`websearch_to_tsquery('english', ${word})`,
      // @feature i18n
      sql`websearch_to_tsquery('arabic', ${word})`,
      sql`websearch_to_tsquery('turkish', ${word})`,
      // @end
      sql`to_tsquery('simple', ${fold(sql`${word}`)} || ':*')`,
    ],
    sql` || `
  )

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
/** The ids that matched, each with a score: higher comes first. */
type Hits = ReturnType<typeof matches>

const matches = (tx: Tx, q: string, languages: string[]) => {
  const words = wordsOf(q)
  const all: SQL = words.length
    ? sql.join(
        words.map((word) => sql`(${wordQuery(word)})`),
        sql` && `
      )
    : sql`''::tsquery`

  const text = tx
    .select({
      id: sql<string>`${productText.productId}`.as("hit_id"),
      score: sql<number>`ts_rank(${productText.search}, ${all})`.as("score"),
    })
    .from(productText)
    .where(and(inArray(productText.locale, languages), sql`${productText.search} @@ (${all})`))
  // Codes get their own query: one condition across both tables could use neither index.
  const code = tx
    .select({ id: sql<string>`${product.id}`.as("hit_id"), score: sql<number>`2`.as("score") })
    .from(product)
    .where(ilike(product.code, partOf(q)))
  const both = unionAll(text, code).as("both")
  return tx.select({ id: both.id, score: max(both.score).as("best") }).from(both).groupBy(both.id).as("hits")
}

const closeMatches = (tx: Tx, q: string, languages: string[]): Hits => {
  const typed = fold(sql`${q}`)
  return tx
    .select({
      id: sql<string>`${productText.productId}`.as("hit_id"),
      score: sql<number>`max(word_similarity(${typed}, ${productText.nameFolded}))`.as("best"),
    })
    .from(productText)
    .where(and(inArray(productText.locale, languages), sql`${productText.nameFolded} %> ${typed}`))
    .groupBy(productText.productId)
    .as("hits") as unknown as Hits
}

const local = alias(productText, "local")
const english = alias(productText, "english")

/** One page of products in the page's language (English where there is no translation): `hits` only, or all. */
async function pageOf(tx: Tx, hits: Hits | null, { locale, page, pageSize }: ProductSearchInput) {
  const name = sql<string>`coalesce(${local.name}, ${english.name}, ${product.code})`
  const query = tx
    .select({
      id: product.id,
      code: product.code,
      name,
      description: sql<string | null>`coalesce(${local.description}, ${english.description})`,
    })
    .from(product)
    .leftJoin(local, and(eq(local.productId, product.id), eq(local.locale, locale)))
    .leftJoin(english, and(eq(english.productId, product.id), eq(english.locale, "en")))
    .$dynamic()
  const counted = tx.select({ total: count() }).from(product).$dynamic()
  if (hits) {
    query.innerJoin(hits, eq(hits.id, product.id))
    counted.innerJoin(hits, eq(hits.id, product.id))
  }
  const items: ProductHit[] = await query
    // id breaks ties, so a page never repeats or skips a row
    .orderBy(...(hits ? [desc(hits.score)] : []), asc(name), asc(product.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  const [totals] = await counted
  return { items, total: totals?.total ?? 0 }
}

export function searchProducts(input: ProductSearchInput): Promise<ProductSearchResult> {
  const q = input.q.trim()
  const languages = [...new Set([input.locale, "en"])]
  return db.transaction(async (tx) => {
    // for this search only: no log line for a word like "the", and the typo threshold
    await tx.execute(sql`set local client_min_messages = warning`)
    await tx.execute(sql.raw(`set local pg_trgm.word_similarity_threshold = ${CLOSE_ENOUGH}`))

    if (!q) return { ...(await pageOf(tx, null, input)), close: false }
    const exact = await pageOf(tx, matches(tx, q, languages), input)
    // one or two characters are too little to guess a typo from
    if (exact.total > 0 || q.length < 3) return { ...exact, close: false }
    const near = await pageOf(tx, closeMatches(tx, q, languages), input)
    return { ...near, close: near.total > 0 }
  })
}
