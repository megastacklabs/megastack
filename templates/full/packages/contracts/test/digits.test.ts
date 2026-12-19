import test from "node:test"
import assert from "node:assert/strict"
import { asciiDigits } from "../src/digits"

test("digits from an Arabic or a Persian keyboard become 0-9", () => {
  assert.equal(asciiDigits("٠١٢٣٤٥٦٧٨٩"), "0123456789")
  assert.equal(asciiDigits("۰۱۲۳۴۵۶۷۸۹"), "0123456789")
})

test("everything else stays as it is", () => {
  assert.equal(asciiDigits("code 42 ab"), "code 42 ab")
  assert.equal(asciiDigits("١٢ ab ٣"), "12 ab 3")
})
