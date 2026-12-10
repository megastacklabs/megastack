import { asc, count, desc, ilike, or } from "drizzle-orm"
import { db } from "../client"
import { user } from "../schema/auth"
import { matches, partOf } from "./search"

/**
 * The Users page's table: paging, sorting on three columns, and search by name or part of an email, all in Postgres.
 * It checks no permission itself: the page does that (`user:list`) before it calls.
 */

export type UserSort = "name" | "email" | "createdAt"
export type UserListInput = { page: number; pageSize: number; sort: UserSort; dir: "asc" | "desc"; q?: string }

const sortColumn = { name: user.name, email: user.email, createdAt: user.createdAt } as const

export async function listUsers(input: UserListInput) {
  // ponytail: no search index, because `pnpm auth:generate` rewrites the auth tables. Fine for thousands of accounts.
  const where = input.q ? or(matches("simple", user.name, input.q), ilike(user.email, partOf(input.q))) : undefined
  const order = input.dir === "asc" ? asc(sortColumn[input.sort]) : desc(sortColumn[input.sort])

  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        role: user.role,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(where)
      // id breaks ties, so a page never repeats or skips a row
      .orderBy(order, desc(user.id))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    db.select({ total: count() }).from(user).where(where),
  ])
  return { rows, total: totals?.total ?? 0 }
}
