"use server"

import { revalidatePath } from "next/cache"
import { ErrorCode, fieldMessages, todoIdParam, todoInput, todoPatch } from "@workspace/contracts"
import { createTodo, deleteTodo, updateTodo } from "@workspace/db/queries/todos"
// @feature worker
import { enqueueTodoCreated } from "@workspace/queue/producer"
// @end
import { requireSession } from "@/lib/session"

/**
 * Server actions are public POST endpoints: anyone with a session cookie can call them with any input.
 * So each one (1) asks who is calling, (2) validates with the shared contracts, (3) scopes the query to that person.
 *
 * A failure is a CODE (`error: "NOT_FOUND"`, `fields: { title: "TITLE_REQUIRED" }`), never English text: the
 * client translates it into the language of the page.
 */
export type ActionResult = { ok: true } | { ok: false; fields?: Record<string, string>; error?: ErrorCode }

const PATH = "/dashboard/todos"

export async function createTodoAction(input: unknown): Promise<ActionResult> {
  const user = await requireSession(PATH)
  const parsed = todoInput.safeParse(input)
  if (!parsed.success) return { ok: false, fields: fieldMessages(parsed.error) }

  const row = await createTodo(user.id, parsed.data)
  // @feature worker
  // Background work: a failure here must not fail the request (the todo IS saved), so it is only logged.
  void enqueueTodoCreated({ todoId: row.id, userId: user.id, title: row.title }).catch((error) =>
    console.error("[queue] could not queue the todo-created job", error instanceof Error ? error.message : error)
  )
  // @end
  revalidatePath(PATH)
  return { ok: true }
}

export async function updateTodoAction(id: unknown, patch: unknown): Promise<ActionResult> {
  const user = await requireSession(PATH)
  const params = todoIdParam.safeParse({ id })
  const parsed = todoPatch.safeParse(patch)
  if (!params.success) return { ok: false, error: ErrorCode.NOT_FOUND }
  if (!parsed.success) return { ok: false, fields: fieldMessages(parsed.error) }

  const row = await updateTodo(user.id, params.data.id, parsed.data)
  if (!row) return { ok: false, error: ErrorCode.NOT_FOUND }
  revalidatePath(PATH)
  return { ok: true }
}

export async function deleteTodoAction(id: unknown): Promise<ActionResult> {
  const user = await requireSession(PATH)
  const params = todoIdParam.safeParse({ id })
  if (!params.success) return { ok: false, error: ErrorCode.NOT_FOUND }

  const removed = await deleteTodo(user.id, params.data.id)
  if (!removed) return { ok: false, error: ErrorCode.NOT_FOUND }
  revalidatePath(PATH)
  return { ok: true }
}
