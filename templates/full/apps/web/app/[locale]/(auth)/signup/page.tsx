import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { SignupForm } from "./signup-form"
// @feature social
import { getProviders } from "@/lib/auth-providers"
// @end

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signUp")
  return { title: t("title") }
}

export default async function SignupPage() {
  // @feature social
  const providers = await getProviders()
  // @end
  return (
    <SignupForm
      // @feature social
      providers={providers}
      // @end
    />
  )
}
