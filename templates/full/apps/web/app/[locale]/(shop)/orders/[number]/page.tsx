import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getFormatter, getLocale, getTranslations } from "next-intl/server"
import * as z from "zod"
import { DECLINE_REASONS, formatPrice, type ErrorCode, type OrderStatus } from "@workspace/contracts"
import { getMyOrder } from "@workspace/db/queries/orders"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { buttonVariants } from "@workspace/ui/components/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table"
import { OrderStatusBadge } from "@/components/payment/order-status"
import { Link } from "@/i18n/navigation"
import { requireSession } from "@/lib/session"
import { PaymentWatch } from "./payment-watch"

const numberParam = z.coerce.number().int().positive().max(2_147_483_647)

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }): Promise<Metadata> {
  const t = await getTranslations("orders")
  const { number } = await params
  return { title: t("heading", { number: `#${number}` }) }
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { number } = await params
  const parsed = numberParam.safeParse(number)
  if (!parsed.success) notFound()
  const user = await requireSession(`/orders/${number}`)
  // only the owner's own order is found: anyone else's number is a 404
  const order = await getMyOrder(user.id, parsed.data!)
  if (!order) notFound()

  const t = await getTranslations("orders")
  const shop = await getTranslations("shop")
  const errors = await getTranslations("errors")
  const format = await getFormatter()
  const locale = await getLocale()
  const status = order.status as OrderStatus

  // where the bank sent the person back from: only a reason this page knows is believed, and only for an order that failed
  const { reason } = await searchParams
  const declined = status === "failed" ? (DECLINE_REASONS.find((code) => code === reason) as ErrorCode | undefined) : undefined

  const notes = {
    awaiting_payment: t("waiting"),
    paid: t("paidNote"),
    failed: t("failedNote"),
    expired: t("expiredNote"),
    refunded: t("refundedNote"),
  } satisfies Record<OrderStatus, string>

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Link href="/orders" className={buttonVariants({ variant: "ghost", size: "sm", className: "self-start" })}>
        {t("back")}
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{t("heading", { number: `#${order.number}` })}</h1>
        <OrderStatusBadge status={status} />
      </div>
      <p className="text-muted-foreground text-sm">{t("placedOn", { date: format.dateTime(order.createdAt, { dateStyle: "medium", timeStyle: "short" }) })}</p>

      {declined && (
        <Alert variant="destructive">
          <AlertDescription>{errors(declined)}</AlertDescription>
        </Alert>
      )}
      <Alert>
        <AlertDescription>{notes[status]}</AlertDescription>
      </Alert>
      {status === "awaiting_payment" && <PaymentWatch number={order.number} />}
      {(status === "failed" || status === "expired") && (
        <Link href="/shop" className={buttonVariants({ className: "self-start" })}>
          {t("tryAgain")}
        </Link>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("items")}</h2>
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableBody>
              {order.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{item.name}</TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">× {item.qty}</TableCell>
                  <TableCell className="text-end tabular-nums">
                    <bdi dir="ltr">{formatPrice(item.lineTotal, locale)}</bdi>
                  </TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell colSpan={2} className="font-semibold">
                  {t("total")}
                </TableCell>
                <TableCell className="text-end font-semibold tabular-nums">
                  <bdi dir="ltr">{formatPrice(order.total, locale)}</bdi>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </section>

      {order.refunds.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t("refund.title")}</h2>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader className="sr-only">
                <TableRow>
                  <TableHead>{t("refund.title")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.refunds.map((refund, i) => (
                  <TableRow key={i}>
                    <TableCell className="tabular-nums">
                      <bdi dir="ltr">{formatPrice(refund.amount, locale)}</bdi>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{t(`refund.${refund.status}`)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-1 text-sm">
        <h2 className="text-lg font-semibold">{shop("details")}</h2>
        <p>
          {order.firstName} {order.lastName}
        </p>
        <p dir="ltr" className="text-muted-foreground text-start">
          {order.phone}
        </p>
        <p className="text-muted-foreground">
          {order.address}, {order.city}
        </p>
      </section>
    </div>
  )
}
