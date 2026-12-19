import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { SignupForm } from "./signup-form"
// @feature demo
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Link } from "@/i18n/navigation"
// @end
// @feature social
import { getProviders } from "@/lib/auth-providers"
// @end

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signUp")
  return { title: t("title") }
}

export default async function SignupPage() {
  // @feature demo
  // Nobody signs up on a demo site (the API refuses it too): the shared logins are the way in.
  if (process.env.DEMO_SITE === "true") {
    const t = await getTranslations("auth.signUp")
    return (
      <div className="flex flex-col gap-4">
        <Alert>
          <AlertDescription>{t("demoSite")}</AlertDescription>
        </Alert>
        <Link href="/login" className="text-sm underline">
          {t("signInLink")}
        </Link>
      </div>
    )
  }
  // @end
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
