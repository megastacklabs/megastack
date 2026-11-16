import type { Metadata } from "next"
import { headers } from "next/headers"
import { getTranslations } from "next-intl/server"
import * as z from "zod"
import { API, requirePagePermission } from "@/lib/session"
import { UsersTable, type UserRow } from "./users-table"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("users")
  return { title: t("title") }
}

const PAGE_SIZE = 10
const query = z.object({
  page: z.coerce.number().int().min(1).default(1),
  q: z.string().trim().max(100).optional(),
})

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const t = await getTranslations("users")
  // Only people who hold `user:list` get past this line (everyone else sees the 403 page). The API checks again.
  const me = await requirePagePermission({ user: ["list"] }, "/dashboard/users")

  const raw = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
  )
  const parsed = query.safeParse(raw)
  const { page, q } = parsed.success ? parsed.data : query.parse({})

  // The admin plugin's own list endpoint, with the visitor's cookie: paging, sorting and search happen in Postgres.
  const params = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String((page - 1) * PAGE_SIZE),
    sortBy: "createdAt",
    sortDirection: "desc",
  })
  if (q) {
    params.set("searchValue", q)
    params.set("searchField", "email")
    params.set("searchOperator", "contains")
  }
  const res = await fetch(`${API}/api/auth/admin/list-users?${params}`, {
    headers: { cookie: (await headers()).get("cookie") ?? "" },
    cache: "no-store",
  })
  if (!res.ok) throw new Error(`The user list could not be loaded (${res.status})`)
  const { users, total } = (await res.json()) as { users: UserRow[]; total: number }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      <UsersTable users={users} total={total} page={page} pageSize={PAGE_SIZE} q={q ?? ""} currentUserId={me.id} />
    </div>
  )
}
