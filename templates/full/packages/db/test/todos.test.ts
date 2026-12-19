import test from "node:test"
import assert from "node:assert/strict"
import { createTodo, deleteTodo, listTodos, updateTodo, type TodoListInput } from "../src/queries/todos"
import { makeUser } from "./helpers"

const list = (userId: string, input: Partial<TodoListInput> = {}) =>
  listTodos(userId, { page: 1, pageSize: 10, sort: "createdAt", dir: "desc", ...input })
const titles = async (userId: string, input: Partial<TodoListInput> = {}) => (await list(userId, input)).rows.map((row) => row.title)

test("a person sees their own todos and nobody else's", async () => {
  const [ann, ben] = [await makeUser(), await makeUser()]
  await createTodo(ann, { title: "Ann's todo" })
  await createTodo(ben, { title: "Ben's todo" })
  assert.deepEqual(await titles(ann), ["Ann's todo"])
  assert.deepEqual(await titles(ben), ["Ben's todo"])
})

test("another person cannot change or delete a todo", async () => {
  const [ann, ben] = [await makeUser(), await makeUser()]
  const mine = await createTodo(ann, { title: "Mine" })

  assert.equal(await updateTodo(ben, mine.id, { done: true }), null)
  assert.equal(await deleteTodo(ben, mine.id), false)
  assert.deepEqual((await list(ann)).rows.map((row) => [row.title, row.done]), [["Mine", false]], "still there, still not done")

  assert.equal((await updateTodo(ann, mine.id, { done: true }))?.done, true)
  assert.equal(await deleteTodo(ann, mine.id), true)
  assert.equal((await list(ann)).total, 0)
})

test("a change with nothing in it changes nothing", async () => {
  const ann = await makeUser()
  const mine = await createTodo(ann, { title: "Mine" })
  assert.equal(await updateTodo(ann, mine.id, {}), null)
})

test("pages never repeat or skip a row, and the total counts all of them", async () => {
  const ann = await makeUser()
  for (const n of [1, 2, 3, 4, 5]) await createTodo(ann, { title: `Todo ${n}` })
  const pages = await Promise.all([1, 2, 3].map((page) => list(ann, { page, pageSize: 2 })))
  assert.deepEqual(pages.map((p) => p.rows.length), [2, 2, 1])
  assert.ok(pages.every((p) => p.total === 5))
  assert.equal(new Set(pages.flatMap((p) => p.rows.map((row) => row.id))).size, 5)
})

test("a list can be sorted both ways", async () => {
  const ann = await makeUser()
  for (const title of ["b", "c", "a"]) await createTodo(ann, { title })
  assert.deepEqual(await titles(ann, { sort: "title", dir: "asc" }), ["a", "b", "c"])
  assert.deepEqual(await titles(ann, { sort: "title", dir: "desc" }), ["c", "b", "a"])
})

test("search finds a word in another form, and needs every word", async () => {
  const ann = await makeUser()
  await createTodo(ann, { title: "Buy two chargers" })
  await createTodo(ann, { title: "Buy bread" })
  assert.deepEqual(await titles(ann, { q: "charger" }), ["Buy two chargers"])
  assert.deepEqual(await titles(ann, { q: "buy bread" }), ["Buy bread"])
})

// @feature i18n
test("search reads Arabic and Turkish as themselves", async () => {
  const ann = await makeUser()
  await createTodo(ann, { title: "كتب جديدة" })
  await createTodo(ann, { title: "yeni kitaplar" })
  assert.deepEqual(await titles(ann, { q: "الكتب" }), ["كتب جديدة"]) // "the books" finds "books"
  assert.deepEqual(await titles(ann, { q: "kitap" }), ["yeni kitaplar"]) // "book" finds "books"
})
// @end

test("what is typed in the search box is never read as search syntax", async () => {
  const ann = await makeUser()
  await createTodo(ann, { title: "Buy bread" })
  for (const q of ["'); drop table todo; --", ":* & | ! ( ) <->", "%_\\", "a".repeat(100)]) await list(ann, { q })
  assert.equal((await list(ann)).total, 1, "the table is still there")
})
