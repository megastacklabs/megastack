import { defineRouting } from "next-intl/routing"
import { defaultLocale, locales } from "@workspace/i18n"

/**
 * "as-needed": the default language has NO prefix (/login), every other one does (/ar/login).
 * With a single language nothing is ever prefixed, so a project without the "Languages" feature needs no
 * [locale] folder and no middleware.
 */
export const routing = defineRouting({ locales, defaultLocale, localePrefix: "as-needed" })
