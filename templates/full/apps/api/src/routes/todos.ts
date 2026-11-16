import { Hono } from "hono"
import { ErrorCode, todoIdParam, todoInput, todoListQuery, todoPatch } from "@workspace/contracts"
import { createTodo, deleteTodo, listTodos, updateTodo } from "@workspace/db/queries/todos"
// @feature worker
import { enqueueTodoCreated } from "@workspace/queue/producer"
// @end
import { validate } from "../lib/validate"
import { sessionMiddleware, signedIn, type SessionVars } from "../middleware/session"

/**
 * The same four operations the web dashboard's server actions call, over HTTP for the mobile app and other clients.
 * Validation = the shared contracts; data = the shared db queries.
 */
export const todos = new Hono<{ Variables: SessionVars }>()
  .use(sessionMiddleware, signedIn)

  .get("/", validate("query", todoListQuery), async (c) => {
    const page = await listTodos(c.get("user")!.id, c.req.valid("query"))
    return c.json(page)
  })

  .post("/", validate("json", todoInput), async (c) => {
    const user = c.get("user")!
    const row = await createTodo(user.id, c.req.valid("json"))
    // @feature worker
    // Background work: a failure here must not fail the request (the todo IS saved), so it is only logged.
    void enqueueTodoCreated({ todoId: row.id, userId: user.id, title: row.title }).catch((error) =>
      console.error("[queue] could not queue the todo-created job", error instanceof Error ? error.message : error)
    )
    // @end
    return c.json(row, 201)
  })

  .patch("/:id", validate("param", todoIdParam), validate("json", todoPatch), async (c) => {
    const row = await updateTodo(c.get("user")!.id, c.req.valid("param").id, c.req.valid("json"))
    return row ? c.json(row) : c.json({ code: ErrorCode.NOT_FOUND }, 404)
  })

  .delete("/:id", validate("param", todoIdParam), async (c) => {
    const removed = await deleteTodo(c.get("user")!.id, c.req.valid("param").id)
    return removed ? c.body(null, 204) : c.json({ code: ErrorCode.NOT_FOUND }, 404)
  })
