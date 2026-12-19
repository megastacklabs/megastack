import test from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { freshEnv, hasMigrations, isLocalDatabase, nodeAtLeast, portHint, readEnv } from "./first-run-lib.mjs"

test("first-run only touches a database on this computer", () => {
  for (const url of [
    "postgresql://postgres:postgres@127.0.0.1:5432/app",
    "postgresql://postgres:postgres@localhost:15432/app?sslmode=disable",
    "postgres://u:p@[::1]:5432/app",
  ])
    assert.equal(isLocalDatabase(url), true, url)
  for (const url of [
    "postgresql://u:p@db.example.com:5432/app",
    "postgresql://u:p@localhost.example.com/app", // starts like localhost, is not
    "postgresql://u:p@127.0.0.1.example.com/app",
    "postgresql://u:localhost@db.example.com/app", // "localhost" only in the password
    "postgresql://u:p@db.example.com/127.0.0.1", // ...or only in the database name
    "",
    "not a url",
    undefined,
  ])
    assert.equal(isLocalDatabase(url), false, String(url))
})

test("a new .env gets its own sign-in secret, and nothing else changes", () => {
  const example = "A=1\r\nBETTER_AUTH_SECRET=change-me-change-me-change-me-change-me\r\nB=two words\r\n"
  const one = freshEnv(example)
  const two = freshEnv(example)
  assert.match(one, /^BETTER_AUTH_SECRET=[0-9a-f]{64}\r?$/m)
  assert.notEqual(one, two, "every project gets a different secret")
  assert.equal(one.replace(/BETTER_AUTH_SECRET=[0-9a-f]{64}/, "BETTER_AUTH_SECRET=X"), "A=1\r\nBETTER_AUTH_SECRET=X\r\nB=two words\r\n")
  // a secret somebody already chose is theirs
  const chosen = "BETTER_AUTH_SECRET=already-chosen-by-a-person-32-chars-long\n"
  assert.equal(freshEnv(chosen), chosen)
})

test("reading a setting out of .env", () => {
  const text = '# a comment\r\nDATABASE_URL="postgresql://u:p@127.0.0.1:5432/a"\r\nEMPTY=\r\nSINGLE=\'x y\'\r\nPLAIN=value\r\nPLAIN=later\r\n'
  assert.equal(readEnv(text, "DATABASE_URL"), "postgresql://u:p@127.0.0.1:5432/a")
  assert.equal(readEnv(text, "SINGLE"), "x y")
  assert.equal(readEnv(text, "PLAIN"), "later", "the last one wins, as in Node's own --env-file")
  assert.equal(readEnv(text, "EMPTY"), "")
  assert.equal(readEnv(text, "MISSING"), undefined)
  assert.equal(readEnv("# DATABASE_URL=nope\n", "DATABASE_URL"), undefined, "a commented line is not a setting")
})

test("the tables are migrated only when a migration creates them", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "first-run-"))
  const folder = (name, files) => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, name, file)), { recursive: true })
      writeFileSync(path.join(dir, name, file), text)
    }
    return path.join(dir, name)
  }
  try {
    assert.equal(hasMigrations(path.join(dir, "missing")), false)
    assert.equal(hasMigrations(folder("empty", { "readme.txt": "" })), false)
    // what a new project with search starts with: a journal and a migration that only turns an extension on
    const setupOnly = folder("setup-only", { "0000_search_setup.sql": "CREATE EXTENSION IF NOT EXISTS pg_trgm;", "meta/_journal.json": "{}" })
    assert.equal(hasMigrations(setupOnly), false, "a journal is not proof of tables")
    // what drizzle writes: upper case, in the second file
    const real = folder("real", {
      "0000_search_setup.sql": "CREATE EXTENSION IF NOT EXISTS pg_trgm;",
      "0001_tables.sql": 'CREATE TABLE "todo" (\n\t"id" uuid PRIMARY KEY\n);',
    })
    assert.equal(hasMigrations(real), true)
    assert.equal(hasMigrations(folder("lower", { "0000_x.sql": 'create  table "todo" (id uuid);' })), true, "any case, any spacing")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a taken port gets a plain answer with the setting to change", () => {
  const windows =
    "Error response from daemon: ports are not available: exposing port TCP 0.0.0.0:5432 -> 127.0.0.1:0: listen tcp 0.0.0.0:5432: bind: Only one usage of each socket address (protocol/network address/port) is normally permitted."
  const linux = "Error response from daemon: driver failed programming external connectivity: Bind for 0.0.0.0:6379 failed: port is already allocated"
  assert.match(portHint(windows) ?? "", /POSTGRES_PORT=15432.*DATABASE_URL/s, "the setting AND the address that must follow it")
  // older Docker versions say only this, with tcp4
  const older = "Error starting userland proxy: listen tcp4 0.0.0.0:5432: bind: Only one usage of each socket address (protocol/network address/port) is normally permitted."
  assert.match(portHint(older) ?? "", /POSTGRES_PORT=15432/)
  assert.match(portHint(linux) ?? "", /REDIS_PORT=16379.*REDIS_URL/s)
  const mailUi = portHint(linux.replace("6379", "8025")) ?? ""
  assert.match(mailUi, /MAILPIT_UI_PORT=18025/)
  assert.doesNotMatch(mailUi, /_URL/, "the mail screen's port is in no address in .env")
  assert.match(portHint(linux.replace("6379", "3333")) ?? "", /3333/, "a port we have no setting for is still named")
  assert.equal(portHint("manifest for some/image:latest not found"), null)
  assert.equal(portHint(""), null)
})

test("the Node version check", () => {
  assert.equal(nodeAtLeast("26.5.0", ">=24"), true)
  assert.equal(nodeAtLeast("24.0.0", ">=24"), true)
  assert.equal(nodeAtLeast("22.14.0", ">=24"), false)
  assert.equal(nodeAtLeast("22.14.0", undefined), true, "no rule means no check")
})
