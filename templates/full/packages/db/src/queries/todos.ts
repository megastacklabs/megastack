import { and, asc, count, desc, eq, or } from "drizzle-orm"
import { db } from "../client"
import { todo } from "../schema/todo"
import { matches } from "./search"

/**
 * The ONE place that reads and writes todos. The Hono API, the Next.js pages and server actions
 * and the mobile app (through the API) all call these, so a rule lives here once.
 * Every query is scoped to `userId`: a person can never reach another person's row.
 */

export type TodoSort = "createdAt" | "title" | "done"
export type TodoListInput = {
  page: number
  pageSize: number
  sort: TodoSort
  dir: "asc" | "desc"
  q?: string
}

const sortColumn = { createdAt: todo.createdAt, title: todo.title, done: todo.done } as const

export async function listTodos(userId: string, input: TodoListInput) {
  // Full-text search, in every language of the app: a title can be written in any of them.
  const search = input.q
    ? or(
        matches("english", todo.title, input.q),
        // @feature i18n
        matches("arabic", todo.title, input.q),
        matches("turkish", todo.title, input.q)
        // @end
      )
    : undefined
  const where = and(eq(todo.userId, userId), search)
  const order = input.dir === "asc" ? asc(sortColumn[input.sort]) : desc(sortColumn[input.sort])

  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(todo)
      .where(where)
      // id breaks ties, so a page never repeats or skips a row
      .orderBy(order, desc(todo.id))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    db.select({ total: count() }).from(todo).where(where),
  ])
  return { rows, total: totals?.total ?? 0 }
}

export async function createTodo(userId: string, input: { title: string }) {
  const [row] = await db.insert(todo).values({ userId, title: input.title }).returning()
  return row!
}

/** Returns the updated row, or null when it is not this person's (or does not exist). */
export async function updateTodo(
  userId: string,
  id: string,
  patch: { title?: string; done?: boolean }
) {
  if (patch.title === undefined && patch.done === undefined) return null
  const [row] = await db
    .update(todo)
    .set(patch)
    .where(and(eq(todo.id, id), eq(todo.userId, userId)))
    .returning()
  return row ?? null
}

export async function deleteTodo(userId: string, id: string) {
  const rows = await db
    .delete(todo)
    .where(and(eq(todo.id, id), eq(todo.userId, userId)))
    .returning({ id: todo.id })
  return rows.length > 0
}
