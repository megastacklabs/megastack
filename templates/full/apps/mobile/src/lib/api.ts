import { authClient } from "./auth-client"
import { API_URL } from "./base-url"

/**
 * One call to our own API (`/api/v1/...`). The session cookie is attached by hand: on a phone it lives in secure
 * storage, not in a browser. Screens do not call this directly: they use a TanStack Query hook (see lib/todos.ts).
 */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    ...init,
    // "omit": the platform's own cookie jar must not compete with the header below.
    credentials: "omit",
    headers: { "content-type": "application/json", cookie: await authClient.getCookie() },
  })
  if (!res.ok) throw new Error(`The API answered ${res.status} for ${path}`)
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}
