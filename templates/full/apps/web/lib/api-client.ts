import type { ErrorCode } from "@workspace/contracts"

/**
 * For the BROWSER: calls the API (NEXT_PUBLIC_API_URL) directly, with the session cookie. A card goes this way and no
 * other: the web server's logs and error pages are not built to hold card numbers. A failure to reach the API is
 * `{ ok: false, data: null }`, never an exception.
 */
export async function apiPost<T = Record<string, never>>(path: string, body: unknown): Promise<{ ok: boolean; data: (T & { code?: ErrorCode }) | null }> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null)
  const data = (await response?.json().catch(() => null)) ?? null
  return { ok: !!response?.ok, data }
}
