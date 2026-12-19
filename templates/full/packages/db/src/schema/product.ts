import { sql, type SQL } from "drizzle-orm"
import { customType, index, pgTable, primaryKey, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core"

/**
 * The example behind the product search (queries/products.ts). Postgres keeps both search columns up to date itself,
 * so code that writes a product never thinks about search. Needs the `pg_trgm` extension (the first migration).
 */

// Characters that people type in more than one way. `translate` turns each into the one at the same place in FOLD_TO
// and DROPS the rest: Arabic alif and ta marbuta spellings, Arabic digits, Turkish letters (so "sarj" finds "şarj",
// and "ı" and "İ" are both "i"), Arabic vowel marks and the stretching line, and the dot (U+0307) that some
// databases leave behind when they lowercase "İ".
export const FOLD_FROM =
  "أإآةى٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹" + "ışğüöçİâîû" + "ـًٌٍَُِّْٰ" + "\u0307"
export const FOLD_TO = "اااهي01234567890123456789" + "isguociaiu"

/** Text as the search compares it. Both the stored columns and what a person types go through this. */
export const fold = (value: SQL | AnyPgColumn): SQL =>
  sql`translate(lower(${value}::text), ${sql.raw(`'${FOLD_FROM}'`)}, ${sql.raw(`'${FOLD_TO}'`)})`

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" })

export const product = pgTable(
  "product",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** What is printed on the box. Searched by any part of it. */
    code: text("code").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("product_code_trgm_idx").using("gin", t.code.op("gin_trgm_ops"))]
)

/** A product's words, one row per language. */
export const productText = pgTable(
  "product_text",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    /** The name as typos are compared with it. */
    nameFolded: text("name_folded")
      .notNull()
      .generatedAlwaysAs((): SQL => fold(productText.name)),
    /**
     * Every word, twice: read in the row's language (so "chargers" finds "charger") and as typed (so "charg" finds it
     * too). The name weighs more (A) than the description (B). A missing description counts as empty.
     */
    search: tsvector("search").generatedAlwaysAs((): SQL => {
      // One line per language of the app. After changing anything here, drizzle-kit re-adds this column WITHOUT its
      // index: put the CREATE INDEX line back into the new migration yourself.
      const language = sql.join(
        [
          sql`case ${productText.locale}`,
          sql`when 'en' then 'english'::regconfig`,
          // @feature i18n
          sql`when 'ar' then 'arabic'::regconfig`,
          sql`when 'tr' then 'turkish'::regconfig`,
          // @end
          sql`else 'simple'::regconfig end`,
        ],
        sql` `
      )
      const description = sql`coalesce(${productText.description}, '')`
      return sql.join(
        [
          sql`setweight(to_tsvector(${language}, ${productText.name}), 'A')`,
          sql`setweight(to_tsvector('simple', ${fold(productText.name)}), 'A')`,
          sql`setweight(to_tsvector(${language}, ${description}), 'B')`,
          sql`setweight(to_tsvector('simple', ${fold(description)}), 'B')`,
        ],
        sql` || `
      )
    }),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.locale] }),
    index("product_text_search_idx").using("gin", t.search),
    index("product_text_name_trgm_idx").using("gin", t.nameFolded.op("gin_trgm_ops")),
  ]
)
