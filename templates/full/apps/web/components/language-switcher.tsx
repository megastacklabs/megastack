"use client"

import { Languages } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { localeNames, locales } from "@workspace/i18n"
import { Button } from "@workspace/ui/components/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@workspace/ui/components/dropdown-menu"
import { usePathname, useRouter } from "@/i18n/navigation"

/**
 * Switches the language of the page you are on (same path, same query). Each language is written in ITSELF
 * ("العربية", not "Arabic"), so a person who cannot read the current language can still find theirs.
 */
export function LanguageSwitcher() {
  const t = useTranslations("common")
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label={t("language")} />}>
        <Languages aria-hidden />
        {localeNames[locale] ?? locale}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {locales.map((l) => (
          <DropdownMenuItem
            key={l}
            disabled={l === locale}
            // the visible text keeps the language's own direction
            lang={l}
            onClick={() => router.replace(search ? `${pathname}?${search}` : pathname, { locale: l })}
          >
            {localeNames[l] ?? l}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
