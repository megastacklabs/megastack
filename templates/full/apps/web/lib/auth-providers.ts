import { API } from "@/lib/session"

/**
 * The social providers the API has keys for (["google"], or [] when none is configured). The sign-in page draws
 * a button only for these: a button for a provider the API cannot use would only fail.
 * A down API must not break the page: no buttons, the email form still works.
 */
export async function getProviders(): Promise<string[]> {
  try {
    const res = await fetch(`${API}/api/v1/auth-providers`, { cache: "no-store" })
    if (!res.ok) return []
    const { providers } = (await res.json()) as { providers?: string[] }
    return providers ?? []
  } catch {
    return []
  }
}
