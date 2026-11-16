import { and, count, desc, eq } from "drizzle-orm"
import { db } from "../client"
import { media } from "../schema/media"

/** Reads and writes of the `media` table: used by the web (upload + list) and by the worker (progress). */

export async function createMedia(userId: string, input: { id?: string; name: string; originalKey: string }) {
  const [row] = await db
    .insert(media)
    .values({ ...(input.id ? { id: input.id } : {}), userId, name: input.name, originalKey: input.originalKey })
    .returning()
  return row!
}

export async function listMedia(userId: string, input: { page: number; pageSize: number }) {
  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(media)
      .where(eq(media.userId, userId))
      .orderBy(desc(media.createdAt), desc(media.id))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    db.select({ total: count() }).from(media).where(eq(media.userId, userId)),
  ])
  return { rows, total: totals?.total ?? 0 }
}

export async function getMedia(id: string) {
  const [row] = await db.select().from(media).where(eq(media.id, id))
  return row ?? null
}

/** Only the worker calls these two: it knows the picture's real size and which copies exist. */
export async function markMediaReady(id: string, input: { width: number; height: number; sizes: number[] }) {
  await db.update(media).set({ status: "ready", ...input }).where(eq(media.id, id))
}

export async function markMediaFailed(id: string) {
  await db.update(media).set({ status: "failed" }).where(eq(media.id, id))
}

/** Scoped to the owner: returns what was removed (the keys to delete from storage), or null. */
export async function deleteMedia(userId: string, id: string) {
  const [row] = await db
    .delete(media)
    .where(and(eq(media.id, id), eq(media.userId, userId)))
    .returning()
  return row ?? null
}
