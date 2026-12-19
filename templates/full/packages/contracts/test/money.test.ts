import test from "node:test"
import assert from "node:assert/strict"
import { formatPrice, fromKurus, toKurus } from "../src"

test("an amount is exact: whole kurus, never a float", () => {
  assert.equal(toKurus("79.90"), 7990n)
  assert.equal(toKurus("79.9"), 7990n)
  assert.equal(toKurus("80"), 8000n)
  // 0.1 + 0.2 is the classic float trap
  assert.equal(fromKurus(toKurus("0.10") + toKurus("0.20")), "0.30")
  assert.equal(fromKurus(5n), "0.05")
  assert.equal(fromKurus(-1050n), "-10.50")
})

test("something that is not an amount is refused, not guessed", () => {
  for (const bad of ["", "abc", "1,5", "1.234", "-5", "1e3", " 5"]) assert.throws(() => toKurus(bad), /Not an amount/)
})

test("a price is written the way the page's language writes the lira", () => {
  assert.match(formatPrice("1500.00", "en"), /^₺1,500\.00$/)
  assert.match(formatPrice("49.90", "tr"), /49,90/)
})
