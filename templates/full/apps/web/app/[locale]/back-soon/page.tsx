import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

/** What the proxy shows while the demo site's hourly reset runs. It reloads itself, so the site is back without a click. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("demo.backSoon"))("title") }
}

export default async function BackSoon() {
  const t = await getTranslations("demo.backSoon")
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 p-4 text-center">
      {/* React puts a <meta> into the page's head; Next's `metadata.other` would write name="refresh", which does nothing */}
      <meta httpEquiv="refresh" content="20" />
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground text-sm">{t("text")}</p>
    </main>
  )
}
