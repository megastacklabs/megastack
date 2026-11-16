import * as z from "zod"

/**
 * The example resource. The REST route (apps/api), the server action (apps/web) and the
 * mobile app all validate with THESE schemas.
 */

// Messages are codes (see auth.ts): the client translates them.
export const todoInput = z.object({
  title: z.string().trim().min(1, "TITLE_REQUIRED").max(200, "TITLE_TOO_LONG"),
})
export type TodoInput = z.infer<typeof todoInput>

export const todoPatch = z
  .object({
    title: z.string().trim().min(1, "TITLE_REQUIRED").max(200, "TITLE_TOO_LONG").optional(),
    done: z.boolean().optional(),
  })
  .refine((v) => v.title !== undefined || v.done !== undefined, "NOTHING_TO_CHANGE")
export type TodoPatch = z.infer<typeof todoPatch>

/** Query string of a list: every value arrives as text, so numbers are coerced. */
export const todoListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  sort: z.enum(["createdAt", "title", "done"]).default("createdAt"),
  dir: z.enum(["asc", "desc"]).default("desc"),
  q: z.string().trim().max(100).optional(),
})
export type TodoListQuery = z.infer<typeof todoListQuery>

// guid, not uuid: Zod 4's `uuid` checks the version bits, Postgres's `uuid` column does not.
export const todoIdParam = z.object({ id: z.guid() })

export type Todo = {
  id: string
  title: string
  done: boolean
  createdAt: string
}
export type TodoPage = { rows: Todo[]; total: number }
