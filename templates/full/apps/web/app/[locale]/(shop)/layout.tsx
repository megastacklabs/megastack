import { ShopHeader } from "@/components/payment/shop-header"
import { can, getSession } from "@/lib/session"
// @feature i18n
import { LanguageSwitcher } from "@/components/language-switcher"
// @end
// @feature demo
import { DemoBanner } from "@/components/demo-banner"
// @end

/**
 * The shop: pages for customers, outside the dashboard. Anyone may look at /shop; an account is needed to buy
 * (an order belongs to one), so /orders asks to sign in. The dashboard stays for staff and for the rest of the app.
 */
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  const staff = session ? await can({ order: ["read"] }) : false

  return (
    <div className="flex min-h-svh flex-col">
      <ShopHeader user={session ? { name: session.user.name, email: session.user.email, image: session.user.image ?? null } : null} staff={staff}>
        {/* @feature i18n */}
        <LanguageSwitcher />
        {/* @end */}
      </ShopHeader>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 md:p-6">
        {/* @feature demo */}
        <DemoBanner />
        {/* @end */}
        {children}
      </main>
    </div>
  )
}
