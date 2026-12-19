"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useSearchParams } from "next/navigation"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { createColumnHelper, useTable } from "@tanstack/react-table"
import { Search } from "lucide-react"
import { toast } from "sonner"
import { formatPrice, type OrderListQuery, type OrderStatus } from "@workspace/contracts"
import { Button } from "@workspace/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@workspace/ui/components/dialog"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@workspace/ui/components/input-group"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"
import { DataTablePagination, features, serverPagination } from "@/components/data-table-pagination"
import { OrderStatusBadge } from "@/components/payment/order-status"
import { SortHeader } from "@/components/sort-header"
import { usePathname, useRouter } from "@/i18n/navigation"
import { apiPost } from "@/lib/api-client"
import { ltr } from "@/lib/ltr"

const SEARCH_DEBOUNCE_MS = 300

export type SaleRow = {
  id: string
  number: number
  email: string
  firstName: string
  lastName: string
  status: OrderStatus
  total: string
  createdAt: string
}

type Props = { sales: SaleRow[]; total: number; query: OrderListQuery; canRefund: boolean }

export function SalesTable({ sales, total, query, canRefund }: Props) {
  const t = useTranslations("sales")
  const common = useTranslations("common")
  const format = useFormatter()
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [refunding, setRefunding] = useState<SaleRow | null>(null)

  const push = useCallback(
    (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params.toString())
      for (const [key, value] of Object.entries(changes)) {
        if (value === undefined || value === "") next.delete(key)
        else next.set(key, value)
      }
      if (!("page" in changes)) next.delete("page")
      startTransition(() => router.push(`${pathname}?${next.toString()}`))
    },
    [params, pathname, router]
  )

  const [draft, setDraft] = useState(query.q ?? "")
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    const id = setTimeout(() => {
      if (draft.trim() !== (query.q ?? "")) push({ q: draft.trim() || undefined })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [draft, query.q, push])

  /** The browser asks the API, which checks `order:refund` for this person and says what it did. */
  function refund(sale: SaleRow) {
    startTransition(async () => {
      const { ok } = await apiPost(`/api/v1/admin/orders/${sale.id}/refund`, { confirm: true })
      setRefunding(null)
      if (!ok) {
        toast.error(t("refundFailed"))
        return
      }
      toast.success(t("refundSent"))
      router.refresh()
    })
  }

  const sortHeader = useCallback(
    (key: OrderListQuery["sort"], label: string) => <SortHeader label={label} active={query.sort === key} dir={query.dir} onSort={(dir) => push({ sort: key, dir })} />,
    [push, query.dir, query.sort]
  )

  const columns = useMemo(() => {
    const col = createColumnHelper<typeof features, SaleRow>()
    return col.columns([
      col.accessor("number", {
        header: () => sortHeader("number", t("columns.number")),
        cell: ({ getValue }) => (
          <bdi dir="ltr" className="font-medium">
            #{getValue()}
          </bdi>
        ),
      }),
      col.display({
        id: "customer",
        header: t("columns.customer"),
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>
              {row.original.firstName} {row.original.lastName}
            </span>
            {/* an email address is always read left to right */}
            <span dir="ltr" className="text-muted-foreground text-start text-xs">
              {row.original.email}
            </span>
          </span>
        ),
      }),
      col.accessor("status", {
        header: () => sortHeader("status", t("columns.status")),
        cell: ({ getValue }) => <OrderStatusBadge status={getValue()} />,
      }),
      col.accessor("total", {
        header: () => sortHeader("total", t("columns.total")),
        cell: ({ getValue }) => <bdi dir="ltr">{formatPrice(getValue(), locale)}</bdi>,
      }),
      col.accessor("createdAt", {
        header: () => sortHeader("createdAt", t("columns.placed")),
        cell: ({ getValue }) => <span className="text-muted-foreground tabular-nums">{format.dateTime(new Date(getValue()), { dateStyle: "medium", timeStyle: "short" })}</span>,
      }),
      col.display({
        id: "actions",
        header: t("columns.actions"),
        cell: ({ row }) =>
          canRefund && row.original.status === "paid" ? (
            <Button variant="outline" size="sm" onClick={() => setRefunding(row.original)}>
              {t("refund")}
            </Button>
          ) : null,
      }),
    ])
  }, [canRefund, format, locale, sortHeader, t])

  const table = useTable({
    features,
    columns,
    data: sales,
    getRowId: (row) => row.id,
    ...serverPagination(query, total, push),
  })
  const lastPage = Math.max(1, Math.ceil(total / query.pageSize))

  return (
    <div className="flex flex-col gap-3">
      <InputGroup className="sm:max-w-xs">
        <InputGroupInput type="search" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchLabel")} />
        <InputGroupAddon>
          <Search aria-hidden />
        </InputGroupAddon>
      </InputGroup>

      <div className={cn("overflow-x-auto rounded-lg border transition-opacity", pending && "opacity-60")} aria-busy={pending}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead key={header.id} className="whitespace-nowrap">
                    <table.FlexRender header={header} />
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {sales.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-muted-foreground py-12 text-center">
                  {query.q ? t("emptySearch", { q: query.q }) : t("emptyAll")}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination table={table} summary={t("summary", { total, page: query.page, last: lastPage })} />

      <Dialog open={!!refunding} onOpenChange={(open) => !open && setRefunding(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("refundTitle", { number: `#${refunding?.number ?? ""}` })}</DialogTitle>
            <DialogDescription>{t("refundBody", { total: refunding ? ltr(formatPrice(refunding.total, locale)) : "" })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRefunding(null)}>
              {common("cancel")}
            </Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={() => refunding && refund(refunding)}>
              {t("refundConfirm", { total: refunding ? ltr(formatPrice(refunding.total, locale)) : "" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
