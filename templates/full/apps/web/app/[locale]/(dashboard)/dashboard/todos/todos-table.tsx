"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useSearchParams } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, Plus, Search, Trash2 } from "lucide-react"
import { toast } from "sonner"
import type { Todo, TodoListQuery } from "@workspace/contracts"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"
import { usePathname, useRouter } from "@/i18n/navigation"
import { deleteTodoAction, updateTodoAction } from "./actions"
import { TodoDialog } from "./todo-dialog"

const SEARCH_DEBOUNCE_MS = 300
// TanStack Table v9 is opt-in per feature. Sorting, search and paging happen in Postgres (the URL is the state),
// so the table needs none of its row-model features: it only draws the page it is given.
const features = tableFeatures({})

type Props = { todos: Todo[]; total: number; query: TodoListQuery }

export function TodosTable({ todos, total, query }: Props) {
  const t = useTranslations("todos")
  const common = useTranslations("common")
  const errorsT = useTranslations("errors")
  const format = useFormatter()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [editing, setEditing] = useState<Todo | "new" | null>(null)

  /** Changes some address parameters (sort, page, search) and navigates; the server renders the new page. */
  const push = useCallback(
    (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params.toString())
      for (const [key, value] of Object.entries(changes)) {
        if (value === undefined || value === "") next.delete(key)
        else next.set(key, value)
      }
      // a new sort or search starts again at page 1
      if (!("page" in changes)) next.delete("page")
      startTransition(() => router.push(`${pathname}?${next.toString()}`))
    },
    [params, pathname, router]
  )

  // search box: wait for a pause in typing before asking the server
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

  const toggle = useCallback(
    (todo: Todo, done: boolean) => {
      startTransition(async () => {
        const result = await updateTodoAction(todo.id, { done })
        if (!result.ok) toast.error(errorsT(result.error ?? "UNKNOWN"))
      })
    },
    [errorsT]
  )

  const remove = useCallback(
    (todo: Todo) => {
      startTransition(async () => {
        const result = await deleteTodoAction(todo.id)
        if (result.ok) toast.success(t("deleted"))
        else toast.error(errorsT(result.error ?? "UNKNOWN"))
      })
    },
    [errorsT, t]
  )

  const sortHeader = useCallback(
    (key: TodoListQuery["sort"], label: string) => {
      const active = query.sort === key
      const Icon = !active ? ArrowUpDown : query.dir === "asc" ? ArrowUp : ArrowDown
      return (
        <Button
          variant="ghost"
          size="sm"
          className="-ms-2.5"
          onClick={() => push({ sort: key, dir: active && query.dir === "asc" ? "desc" : "asc" })}
        >
          {label}
          <Icon className="size-3.5" aria-hidden />
        </Button>
      )
    },
    [push, query.dir, query.sort]
  )

  const columns = useMemo(() => {
    const col = createColumnHelper<typeof features, Todo>()
    return col.columns([
      col.accessor("done", {
        header: () => sortHeader("done", t("columns.done")),
        cell: ({ row }) => (
          <Checkbox
            checked={row.original.done}
            onCheckedChange={(checked) => toggle(row.original, checked === true)}
            aria-label={row.original.done ? t("markNotDone", { title: row.original.title }) : t("markDone", { title: row.original.title })}
          />
        ),
      }),
      col.accessor("title", {
        header: () => sortHeader("title", t("columns.title")),
        cell: ({ getValue, row }) => (
          <span className={cn("font-medium", row.original.done && "text-muted-foreground line-through")}>{getValue()}</span>
        ),
      }),
      col.accessor("createdAt", {
        header: () => sortHeader("createdAt", t("columns.added")),
        cell: ({ getValue }) => (
          <span className="text-muted-foreground tabular-nums">{format.dateTime(new Date(getValue()), { dateStyle: "medium" })}</span>
        ),
      }),
      col.display({
        id: "actions",
        header: () => <span className="sr-only">{t("columns.actions")}</span>,
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="icon-sm" aria-label={t("editAction")} onClick={() => setEditing(row.original)}>
              <Pencil />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={t("deleteAction")} onClick={() => remove(row.original)}>
              <Trash2 />
            </Button>
          </div>
        ),
      }),
    ])
  }, [format, remove, sortHeader, t, toggle])

  const table = useTable({ features, columns, data: todos, getRowId: (row) => row.id })

  const lastPage = Math.max(1, Math.ceil(total / query.pageSize))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="relative w-full sm:max-w-xs">
          <Search className="text-muted-foreground pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2" aria-hidden />
          <Input
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("search")}
            aria-label={t("search")}
            className="ps-8"
          />
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus />
          {t("new")}
        </Button>
      </div>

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
            {todos.length === 0 ? (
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

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground tabular-nums">{t("summary", { total, page: query.page, last: lastPage })}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={query.page <= 1} onClick={() => push({ page: String(query.page - 1) })}>
            {common("previous")}
          </Button>
          <Button variant="outline" size="sm" disabled={query.page >= lastPage} onClick={() => push({ page: String(query.page + 1) })}>
            {common("next")}
          </Button>
        </div>
      </div>

      <TodoDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        todo={editing === "new" || editing === null ? undefined : editing}
      />
    </div>
  )
}
