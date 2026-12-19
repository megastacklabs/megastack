import { useTranslations } from "next-intl"
import type { OrderStatus } from "@workspace/contracts"
import { Badge } from "@workspace/ui/components/badge"

const VARIANT = { awaiting_payment: "secondary", paid: "default", failed: "destructive", expired: "outline", refunded: "outline" } as const

/** An order's state as a word, in the language of the page. */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const t = useTranslations("orders.status")
  return <Badge variant={VARIANT[status]}>{t(status)}</Badge>
}
