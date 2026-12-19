// Every language file must have EXACTLY the keys English has, and the same {placeholders} in each message.
// Arabic plurals must spell out all six categories (zero/one/two/few/many/other) wherever English has a plural:
// a missing branch silently falls back to `other`, which reads wrong for 11 to 99 and nobody notices.
// Usage: node check-messages.mjs
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "src/messages")
const files = readdirSync(dir).filter((f) => f.endsWith(".json"))
const load = (f) => JSON.parse(readFileSync(path.join(dir, f), "utf8"))

/** "a.b.c" -> message, for every string in the tree. */
function flatten(obj, prefix = "", out = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const id = prefix ? `${prefix}.${key}` : key
    if (typeof value === "string") out[id] = value
    else flatten(value, id, out)
  }
  return out
}

/** The {names} a message uses, ignoring ICU keywords inside plural branches. */
function placeholders(message) {
  const names = new Set()
  // A placeholder is `{name}` or `{name, plural, ...}`. The text of a branch is not one: `=0 {0 todos}`, `=0 {No products}`.
  for (const m of message.matchAll(/\{([A-Za-z_]\w*)\s*(?=[,}])/g)) {
    if (!/(?:=\d+|zero|one|two|few|many|other)\s*$/.test(message.slice(0, m.index))) names.add(m[1])
  }
  return [...names].filter((n) => !["zero", "one", "two", "few", "many", "other"].includes(n)).sort()
}

const en = flatten(load("en.json"))
let problems = 0
const fail = (text) => {
  problems++
  console.error(`  ✗ ${text}`)
}

for (const file of files.filter((f) => f !== "en.json")) {
  const lang = file.replace(".json", "")
  const other = flatten(load(file))
  console.log(`checking ${lang} against en (${Object.keys(en).length} messages)`)
  for (const key of Object.keys(en)) if (!(key in other)) fail(`${lang}: missing "${key}"`)
  for (const key of Object.keys(other)) if (!(key in en)) fail(`${lang}: "${key}" is not in en`)
  for (const [key, message] of Object.entries(en)) {
    if (!(key in other)) continue
    const a = placeholders(message).join(",")
    const b = placeholders(other[key]).join(",")
    if (a !== b) fail(`${lang}: "${key}" has placeholders {${b}}, en has {${a}}`)
    if (lang === "ar" && /plural/.test(message)) {
      for (const category of ["zero", "one", "two", "few", "many", "other"]) {
        // `=0 {…}` stands in for `zero`
        const has = new RegExp(`\\b${category}\\s*\\{`).test(other[key]) || (category === "zero" && /=0\s*\{/.test(other[key]))
        if (!has) fail(`ar: "${key}" has no ${category} branch`)
      }
    }
  }
}

assert.equal(problems, 0, `${problems} problem(s) in the message files`)
console.log("check-messages: all language files match English")
