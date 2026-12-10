"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useSearchParams } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"
import { createColumnHelper, useTable } from "@tanstack/react-table"
import { ChevronDown, Search } from "lucide-react"
import { toast } from "sonner"
import { ROLES, isRoleName, type RoleName } from "@workspace/contracts"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@workspace/ui/components/dropdown-menu"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@workspace/ui/components/input-group"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table"
import type { UserListInput, UserSort } from "@workspace/db/queries/users"
import { cn } from "@workspace/ui/lib/utils"
import { DataTablePagination, features, serverPagination } from "@/components/data-table-pagination"
import { SortHeader } from "@/components/sort-header"
import { usePathname, useRouter } from "@/i18n/navigation"
import { authClient } from "@/lib/auth-client"

const SEARCH_DEBOUNCE_MS = 300

export type UserRow = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  role?: string | null
  createdAt: string
}

type Props = {
  users: UserRow[]
  total: number
  query: UserListInput
  currentUserId: string
}

export function UsersTable({ users, total, query, currentUserId }: Props) {
  const t = useTranslations("users")
  const format = useFormatter()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()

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

  /** The browser calls the admin plugin directly; the API checks `user:set-role` for this person. */
  const changeRole = useCallback(
    (user: UserRow, role: RoleName) => {
      startTransition(async () => {
        const { error } = await authClient.admin.setRole({ userId: user.id, role })
        if (error) {
          toast.error(t("roleFailed"))
          return
        }
        toast.success(t("roleChanged", { name: user.name, role: t(`roles.${role}`) }))
        router.refresh()
      })
    },
    [router, t]
  )

  const sortHeader = useCallback(
    (key: UserSort, label: string) => (
      <SortHeader label={label} active={query.sort === key} dir={query.dir} onSort={(dir) => push({ sort: key, dir })} />
    ),
    [push, query.dir, query.sort]
  )

  const columns = useMemo(() => {
    const col = createColumnHelper<typeof features, UserRow>()
    return col.columns([
      col.accessor("name", {
        header: () => sortHeader("name", t("columns.name")),
        cell: ({ getValue }) => <span className="font-medium">{getValue()}</span>,
      }),
      col.accessor("email", {
        header: () => sortHeader("email", t("columns.email")),
        cell: ({ getValue, row }) => (
          <span className="flex items-center gap-2">
            {/* an email address is always read left to right */}
            <span dir="ltr">{getValue()}</span>
            {!row.original.emailVerified && <Badge variant="outline">{t("unverified")}</Badge>}
          </span>
        ),
      }),
      col.accessor("role", {
        header: t("columns.role"),
        cell: ({ row }) => {
          const user = row.original
          const role: RoleName = isRoleName(user.role) ? user.role : "user"
          // Changing your own role is blocked here: demoting the last admin would lock everyone out.
          if (user.id === currentUserId) return <Badge variant="secondary">{t("you", { role: t(`roles.${role}`) })}</Badge>
          return (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
                {t(`roles.${role}`)}
                <ChevronDown className="size-3.5" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {ROLES.map((r) => (
                  <DropdownMenuItem key={r} disabled={r === role} onClick={() => changeRole(user, r)}>
                    {t(`roles.${r}`)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      }),
      col.accessor("createdAt", {
        header: () => sortHeader("createdAt", t("columns.joined")),
        cell: ({ getValue }) => (
          <span className="text-muted-foreground tabular-nums">
            {format.dateTime(new Date(getValue()), { dateStyle: "medium", timeStyle: "short" })}
          </span>
        ),
      }),
    ])
  }, [changeRole, currentUserId, format, sortHeader, t])

  const table = useTable({
    features,
    columns,
    data: users,
    getRowId: (row) => row.id,
    ...serverPagination(query, total, push),
  })
  const lastPage = Math.max(1, Math.ceil(total / query.pageSize))

  return (
    <div className="flex flex-col gap-3">
      <InputGroup className="sm:max-w-xs">
        <InputGroupInput
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchLabel")}
        />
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
            {users.length === 0 ? (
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
    </div>
  )
}
