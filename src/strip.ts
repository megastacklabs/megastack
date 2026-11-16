// A marker is a whole line: `// @feature x`, `# @feature x`, `/* @feature x */`, `{/* @feature x */}`, `<!-- @feature x -->`
// (and the same with `@end`). `!x` keeps the block when x is OFF.
const MARKER = /^\s*(?:\/\/|#|\{?\/\*|<!--)\s*@(?:feature\s+(!?)([\w-]+)|end)\s*(?:\*\/\}?|-->)?\s*$/

/** Keeps the lines of the features in `on`, drops the others and every marker line. Throws on a broken marker. */
export function strip(text: string, on: ReadonlySet<string>, known: ReadonlySet<string>, file = "?"): string {
  const open: boolean[] = []
  const out: string[] = []
  text.split("\n").forEach((line, i) => {
    const m = MARKER.exec(line)
    const where = `${file}:${i + 1}`
    if (!m) {
      if (line.includes("@feature ")) throw new Error(`${where}: a marker must be alone on its line`)
      if (open.every(Boolean)) out.push(line)
    } else if (m[2] === undefined) {
      if (open.pop() === undefined) throw new Error(`${where}: @end without @feature`)
    } else {
      if (!known.has(m[2])) throw new Error(`${where}: unknown feature "${m[2]}"`)
      open.push(on.has(m[2]) !== (m[1] === "!"))
    }
  })
  if (open.length) throw new Error(`${file}: @feature without @end`)
  return out.join("\n")
}
