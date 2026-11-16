// node scripts/check-digits.mjs
import assert from "node:assert/strict"
import { asciiDigits } from "../templates/full/packages/contracts/src/digits.ts"

assert.equal(asciiDigits("٠١٢٣٤٥٦٧٨٩"), "0123456789") // Arabic-Indic (an iPhone in Arabic)
assert.equal(asciiDigits("۰۱۲۳۴۵۶۷۸۹"), "0123456789") // Persian
assert.equal(asciiDigits("12 ٣٤ ab-عربي"), "12 34 ab-عربي") // everything else is left alone
console.log("check-digits: ok")
