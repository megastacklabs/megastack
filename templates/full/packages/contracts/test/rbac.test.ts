import test from "node:test"
import assert from "node:assert/strict"
import { ADMIN_ROLES, DEFAULT_ROLE, ROLES, isRoleName, roles } from "../src/rbac"

test("an admin may list users, an ordinary user may not", () => {
  assert.equal(roles.admin.authorize({ user: ["list"] }).success, true)
  assert.equal(roles.user.authorize({ user: ["list"] }).success, false)
})

test("everyone who signs up lands in a role that exists, and is not staff", () => {
  assert.ok(ROLES.includes(DEFAULT_ROLE))
  assert.ok(!ADMIN_ROLES.includes(DEFAULT_ROLE))
})

test("only the names of real roles are roles", () => {
  assert.ok(isRoleName("admin"))
  assert.equal(isRoleName("root"), false)
  assert.equal(isRoleName(undefined), false)
})
