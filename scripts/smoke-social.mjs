// Email codes and social sign-in, over HTTP against a RUNNING api + Mailpit.
//   the verification email carries 6 digits and NO link; a wrong code is refused; 3 wrong tries burn the code;
//   a new code works, signs the person in, and cannot be used twice; the two code-based routes this app disables answer 404;
//   /auth-providers lists only configured providers, and with Google keys set, sign-in/social returns Google's address.
// Run the api with fake GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET and EXPECT_GOOGLE=1 to check the Google half too.
import assert from "node:assert/strict"
import { API, PASSWORD, WEB, cookieOf, headers, mailTo, post, verificationOf } from "./lib.mjs"

const run = Date.now()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function newCode(email, notCode) {
  for (let i = 0; i < 30; i++) {
    const { code, link } = verificationOf(await mailTo(email))
    assert.equal(link, undefined, "the email carries a code, not a link")
    if (code && code !== notCode) return code
    await sleep(400)
  }
  throw new Error("no new code arrived")
}
const wrong = (code) => (code === "000000" ? "111111" : "000000")
const verify = (email, otp) => post("/api/auth/email-otp/verify-email", { email, otp })

// ── one person: wrong code, new code, success, reuse ─────────────────────────────────────────────
const email = `otp-${run}@example.com`
assert.equal((await post("/api/auth/sign-up/email", { name: "Otp", email, password: PASSWORD })).status, 200)
const first = await newCode(email)
assert.match(first, /^\d{6}$/)

assert.equal((await post("/api/auth/sign-in/email", { email, password: PASSWORD })).status, 403, "unverified: sign-in refused")
assert.ok((await verify(email, wrong(first))).status >= 400, "a wrong code is refused")

assert.equal((await post("/api/auth/email-otp/send-verification-otp", { email, type: "email-verification" })).status, 200)
const second = await newCode(email, first)
const ok = await verify(email, second)
assert.equal(ok.status, 200, "the new code verifies")
assert.ok(cookieOf(ok).includes("session_token"), "verifying signs the person in")
assert.equal((await fetch(`${API}/api/v1/todos`, { headers: headers(cookieOf(ok)) })).status, 200, "that session works")
assert.ok((await verify(email, second)).status >= 400, "a used code cannot be used twice")

// ── another person: 3 wrong tries burn the code ──────────────────────────────────────────────────
const burned = `burn-${run}@example.com`
assert.equal((await post("/api/auth/sign-up/email", { name: "Burn", email: burned, password: PASSWORD })).status, 200)
const real = await newCode(burned)
for (let i = 0; i < 3; i++) assert.ok((await verify(burned, wrong(real))).status >= 400)
assert.ok((await verify(burned, real)).status >= 400, "after 3 wrong tries even the right code is refused")

// ── routes this app never uses ───────────────────────────────────────────────────────────────────
assert.equal((await post("/api/auth/sign-in/email-otp", { email, otp: "123456" })).status, 404, "code sign-in is disabled")
assert.equal((await post("/api/auth/forget-password/email-otp", { email, otp: "123456", password: "x" })).status, 404, "code reset is disabled")

// ── providers ────────────────────────────────────────────────────────────────────────────────────
const { providers } = await (await fetch(`${API}/api/v1/auth-providers`)).json()
if (process.env.EXPECT_GOOGLE) {
  assert.deepEqual(providers, ["google"])
  const res = await post("/api/auth/sign-in/social", { provider: "google", callbackURL: `${WEB}/dashboard` })
  assert.equal(res.status, 200)
  const { url } = await res.json()
  const link = new URL(url)
  assert.equal(link.host, "accounts.google.com")
  assert.equal(link.searchParams.get("redirect_uri"), `${API}/api/auth/callback/google`)
  assert.ok(link.searchParams.get("state"), "a state value protects the round trip")
} else {
  assert.deepEqual(providers, [], "no keys, no providers")
}

console.log(`smoke-social: all checks passed${process.env.EXPECT_GOOGLE ? " (with Google)" : " (no Google keys)"}`)
