import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
import { user } from "./auth"

export const MEDIA_STATUS = ["processing", "ready", "failed"] as const
export type MediaStatus = (typeof MEDIA_STATUS)[number]

/**
 * One uploaded picture. The browser uploads the ORIGINAL straight to object storage; the worker then makes
 * web-sized copies and moves `status` from "processing" to "ready" (or "failed").
 */
export const media = pgTable(
  "media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The file name the person chose, for display only: never used to build a storage key. */
    name: text("name").notNull(),
    /** Where the original is in the bucket. Always OURS (`uploads/<user>/<uuid>`), never from the file name. */
    originalKey: text("original_key").notNull(),
    status: text("status").$type<MediaStatus>().notNull().default("processing"),
    /** The original's size in pixels, filled in by the worker. */
    width: integer("width"),
    height: integer("height"),
    /** The widths of the copies the worker made: `images/<id>/w<width>.webp`. */
    sizes: integer("sizes").array(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("media_user_created_idx").on(t.userId, t.createdAt)]
)
