import { AppSidebar } from "@/components/app-sidebar"
import { NAV } from "@/lib/nav"
// @feature roles
import { can } from "@/lib/session"
// @end
import { requireSession } from "@/lib/session"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@workspace/ui/components/sidebar"
// @feature i18n
import { LanguageSwitcher } from "@/components/language-switcher"
// @end
// @feature demo
import { DemoBanner } from "@/components/demo-banner"
// @end

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // The real session check (proxy.ts only looked for a cookie): asks the API.
  const user = await requireSession()

  // The menu entries this person may see. A page still checks for itself.
  let allowed = NAV.map((item) => item.href)
  // @feature roles
  // An entry that names a permission is shown only to people who hold it.
  allowed = (
    await Promise.all(NAV.map(async (item) => (!item.permission || (await can(item.permission)) ? item.href : null)))
  ).filter((href): href is string => href !== null)
  // @end

  return (
    <SidebarProvider>
      <AppSidebar allowed={allowed} user={{ name: user.name, email: user.email, image: user.image ?? null }} />
      <SidebarInset>
        <header className="flex h-12 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          {/* @feature i18n */}
          <div className="ms-auto">
            <LanguageSwitcher />
          </div>
          {/* @end */}
        </header>
        <main className="flex flex-1 flex-col gap-4 p-4 md:p-6">
          {/* @feature demo */}
          <DemoBanner />
          {/* @end */}
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
