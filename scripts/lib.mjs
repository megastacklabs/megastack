// Shared by the smoke scripts: a throwaway account, verified the way the project under test verifies it.
// A project WITH email codes emails 6 digits; one without emails a link. Both are handled here.
import assert from "node:assert/strict"

export const API = process.env.API ?? "http://localhost:3001"
export const WEB = process.env.WEB ?? "http://localhost:3000"
export const MAILPIT = process.env.MAILPIT ?? "http://localhost:8025"
export const PASSWORD = "correct-horse-battery"
/** Node and the web server do not always agree on which kind of space sits before "PM". */
export const spaces = (text) => text.replace(/[  ]/g, " ")
const when = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" })
/** A date cell of a table in English: date AND time, in the project's time zone ("Dec 11, 2026, 3:05 PM"). */
export const dateCell = (value) => `>${spaces(when.format(new Date(value)))}<`

export const headers = (cookie) => ({ "content-type": "application/json", origin: WEB, ...(cookie ? { cookie } : {}) })
export const cookieOf = (res) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ")
export const post = (path, body, cookie) => fetch(`${API}${path}`, { method: "POST", headers: headers(cookie), body: JSON.stringify(body) })

/** The newest email Mailpit holds for an address. */
export async function mailTo(address, { tries = 20 } = {}) {
  for (let i = 0; i < tries; i++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/messages`)).json()
    const found = list.messages?.find((m) => m.To.some((t) => t.Address === address))
    if (found) return (await fetch(`${MAILPIT}/api/v1/message/${found.ID}`)).json()
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`no email arrived for ${address}`)
}

/** What the verification email carries: { link } or { code }. */
export function verificationOf(mail) {
  const link = mail.HTML.match(/href="([^"]*verify-email[^"]*)"/)?.[1]?.replaceAll("&amp;", "&")
  if (link) return { link }
  const code = mail.Text.match(/\b(\d{6})\b/)?.[1]
  return { code }
}

/** Reads the verification email of an address that has ALREADY signed up, and verifies it. Returns "link" or "code". */
export async function verifyExisting(email) {
  const { link, code } = verificationOf(await mailTo(email))
  if (link) {
    const res = await fetch(link, { redirect: "manual" })
    assert.ok([200, 302].includes(res.status), `verify link ${res.status}`)
    return "link"
  }
  assert.ok(code, "the email carries a link or a 6-digit code")
  const res = await post("/api/auth/email-otp/verify-email", { email, otp: code })
  assert.equal(res.status, 200, `verify code ${res.status}`)
  return "code"
}

/** Signs up, reads the email, verifies. Returns { email, how: "link" | "code" }. */
export async function signUpVerified(label, run = Date.now()) {
  const email = `${label}-${run}@example.com`
  const up = await post("/api/auth/sign-up/email", { name: label, email, password: PASSWORD })
  assert.equal(up.status, 200, `sign-up ${up.status}`)
  return { email, how: await verifyExisting(email) }
}

export async function signIn(email) {
  const res = await post("/api/auth/sign-in/email", { email, password: PASSWORD })
  assert.equal(res.status, 200, `sign-in ${res.status}`)
  return { cookie: cookieOf(res), id: (await res.json()).user.id }
}
