import { sql, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

/**
 * What a table's search field uses. Full-text search finds whole words, in any order and any form ("charger" finds
 * "chargers"), not pieces of a word.
 *
 * `config` is the language the text is read in; `simple` is for names (no stemming, no ignored words). It is written
 * into the SQL, not sent as a parameter: Postgres uses an index only when the query repeats its expression exactly.
 */
export const matches = (config: "english" | "arabic" | "turkish" | "simple", column: AnyPgColumn, q: string): SQL => {
  const language = sql.raw(`'${config}'`)
  return sql`to_tsvector(${language}, ${column}) @@ websearch_to_tsquery(${language}, ${q})`
}

/** For codes and email addresses, which are not words: any part of one, with `%` and `_` matched as themselves. */
export const partOf = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`
