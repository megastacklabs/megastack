"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useSearchParams } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table"
import { ChevronDown, Search } from "lucide-react"
import { toast } from "sonner"
import { ROLES, isRoleName, type RoleName } from "@workspace/contracts"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@workspace/ui/components/dropdown-menu"
import { Input } from "@workspace/ui/components/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"
import { usePathname, useRouter } from "@/i18n/navigation"
import { authClient } from "@/lib/auth-client"

const SEARCH_DEBOUNCE_MS = 300
const features = tableFeatures({})

export type UserRow = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  role?: string | null
  createdAt: string
}

type Props = { users: UserRow[]; total: number; page: number; pageSize: number; q: string; currentUserId: string }

export function UsersTable({ users, total, page, pageSize, q, currentUserId }: Props) {
  const t = useTranslations("users")
  const common = useTranslations("common")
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

  const [draft, setDraft] = useState(q)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    const id = setTimeout(() => {
      if (draft.trim() !== q) push({ q: draft.trim() || undefined })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [draft, q, push])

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

  const columns = useMemo(() => {
    const col = createColumnHelper<typeof features, UserRow>()
    return col.columns([
      col.accessor("name", { header: t("columns.name"), cell: ({ getValue }) => <span className="font-medium">{getValue()}</span> }),
      col.accessor("email", {
        header: t("columns.email"),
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
        header: t("columns.joined"),
        cell: ({ getValue }) => (
          <span className="text-muted-foreground tabular-nums">{format.dateTime(new Date(getValue()), { dateStyle: "medium" })}</span>
        ),
      }),
    ])
  }, [changeRole, currentUserId, format, t])

  const table = useTable({ features, columns, data: users, getRowId: (row) => row.id })
  const lastPage = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="flex flex-col gap-3">
      <div className="relative w-full sm:max-w-xs">
        <Search className="text-muted-foreground pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2" aria-hidden />
        <Input
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchLabel")}
          className="ps-8"
        />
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
            {users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-muted-foreground py-12 text-center">
                  {q ? t("emptySearch", { q }) : t("emptyAll")}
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
        <span className="text-muted-foreground tabular-nums">{t("summary", { total, page, last: lastPage })}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => push({ page: String(page - 1) })}>
            {common("previous")}
          </Button>
          <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => push({ page: String(page + 1) })}>
            {common("next")}
          </Button>
        </div>
      </div>
    </div>
  )
}
