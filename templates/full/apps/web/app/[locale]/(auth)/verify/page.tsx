import type { Metadata } from "next"
import { getLocale, getTranslations } from "next-intl/server"
import { redirect } from "@/i18n/navigation"
import { VerifyCodeForm } from "./verify-code-form"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.verify")
  return { title: t("pageTitle") }
}

/**
 * The code step. `?email=` is the address to confirm; `?sent=1` means a code was already emailed (right after
 * sign-up), so this page does not send a second one.
 */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ email?: string; sent?: string }> }) {
  const { email, sent } = await searchParams
  if (!email) redirect({ href: "/login", locale: await getLocale() })
  return <VerifyCodeForm email={email!} alreadySent={sent === "1"} />
}
