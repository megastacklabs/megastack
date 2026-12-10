import { Fragment } from "react"
import type { Metadata } from "next"
import { getLocale, getTranslations } from "next-intl/server"
import { productSearchQuery } from "@workspace/contracts"
import { searchProducts } from "@workspace/db/queries/products"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Empty, EmptyDescription, EmptyHeader } from "@workspace/ui/components/empty"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@workspace/ui/components/item"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@workspace/ui/components/pagination"
import { Link } from "@/i18n/navigation"
import { requireSession } from "@/lib/session"
import { ProductSearch } from "./product-search"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("products")
  return { title: t("title") }
}

const PAGE_SIZE = 10

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const t = await getTranslations("products")
  const common = await getTranslations("common")
  await requireSession("/dashboard/products")

  const raw = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
  )
  const parsed = productSearchQuery.safeParse(raw)
  const { q, page } = parsed.success ? parsed.data : productSearchQuery.parse({})

  const { items, total, close } = await searchProducts({ q, page, pageSize: PAGE_SIZE, locale: await getLocale() })
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const linkTo = (to: number) => <Link href={{ pathname: "/dashboard/products", query: { ...(q && { q }), page: to } }} />
  // the first and last page and the neighbours of this one; a gap between them shows "…"
  const numbers = [...new Set([1, page - 1, page, page + 1, last])]
    .filter((n) => n >= 1 && n <= last)
    .sort((a, b) => a - b)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      <ProductSearch q={q} />

      {close && (
        <Alert role="status">
          <AlertDescription>{t("close", { q })}</AlertDescription>
        </Alert>
      )}
      {total === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyDescription>{q ? t("nothing", { q }) : t("empty")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ItemGroup>
          {items.map((item) => (
            <Item key={item.id} variant="outline" size="sm" role="listitem">
              <ItemContent>
                <ItemTitle>{item.name}</ItemTitle>
                {item.description && <ItemDescription>{item.description}</ItemDescription>}
              </ItemContent>
              <ItemActions>
                <span className="text-muted-foreground text-xs tabular-nums" dir="ltr">
                  {item.code}
                </span>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-muted-foreground text-sm tabular-nums">{t("summary", { total, page, last })}</span>
        {(last > 1 || page > 1) && (
          <Pagination className="mx-0 w-auto" aria-label={t("pagination")}>
            <PaginationContent>
              {page > 1 && (
                <PaginationItem>
                  {/* min: from an address past the end, "Previous" goes back to the last page */}
                  <PaginationPrevious
                    render={linkTo(Math.min(page - 1, last))}
                    text={common("previous")}
                    aria-label={common("previous")}
                  />
                </PaginationItem>
              )}
              {numbers.map((n, i) => (
                <Fragment key={n}>
                  {n - (numbers[i - 1] ?? 0) > 1 && (
                    <PaginationItem>
                      <PaginationEllipsis />
                    </PaginationItem>
                  )}
                  <PaginationItem>
                    <PaginationLink render={linkTo(n)} isActive={n === page}>
                      {n}
                    </PaginationLink>
                  </PaginationItem>
                </Fragment>
              ))}
              {page < last && (
                <PaginationItem>
                  <PaginationNext render={linkTo(page + 1)} text={common("next")} aria-label={common("next")} />
                </PaginationItem>
              )}
            </PaginationContent>
          </Pagination>
        )}
      </div>
    </div>
  )
}
