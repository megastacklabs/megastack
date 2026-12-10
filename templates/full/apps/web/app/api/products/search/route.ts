import { ErrorCode, productSearchQuery } from "@workspace/contracts"
import { searchProducts } from "@workspace/db/queries/products"
import { defaultLocale, isLocale } from "@workspace/i18n"
import { getSession } from "@/lib/session"

const SUGGESTIONS = 8

/**
 * The suggestions under the search box. A Route Handler, not a Server Action: actions run one at a time per browser,
 * so each keystroke's search would wait for the one before it, and could not be cancelled.
 * `proxy.ts` does not run for /api: the session check is here.
 */
export async function GET(request: Request) {
  const session = await getSession()
  if (!session?.user) return Response.json({ code: ErrorCode.UNAUTHORIZED }, { status: 401 })

  const params = new URL(request.url).searchParams
  const query = productSearchQuery.safeParse(Object.fromEntries(params))
  if (!query.success) return Response.json({ code: ErrorCode.VALIDATION_FAILED }, { status: 400 })

  const locale = params.get("locale") ?? ""
  const result = await searchProducts({
    q: query.data.q,
    locale: isLocale(locale) ? locale : defaultLocale,
    page: 1,
    pageSize: SUGGESTIONS,
  })
  return Response.json(result)
}
