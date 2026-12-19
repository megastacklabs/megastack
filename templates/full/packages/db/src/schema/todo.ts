import { sql } from "drizzle-orm"
import { boolean, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
import { user } from "./auth"

/** The example table: one person's to-do items. Delete it (and queries/todos.ts) when you start your own. */
export const todo = pgTable(
  "todo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // A Better Auth user id is random TEXT, not a uuid.
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    done: boolean("done").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("todo_user_created_idx").on(t.userId, t.createdAt),
    // The search field's indexes, one per language: the same expression as `matches()` in queries/search.ts.
    index("todo_title_english_idx").using("gin", sql`to_tsvector('english', ${t.title})`),
    // @feature i18n
    index("todo_title_arabic_idx").using("gin", sql`to_tsvector('arabic', ${t.title})`),
    index("todo_title_turkish_idx").using("gin", sql`to_tsvector('turkish', ${t.title})`),
    // @end
  ]
)
