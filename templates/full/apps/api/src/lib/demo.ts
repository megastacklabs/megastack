import { isDemoLogin } from "@workspace/contracts"

/** The demo site: sign-up is closed and the shared logins cannot be changed. Off everywhere else. */
export const demoSite = () => process.env.DEMO_SITE === "true"

/** No email goes to a shared login on the demo site (nobody owns those inboxes). */
export const demoMuted = (to: string) => demoSite() && isDemoLogin(to)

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
])

/** Does the demo site refuse this request? `email` is the person it is about (the session's, or the one in the body). */
export const demoBlocks = (path: string, email: unknown) =>
  demoSite() && (path === "/sign-up/email" || (DEMO_LOCKED_PATHS.has(path) && isDemoLogin(email)))
