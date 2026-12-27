import { isDemoAccount } from "@workspace/contracts"
// @feature roles
import { isDemoLogin, isDemoVisitor } from "@workspace/contracts"
// @end

/** The demo site: sign-up is closed and a demo account cannot change its way in. Off everywhere else. */
export const demoSite = () => process.env.DEMO_SITE === "true"

/** No email goes to a demo account, shared or made on request: nobody owns those inboxes. */
export const demoMuted = (to: string) => demoSite() && isDemoAccount(to)

/** Better Auth's routes that change a person's way in: their password, email address or account. */
export const DEMO_LOCKED_PATHS = new Set([
  "/change-password",
  "/change-email",
  "/delete-user",
  "/request-password-reset",
  "/reset-password",
  "/forget-password",
  // the same four, when the email-code plugin is on
  "/email-otp/request-password-reset",
  "/email-otp/reset-password",
  "/email-otp/request-email-change",
  "/email-otp/change-email",
  // many visitors share a login: these list and end each other's sessions, with their addresses and sign-in tokens
  "/list-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
])

// @feature roles
/** Admin routes that only read. */
const ADMIN_READS = new Set(["/admin/has-permission", "/admin/list-users", "/admin/get-user"])
/** The admin changes a demo allows. Every other one is refused, a new one too: a password it set would outlive the reset. */
const ADMIN_CHANGES = new Set(["/admin/set-role", "/admin/ban-user", "/admin/unban-user"])
/** "admin-4f2a@..." and "user-4f2a@..." were made by one request: this is the "4f2a@..." they share. */
const visit = (email: string) => email.slice(email.indexOf("-") + 1)
// @end

/** Does the demo site refuse this request? `email` is the person it is about (the session's, the body's, or the one an admin acts on). */
export function demoBlocks(
  path: string,
  email: unknown,
  // @feature roles
  /** Who is asking, on an admin route. */
  actor?: unknown
  // @end
) {
  if (!demoSite()) return false
  if (path === "/sign-up/email") return true
  // @feature social
  // Google signs nobody in on a demo: it would make an account nobody asked for
  if (path === "/sign-in/social" || path === "/link-social") return true
  // @end
  // @feature roles
  if (path.startsWith("/admin/")) {
    if (ADMIN_READS.has(path)) return false
    // never a shared login, and not an account that cannot be named
    if (!ADMIN_CHANGES.has(path) || typeof email !== "string" || isDemoLogin(email)) return true
    // a visitor's admin acts on their own two accounts, never on another visitor's
    return isDemoVisitor(actor) && visit(String(actor)) !== visit(email)
  }
  // @end
  return DEMO_LOCKED_PATHS.has(path) && isDemoAccount(email)
}
