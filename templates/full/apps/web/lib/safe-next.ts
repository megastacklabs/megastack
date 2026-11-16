/**
 * Where to go after signing in. `?next=` comes from the address bar, so only a path on THIS site is accepted:
 * "/dashboard/todos" yes; "https://evil.example" and "//evil.example" no (an open redirect).
 */
export function safeNext(value: string | string[] | undefined, fallback = "/dashboard"): string {
  const next = Array.isArray(value) ? value[0] : value
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : fallback
}
