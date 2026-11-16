// node scripts/check-strip.mjs
import assert from "node:assert/strict"
import { strip } from "../src/strip.ts"

const known = new Set(["a", "b"])
const run = (text, ...on) => strip(text, new Set(on), known)

const text = [
  "keep",
  "// @feature a",
  "A",
  "  # @feature b",
  "AB",
  "  # @end",
  "// @end",
  "{/* @feature !a */}",
  "notA",
  "{/* @end */}",
  "<!-- @feature b -->\r",
  "B",
  "<!-- @end -->",
  "/* @feature a */",
  "A2",
  "/* @end */",
  "end",
].join("\n")

assert.equal(run(text, "a", "b"), "keep\nA\nAB\nB\nA2\nend")
assert.equal(run(text, "a"), "keep\nA\nA2\nend")
assert.equal(run(text, "b"), "keep\nnotA\nB\nend") // nested b inside a OFF stays off
assert.equal(run(text), "keep\nnotA\nend")

assert.throws(() => run("// @feature a\nx"), /without @end/)
assert.throws(() => run("x\n// @end"), /@end without/)
assert.throws(() => run("// @feature zzz\n// @end"), /unknown feature/)
assert.throws(() => run("code() // @feature a\n// @end"), /alone on its line/)
console.log("check-strip: ok")
