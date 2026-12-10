import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import * as z from "zod"
import { listUsers } from "@workspace/db/queries/users"
import { requirePagePermission } from "@/lib/session"
import { UsersTable, type UserRow } from "./users-table"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("users")
  return { title: t("title") }
}

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(["name", "email", "createdAt"]).default("createdAt"),
  dir: z.enum(["asc", "desc"]).default("desc"),
})

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const t = await getTranslations("users")
  // Only people who hold `user:list` get past this line (everyone else sees the 403 page), and the query below
  // trusts it: keep it first.
  const me = await requirePagePermission({ user: ["list"] }, "/dashboard/users")

  const raw = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
  )
  const parsed = listQuery.safeParse(raw)
  const query = parsed.success ? parsed.data : listQuery.parse({})

  // Not the admin plugin's list endpoint: it cannot do full-text search.
  const { rows, total } = await listUsers(query)
  const users: UserRow[] = rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      <UsersTable users={users} total={total} query={query} currentUserId={me.id} />
    </div>
  )
}
