import test from "node:test"
import assert from "node:assert/strict"
import { todoIdParam, todoInput, todoListQuery, todoPatch } from "../src/todos"

/** The messages of a failed parse: codes, which each client translates. */
const codes = (result: { success: boolean; error?: { issues: { message: string }[] } }) => result.error?.issues.map((i) => i.message)

test("a title is trimmed and cannot be empty", () => {
  assert.equal(todoInput.parse({ title: "  Buy milk  " }).title, "Buy milk")
  assert.deepEqual(codes(todoInput.safeParse({ title: "   " })), ["TITLE_REQUIRED"])
})

test("a title has a limit of 200 characters", () => {
  assert.ok(todoInput.safeParse({ title: "a".repeat(200) }).success)
  assert.deepEqual(codes(todoInput.safeParse({ title: "a".repeat(201) })), ["TITLE_TOO_LONG"])
})

test("a change must change something", () => {
  assert.deepEqual(codes(todoPatch.safeParse({})), ["NOTHING_TO_CHANGE"])
  assert.ok(todoPatch.safeParse({ done: false }).success)
})

test("a list query arrives as text and gets defaults and limits", () => {
  assert.deepEqual(todoListQuery.parse({}), { page: 1, pageSize: 10, sort: "createdAt", dir: "desc" })
  assert.deepEqual(todoListQuery.parse({ page: "2", pageSize: "5" }), { page: 2, pageSize: 5, sort: "createdAt", dir: "desc" })
  assert.equal(todoListQuery.safeParse({ pageSize: "101" }).success, false, "at most 100 to a page")
  assert.equal(todoListQuery.safeParse({ sort: "password" }).success, false, "only the columns the table offers")
})

test("an id must look like an id", () => {
  assert.equal(todoIdParam.safeParse({ id: "nope" }).success, false)
  assert.ok(todoIdParam.safeParse({ id: "0b0c8c1e-6f43-4a39-9a3a-1f6f3f2f6f10" }).success)
})
