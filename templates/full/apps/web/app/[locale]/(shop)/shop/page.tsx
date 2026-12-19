import type { Metadata } from "next"
import { getLocale, getTranslations } from "next-intl/server"
import { DEMO_ITEMS, formatPrice, itemName } from "@workspace/contracts"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { buttonVariants } from "@workspace/ui/components/button"
import { Table, TableBody, TableCell, TableRow } from "@workspace/ui/components/table"
import { Link } from "@/i18n/navigation"
import { getSession } from "@/lib/session"
import { ShopForm } from "./shop-form"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop")
  return { title: t("title") }
}

export default async function ShopPage() {
  const t = await getTranslations("shop")
  const locale = await getLocale()
  // Anyone may look at the shop; buying needs an account, because an order belongs to one.
  const signedIn = Boolean(await getSession())

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      <Alert>
        <AlertDescription>{t("sandbox")}</AlertDescription>
      </Alert>
      {signedIn ? (
        <ShopForm />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableBody>
                {DEMO_ITEMS.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{itemName(item.id, locale)}</TableCell>
                    <TableCell className="text-end tabular-nums">
                      <bdi dir="ltr">{formatPrice(item.price, locale)}</bdi>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Link href={{ pathname: "/login", query: { next: "/shop" } }} className={buttonVariants({ className: "self-start" })}>
            {t("signInToBuy")}
          </Link>
        </>
      )}
    </div>
  )
}
