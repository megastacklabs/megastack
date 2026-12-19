import test from "node:test"
import assert from "node:assert/strict"
import { DEMO_ADMIN_EMAIL, DEMO_USER_EMAIL, demoResetAllowed, isDemoLogin } from "../src/demo"

test("the reset needs the switch to be exactly \"true\"", () => {
  const url = "postgresql://postgres:postgres@127.0.0.1:5432/shop_demo"
  assert.equal(demoResetAllowed("true", url), true)
  for (const off of [undefined, "", "false", "TRUE", "1", "yes", " true"]) assert.equal(demoResetAllowed(off, url), false, `switch ${JSON.stringify(off)}`)
})

test("the reset needs a database whose name ends with _demo", () => {
  const at = (database: string) => demoResetAllowed("true", `postgresql://postgres:postgres@127.0.0.1:5432/${database}`)
  assert.equal(at("shop_demo"), true)
  assert.equal(at("shop"), false)
  assert.equal(at("shop_demo_test"), false)
  assert.equal(at("demo"), false, "a name that is only the word")
  assert.equal(at("_demo"), false, "nothing before the word")
})

test("the name is read from the path, not from a password, a host or the options", () => {
  const demoSite = (url: string) => demoResetAllowed("true", url)
  assert.equal(demoSite("postgresql://u:p_demo@host:5432/shop"), false, "_demo in the password")
  assert.equal(demoSite("postgresql://u:p@host_demo:5432/shop"), false, "_demo in the host")
  assert.equal(demoSite("postgresql://u:p@host/shop?application_name=x_demo"), false, "_demo in the options")
  assert.equal(demoSite("postgresql://u:p%40ss@host:5432/shop_demo?sslmode=require"), true, "options after a good name")
  assert.equal(demoSite(""), false)
  assert.equal(demoSite("not a url"), false)
})

test("the two shared logins are recognised however they are typed", () => {
  for (const email of [DEMO_USER_EMAIL, DEMO_ADMIN_EMAIL, `  ${DEMO_USER_EMAIL.toUpperCase()} `]) assert.equal(isDemoLogin(email), true, email)
  for (const other of ["sam@example.com", "", null, undefined, 42]) assert.equal(isDemoLogin(other), false, String(other))
})
