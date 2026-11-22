// Uploads + the worker, against a RUNNING web, api, worker, Redis, Postgres and S3 storage (compose.yaml).
//   a real PNG goes from the test STRAIGHT to storage with a signed address; the worker turns it into WebP copies
//   (a 1200x800 picture gets 160, 400, 800 and 1200 wide, never 1600); the Files page lists them with the right srcset;
//   the copies are public and the original is not; a signed-out person, a wrong type and a too-big file are refused;
//   and creating a todo runs the example background job.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import zlib from "node:zlib"
import { API, WEB, headers, signIn, signUpVerified } from "./lib.mjs"

const MEDIA = process.env.MEDIA_BASE_URL ?? "http://127.0.0.1:9000/media"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** A valid PNG, no libraries: a width x height picture with a diagonal colour wash. */
function png(width, height) {
  const row = width * 3 + 1
  const raw = Buffer.alloc(row * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * row + 1 + x * 3
      raw[i] = (x * 255) / width
      raw[i + 1] = (y * 255) / height
      raw[i + 2] = 160
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(zlib.crc32(body), body.length + 4)
    return out
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // 8 bits
  ihdr[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const { email } = await signUpVerified("up")
const { cookie } = await signIn(email)

/** Asks the web for signed addresses, like the browser's upload hook does. */
const sign = (files, withCookie = true) =>
  fetch(`${WEB}/api/upload`, {
    method: "POST",
    headers: headers(withCookie ? cookie : undefined),
    body: JSON.stringify({ route: "images", files }),
  })

// ── refusals ─────────────────────────────────────────────────────────────────────────────────────
const bytes = png(1200, 800)
const info = [{ name: "wash.png", size: bytes.length, type: "image/png" }]
assert.ok((await sign(info, false)).status >= 400, "a signed-out person cannot upload")
assert.ok((await sign([{ name: "notes.txt", size: 10, type: "text/plain" }])).status >= 400, "a wrong file type is refused")
assert.ok((await sign([{ name: "big.png", size: 11 * 1024 * 1024, type: "image/png" }])).status >= 400, "a file over 10 MB is refused")

// ── the happy path ───────────────────────────────────────────────────────────────────────────────
const signed = await sign(info)
assert.equal(signed.status, 200, `sign ${signed.status} ${signed.status === 200 ? "" : await signed.text()}`)
const { files } = await signed.json()
const { signedUrl, file, headers: signedHeaders } = files[0]
const { objectInfo } = file
assert.match(objectInfo.key, /^uploads\/[^/]+\/[0-9a-f-]{36}\.png$/, "the storage key is ours (uploads/<user>/<uuid>.png), not the file name")

const put = await fetch(signedUrl, { method: "PUT", headers: { "content-type": "image/png", ...signedHeaders }, body: bytes })
assert.ok(put.ok, `PUT straight to storage ${put.status}`)

let html = ""
for (let i = 0; i < 40; i++) {
  html = await (await fetch(`${WEB}/dashboard/files`, { headers: { cookie } })).text()
  if (html.includes("w160.webp")) break
  await sleep(1000)
}
assert.match(html, /w160\.webp/, "the worker made the copies and the page lists them")
const set = html.match(/srcSet="([^"]+)"/i)?.[1] ?? ""
const widths = [...set.matchAll(/w(\d+)\.webp/g)].map((m) => Number(m[1]))
assert.deepEqual(widths, [160, 400, 800, 1200], "a 1200 px picture gets 160, 400, 800 and its own 1200 (never 1600)")
assert.match(html, /width="1200"/)
assert.match(html, /height="800"/)

// the copies are public WebP; the original is not public
const urls = [...set.matchAll(/(https?:\/\/[^\s,]+\.webp)/g)].map((m) => m[1].replaceAll("&amp;", "&"))
assert.equal(urls.length, 4)
const sizes = []
for (const url of urls) {
  const res = await fetch(url)
  assert.equal(res.status, 200, `${url} is public`)
  assert.equal(res.headers.get("content-type"), "image/webp")
  sizes.push((await res.arrayBuffer()).byteLength)
}
assert.ok(sizes[3] > sizes[0], "the biggest copy has more bytes than the smallest")
assert.ok([403, 404].includes((await fetch(`${MEDIA}/${objectInfo.key}`)).status), "the original is NOT public")

// ── the example background job ───────────────────────────────────────────────────────────────────
const made = await fetch(`${API}/api/v1/todos`, { method: "POST", headers: headers(cookie), body: JSON.stringify({ title: "from the smoke test" }) })
const todo = await made.json()
let done = false
for (let i = 0; i < 20 && !done; i++) {
  // A generated project's container is "<name>-redis-1": set REDIS_CONTAINER for it.
  const redis = process.env.REDIS_CONTAINER ?? "megastack-redis-1"
  const completed = execFileSync("docker", ["exec", redis, "redis-cli", "zrange", "bull:todo:completed", "0", "-1"], { encoding: "utf8" })
  done = completed.includes(`todo-${todo.id}`)
  if (!done) await sleep(500)
}
assert.ok(done, "the worker ran the todo-created job")

console.log("smoke-uploads: all checks passed")
