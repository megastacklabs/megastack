/**
 * The demo site's hourly reset wipes the database, so it has TWO locks and both must be open: the `DEMO_SITE` switch
 * (off unless it is exactly "true") and a database whose name ends with `_demo`. A real site has neither, and a wrong
 * switch alone cannot wipe it.
 */
export function demoResetAllowed(demoSite: string | undefined, databaseUrl: string): boolean {
  if (demoSite !== "true") return false
  // scheme://user:password@host:port/NAME?options (no `URL` here: the phone bundles this package too)
  const name = /^[a-z][a-z0-9+.-]*:\/\/[^/]*\/([^/?#]+)(?:[?#].*)?$/i.exec(databaseUrl)?.[1]
  return !!name && /.+_demo$/.test(name)
}

/** The demo site's two shared logins. Not secret (the passwords are, and come from the server's settings). */
export const DEMO_USER_EMAIL = "demo-user@example.com"
/** Exists only with the roles feature. */
export const DEMO_ADMIN_EMAIL = "demo-admin@example.com"

/** Who the reset puts back, and what each is called. `role` is read only with the roles feature. */
export const DEMO_LOGINS: { email: string; name: string; role: string }[] = [
  { email: DEMO_USER_EMAIL, name: "Demo user", role: "user" },
  // @feature roles
  { email: DEMO_ADMIN_EMAIL, name: "Demo admin", role: "admin" },
  // @end
]

export const isDemoLogin = (email: unknown) =>
  typeof email === "string" && [DEMO_USER_EMAIL, DEMO_ADMIN_EMAIL].includes(email.trim().toLowerCase())
