// @feature i18n
import { LanguageSwitcher } from "@/components/language-switcher"
// @end
// @feature demo
import { DemoBanner } from "@/components/demo-banner"
// @end

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      {/* @feature i18n */}
      <div className="absolute end-4 top-4">
        <LanguageSwitcher />
      </div>
      {/* @end */}
      <div className="flex w-full max-w-sm flex-col gap-4">
        {/* @feature demo */}
        <DemoBanner />
        {/* @end */}
        {children}
      </div>
    </main>
  )
}
