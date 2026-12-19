import test from "node:test"
import assert from "node:assert/strict"
import { MIN_PASSWORD, signInBody, signUpBody } from "../src/auth"

const codes = (result: { error?: { issues: { message: string }[] } }) => result.error?.issues.map((i) => i.message)
const good = { name: "Sam", email: "sam@example.com", password: "a".repeat(MIN_PASSWORD) }

test("a sign-up needs a name, an email and a long enough password", () => {
  assert.ok(signUpBody.safeParse(good).success)
  assert.deepEqual(codes(signUpBody.safeParse({ ...good, name: "  " })), ["NAME_REQUIRED"])
  assert.deepEqual(codes(signUpBody.safeParse({ ...good, email: "not-an-email" })), ["EMAIL_INVALID"])
  assert.deepEqual(codes(signUpBody.safeParse({ ...good, password: "a".repeat(MIN_PASSWORD - 1) })), ["PASSWORD_TOO_SHORT"])
  assert.deepEqual(codes(signUpBody.safeParse({ ...good, password: "a".repeat(129) })), ["PASSWORD_TOO_LONG"])
})

test("the email is trimmed before it is checked", () => {
  assert.equal(signUpBody.parse({ ...good, email: "  sam@example.com " }).email, "sam@example.com")
  assert.equal(signInBody.parse({ email: " sam@example.com", password: "x" }).email, "sam@example.com")
})

test("a sign-in does not judge the password's length", () => {
  assert.ok(signInBody.safeParse({ email: "sam@example.com", password: "x" }).success)
  assert.deepEqual(codes(signInBody.safeParse({ email: "sam@example.com", password: "" })), ["PASSWORD_REQUIRED"])
})
