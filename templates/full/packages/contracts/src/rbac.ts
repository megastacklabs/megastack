// @feature roles
import { createAccessControl } from "better-auth/plugins/access"
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access"

/**
 * Who may do what: ONE definition, read by the Hono route, the Next.js server action and the UI
 * (which decides what to show). Roles are CODE, not database rows: changing a permission is a deploy.
 *
 * `user` and `session` come from Better Auth's admin plugin: its own endpoints (ban, set-role, list...)
 * check those action names, so keep them as they are. Add your own resources next to them:
 *
 *   export const statements = { ...defaultStatements, invoice: ["read", "create"] } as const
 */
export const statements = {
  ...defaultStatements,
  // @feature payment
  /** `refund` gives money back: only staff. */
  order: ["read", "refund"],
  // @end
} as const

export type Resource = keyof typeof statements
export type Permission = { [K in Resource]?: (typeof statements)[K][number][] }

export const ac = createAccessControl(statements)

export const roles = {
  /** Everything the admin plugin offers: list, ban, change a role... */
  admin: ac.newRole({
    ...adminAc.statements,
    // @feature payment
    order: ["read", "refund"],
    // @end
  }),
  /** The default: signs in, uses the app, can do nothing in the admin plugin. */
  user: ac.newRole({}),
} as const

export type RoleName = keyof typeof roles
export const ROLES = Object.keys(roles) as RoleName[]

/** Better Auth's `defaultRole`: every sign-up lands here. */
export const DEFAULT_ROLE = "user" satisfies RoleName

/** Roles the admin plugin treats as staff. */
export const ADMIN_ROLES: RoleName[] = ["admin"]

export function isRoleName(value: unknown): value is RoleName {
  return typeof value === "string" && value in roles
}
// @end
