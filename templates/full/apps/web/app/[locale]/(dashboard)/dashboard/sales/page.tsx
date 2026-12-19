import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { orderListQuery } from "@workspace/contracts"
import { listOrders } from "@workspace/db/queries/orders"
import { can, requirePagePermission } from "@/lib/session"
import { SalesTable, type SaleRow } from "./sales-table"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sales")
  return { title: t("title") }
}

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const t = await getTranslations("sales")
  // Only people who hold `order:read` get past this line (everyone else sees the 403 page): keep it first.
  await requirePagePermission({ order: ["read"] }, "/dashboard/sales")
  // The refund button is shown only to those who may press it (the API checks again).
  const canRefund = await can({ order: ["refund"] })

  const raw = Object.fromEntries(Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]))
  const parsed = orderListQuery.safeParse(raw)
  const query = parsed.success ? parsed.data : orderListQuery.parse({})

  const { rows, total } = await listOrders(query)
  const sales: SaleRow[] = rows.map((row) => ({ ...row, status: row.status as SaleRow["status"], createdAt: row.createdAt.toISOString() }))

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      <SalesTable sales={sales} total={total} query={query} canRefund={canRefund} />
    </div>
  )
}
