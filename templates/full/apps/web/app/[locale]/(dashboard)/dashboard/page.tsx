import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { listTodos } from "@workspace/db/queries/todos"
import { Link } from "@/i18n/navigation"
import { requireSession } from "@/lib/session"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.nav")
  return { title: t("overview") }
}

export default async function OverviewPage() {
  const t = await getTranslations("dashboard.overview")
  const user = await requireSession()
  // The page reads the SAME database package the API uses: no HTTP hop, one query function.
  const { total } = await listTodos(user.id, { page: 1, pageSize: 1, sort: "createdAt", dir: "desc" })

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("greeting", { name: user.name.split(" ")[0] ?? user.name })}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>{t("yourTodos")}</CardDescription>
            <CardTitle className="text-3xl tabular-nums">{total}</CardTitle>
          </CardHeader>
          <CardContent>
            <Link href="/dashboard/todos" className="text-sm underline-offset-4 hover:underline">
              {t("openList")}
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
