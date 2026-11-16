import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { LoginForm } from "./login-form"
import { safeNext } from "@/lib/safe-next"
// @feature social
import { getProviders } from "@/lib/auth-providers"
// @end

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signIn")
  return { title: t("title") }
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  // @feature social
  const providers = await getProviders()
  // @end
  return (
    <LoginForm
      next={safeNext(next)}
      // @feature social
      providers={providers}
      // @end
    />
  )
}
