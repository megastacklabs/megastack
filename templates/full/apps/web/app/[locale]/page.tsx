import { getLocale } from "next-intl/server"
import { redirect } from "@/i18n/navigation"
import { getSession } from "@/lib/session"

/** The front door: signed-in people go to the dashboard, everyone else to sign in. Replace with your landing page. */
export default async function HomePage() {
  redirect({ href: (await getSession()) ? "/dashboard" : "/login", locale: await getLocale() })
}
