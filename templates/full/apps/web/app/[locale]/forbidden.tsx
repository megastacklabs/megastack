import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"

/** Shown when a page calls `forbidden()`: signed in, but this person lacks the permission. */
export default async function Forbidden() {
  const t = await getTranslations("dashboard.forbidden")
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 p-4 text-center">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground text-sm">{t("hint")}</p>
      <Link href="/dashboard" className="text-sm underline-offset-4 hover:underline">
        {t("back")}
      </Link>
    </main>
  )
}
