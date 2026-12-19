import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { db } from "../src/client"
import { user } from "../src/schema/auth"
import { listUsers } from "../src/queries/users"
import "./helpers"

/** Accounts with a word of their own in the name and the email, so a test finds them among everyone else's. */
async function makeGroup(names: string[]) {
  const word = `grp${randomUUID().slice(0, 8)}`
  for (const name of names) await db.insert(user).values({ id: randomUUID(), name: `${name} ${word}`, email: `${name.toLowerCase()}.${word}@example.com` })
  return word
}
const list = (q: string, input: Partial<Parameters<typeof listUsers>[0]> = {}) =>
  listUsers({ page: 1, pageSize: 10, sort: "name", dir: "asc", q, ...input })

test("the users table is sorted, in both directions", async () => {
  const word = await makeGroup(["Bea", "Cy", "Al"])
  assert.deepEqual((await list(word)).rows.map((row) => row.name.split(" ")[0]), ["Al", "Bea", "Cy"])
  assert.deepEqual((await list(word, { dir: "desc" })).rows.map((row) => row.name.split(" ")[0]), ["Cy", "Bea", "Al"])
})

test("pages never repeat or skip a row", async () => {
  const word = await makeGroup(["A", "B", "C", "D", "E"])
  const pages = await Promise.all([1, 2, 3].map((page) => list(word, { page, pageSize: 2 })))
  assert.deepEqual(pages.map((p) => p.rows.length), [2, 2, 1])
  assert.equal(new Set(pages.flatMap((p) => p.rows.map((row) => row.id))).size, 5)
  assert.ok(pages.every((p) => p.total === 5))
})

test("search finds part of an email, and typed text is never search syntax", async () => {
  const word = await makeGroup(["Zed"])
  assert.equal((await list(`zed.${word.slice(0, 6)}`)).total, 1)
  for (const q of ["'); drop table user; --", ":* & | ! ( )", "%_\\"]) await list(q)
  assert.equal((await list(word)).total, 1, "the table is still there")
})
