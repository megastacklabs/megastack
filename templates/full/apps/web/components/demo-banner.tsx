import { connection } from "next/server"
import { getTranslations } from "next-intl/server"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"

/** The demo site's note at the top of a page. Shows nothing on any other site. */
export async function DemoBanner() {
  await connection() // DEMO_SITE is read when someone asks, not when the image is built
  if (process.env.DEMO_SITE !== "true") return null
  const t = await getTranslations("demo")
  return (
    <Alert>
      <AlertDescription>{t("banner")}</AlertDescription>
    </Alert>
  )
}
