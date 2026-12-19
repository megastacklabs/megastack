import type { Metadata } from "next"
import { getFormatter, getLocale, getTranslations } from "next-intl/server"
import { formatPrice, type OrderStatus } from "@workspace/contracts"
import { listMyOrders } from "@workspace/db/queries/orders"
import { buttonVariants } from "@workspace/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "@workspace/ui/components/empty"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table"
import { OrderStatusBadge } from "@/components/payment/order-status"
import { Link } from "@/i18n/navigation"
import { requireSession } from "@/lib/session"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders")
  return { title: t("title") }
}

export default async function OrdersPage() {
  const t = await getTranslations("orders")
  const format = await getFormatter()
  const locale = await getLocale()
  const user = await requireSession("/orders")
  const orders = await listMyOrders(user.id)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      {orders.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyDescription>{t("empty")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/shop" className={buttonVariants()}>{t("shopNow")}</Link>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.number")}</TableHead>
                <TableHead>{t("columns.status")}</TableHead>
                <TableHead>{t("columns.total")}</TableHead>
                <TableHead>{t("columns.placed")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell>
                    <Link href={`/orders/${order.number}`} className="font-medium underline-offset-4 hover:underline" aria-label={t("view", { number: String(order.number) })}>
                      <bdi dir="ltr">#{order.number}</bdi>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={order.status as OrderStatus} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <bdi dir="ltr">{formatPrice(order.total, locale)}</bdi>
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{format.dateTime(order.createdAt, { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
