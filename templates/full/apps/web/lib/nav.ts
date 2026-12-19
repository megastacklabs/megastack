import { LayoutDashboard, ListChecks, Users, type LucideIcon } from "lucide-react"
// @feature search
import { PackageSearch } from "lucide-react"
// @end
// @feature uploads
import { ImageIcon } from "lucide-react"
// @end
// @feature payment
import { ShoppingBag, Wallet } from "lucide-react"
// @end
import type { Messages } from "@workspace/i18n"
// @feature roles
import type { Permission } from "@workspace/contracts"
// @end

/**
 * The dashboard's menu is DATA. A destination that names a permission is shown only to people who hold it
 * (the layout asks the API); the page behind it checks again with `requirePagePermission`.
 * `key` is a name in `dashboard.nav` of the message files, so the menu follows the language.
 */
export type NavItem = {
  href: string
  key: keyof Messages["dashboard"]["nav"]
  icon: LucideIcon
  // @feature roles
  permission?: Permission
  // @end
}

export const NAV: NavItem[] = [
  { href: "/dashboard", key: "overview", icon: LayoutDashboard },
  { href: "/dashboard/todos", key: "todos", icon: ListChecks },
  // @feature search
  { href: "/dashboard/products", key: "products", icon: PackageSearch },
  // @end
  // @feature uploads
  { href: "/dashboard/files", key: "files", icon: ImageIcon },
  // @end
  // @feature payment
  { href: "/shop", key: "shop", icon: ShoppingBag }, // the public shop, outside the dashboard
  { href: "/dashboard/sales", key: "sales", icon: Wallet, permission: { order: ["read"] } },
  // @end
  // @feature roles
  { href: "/dashboard/users", key: "users", icon: Users, permission: { user: ["list"] } },
  // @end
]
