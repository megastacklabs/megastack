"use client"

import type { ReactNode } from "react"
import { useTranslations } from "next-intl"
import {
  rowPaginationFeature,
  tableFeatures,
  type PaginationState,
  type ReactTable,
  type RowData,
  type Updater,
} from "@tanstack/react-table"
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select"

/** What every server-driven table registers: Postgres cuts the page, the table only keeps the page numbers. */
export const features = tableFeatures({ rowPaginationFeature })

const PAGE_SIZES = [10, 20, 25, 30, 40, 50]

/** The table options for a page that Postgres cut. The address is the state: `push` writes the change into it. */
export function serverPagination(
  query: { page: number; pageSize: number },
  total: number,
  push: (changes: Record<string, string | undefined>) => void
) {
  const pagination: PaginationState = { pageIndex: query.page - 1, pageSize: query.pageSize }
  return {
    manualPagination: true,
    rowCount: total,
    state: { pagination },
    onPaginationChange: (updater: Updater<PaginationState>) => {
      const next = typeof updater === "function" ? updater(pagination) : updater
      push({
        page: next.pageIndex > 0 ? String(next.pageIndex + 1) : undefined,
        pageSize: next.pageSize === PAGE_SIZES[0] ? undefined : String(next.pageSize),
      })
    },
  }
}

/**
 * shadcn's data table pagination (ui.shadcn.com/docs/components/base/data-table, "Reusable Components"), with the
 * words from next-intl and the arrows turned for right-to-left. Its "rows selected" and "Page x of y" are `summary`.
 */
export function DataTablePagination<TData extends RowData>({
  table,
  summary,
}: {
  table: ReactTable<typeof features, TData>
  summary: ReactNode
}) {
  const t = useTranslations("common")
  const button = (label: string, onClick: () => void, disabled: boolean, icon: ReactNode, className?: string) => (
    <Button variant="outline" size="icon-sm" className={className} onClick={onClick} disabled={disabled}>
      <span className="sr-only">{label}</span>
      {icon}
    </Button>
  )

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-2">
      <div className="text-muted-foreground flex-1 text-sm tabular-nums">{summary}</div>
      <div className="flex items-center gap-6 lg:gap-8">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">{t("rowsPerPage")}</p>
          <Select
            value={`${table.state.pagination.pageSize}`}
            onValueChange={(value) => value && table.setPageSize(Number(value))}
          >
            <SelectTrigger size="sm" className="w-20" aria-label={t("rowsPerPage")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent side="top">
              {PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={`${size}`}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          {button(t("firstPage"), () => table.setPageIndex(0), !table.getCanPreviousPage(), <ChevronsLeft className="rtl:rotate-180" />, "hidden lg:flex")}
          {button(t("previous"), () => table.previousPage(), !table.getCanPreviousPage(), <ChevronLeft className="rtl:rotate-180" />)}
          {button(t("next"), () => table.nextPage(), !table.getCanNextPage(), <ChevronRight className="rtl:rotate-180" />)}
          {button(t("lastPage"), () => table.setPageIndex(table.getPageCount() - 1), !table.getCanNextPage(), <ChevronsRight className="rtl:rotate-180" />, "hidden lg:flex")}
        </div>
      </div>
    </div>
  )
}
