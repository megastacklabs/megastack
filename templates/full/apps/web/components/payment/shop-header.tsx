"use client"

import { LayoutDashboard, LogOut } from "lucide-react"
import { useTranslations } from "next-intl"
import { Avatar, AvatarFallback, AvatarImage } from "@workspace/ui/components/avatar"
import { Button, buttonVariants } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { initials } from "@/components/app-sidebar"
import { Link, usePathname, useRouter } from "@/i18n/navigation"
import { authClient } from "@/lib/auth-client"

type Props = {
  /** The signed-in person, or null: anyone may look at the shop, an account is needed to buy. */
  user: { name: string; email: string; image: string | null } | null
  /** Staff (they may read every order) also get a way into the dashboard. */
  staff: boolean
  /** The language switcher, when the project has languages. */
  children?: React.ReactNode
}

/** The top bar of the shop: the shop's own pages, the language, and the account. The dashboard keeps its sidebar. */
export function ShopHeader({ user, staff, children }: Props) {
  const common = useTranslations("common")
  const shop = useTranslations("shop")
  const orders = useTranslations("orders")
  const signIn = useTranslations("auth.signIn")
  const dashboard = useTranslations("dashboard")
  const pathname = usePathname()
  const router = useRouter()

  async function signOut() {
    await authClient.signOut()
    router.push("/shop")
    router.refresh()
  }

  const links = [{ href: "/shop", label: shop("title") }, ...(user ? [{ href: "/orders", label: orders("title") }] : [])]

  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2 px-4 md:px-6">
        <Link href="/shop" className="me-2 text-base font-semibold">
          {common("appName")}
        </Link>
        <nav className="flex items-center gap-1">
          {links.map(({ href, label }) => {
            const here = pathname.startsWith(href)
            return (
              <Link key={href} href={href} aria-current={here ? "page" : undefined} className={buttonVariants({ variant: here ? "secondary" : "ghost", size: "sm" })}>
                {label}
              </Link>
            )
          })}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          {children}
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
                <Avatar className="size-6">
                  {user.image && <AvatarImage src={user.image} alt="" />}
                  <AvatarFallback className="text-xs">{initials(user.name)}</AvatarFallback>
                </Avatar>
                <span className="hidden max-w-32 truncate sm:inline">{user.name}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-56">
                {/* base-ui: a menu label must sit inside a group, or it throws "MenuGroupContext is missing". */}
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-muted-foreground font-normal">{user.email}</DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {staff && (
                  <DropdownMenuItem render={<Link href="/dashboard" />}>
                    <LayoutDashboard />
                    {shop("dashboard")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={signOut}>
                  <LogOut />
                  {dashboard("signOut")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link href={{ pathname: "/login", query: { next: pathname } }} className={buttonVariants({ size: "sm" })}>
              {signIn("submit")}
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
