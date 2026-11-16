import type { Metadata } from "next"
// @feature i18n
import { Cairo } from "next/font/google"
// @end
import { Geist_Mono, Inter } from "next/font/google"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getTranslations } from "next-intl/server"
import { isRTL } from "@workspace/i18n"

import "@workspace/ui/globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@workspace/ui/components/sonner"
import { TooltipProvider } from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" })
// @feature i18n
// One family per language: Cairo draws Arabic (and Latin) when the page is right-to-left.
const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-sans" })
// @end

export async function generateMetadata(): Promise<Metadata> {
  const common = await getTranslations("common")
  const meta = await getTranslations("meta")
  return {
    title: { default: common("appName"), template: `%s · ${common("appName")}` },
    description: meta("description"),
  }
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale()
  const rtl = isRTL(locale)

  let sans = inter.variable
  // @feature i18n
  if (rtl) sans = cairo.variable
  // @end

  return (
    <html lang={locale} dir={rtl ? "rtl" : "ltr"} suppressHydrationWarning className={cn("antialiased", fontMono.variable, "font-sans", sans)}>
      <body>
        {/* Gives every client component the language and its messages (useTranslations). */}
        <NextIntlClientProvider>
          <ThemeProvider>
            <TooltipProvider>{children}</TooltipProvider>
            <Toaster richColors dir={rtl ? "rtl" : "ltr"} />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
